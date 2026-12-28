import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personnel, personnelAffectations } from "@/db/schema";
import { joursDuSejour, partsCuisiniere, repasEquivalents, type Repas, type RepasLigne } from "@/lib/cuisine-repas-format";

// Planning de cuisine repas par repas (Kamel, 2026-12-19) : une ligne par repas préparé, avec la
// cuisinière qui l'a préparé. Table créée à la volée (CREATE TABLE IF NOT EXISTS), rien à lancer
// sur Neon. Les lignes historiques personnel_affectations (moment « unique ») restent la référence
// pour tout le reste de l'app (paie, caisse, planning) : après chaque changement, elles sont
// remises d'équerre par synchroniserAffectationsCuisine (nbJours, nbRepas, avecDejeuner).
type Db = ReturnType<typeof getDb>;

let tablePrete: Promise<void> | null = null;

export function assurerTableRepas(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS cuisine_repas (
          reservation_id uuid NOT NULL,
          jour text NOT NULL,
          repas text NOT NULL,
          personnel_id uuid NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (reservation_id, jour, repas)
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS cuisine_repas_personnel_idx ON cuisine_repas (reservation_id, personnel_id)`);
    })().catch((e) => {
      tablePrete = null;
      throw e;
    });
  }
  return tablePrete;
}

type Brute = { reservation_id: string; jour: string; repas: Repas; personnel_id: string };

function lignes(res: unknown): Brute[] {
  const r = res as { rows?: Brute[] } | Brute[];
  return Array.isArray(r) ? r : (r.rows ?? []);
}

export async function repasDesReservations(ids: string[]): Promise<Map<string, RepasLigne[]>> {
  const out = new Map<string, RepasLigne[]>();
  if (ids.length === 0) return out;
  try {
    await assurerTableRepas();
    const res = await getDb().execute(sql`SELECT reservation_id, jour, repas, personnel_id FROM cuisine_repas WHERE reservation_id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}) ORDER BY jour`);
    for (const l of lignes(res)) out.set(l.reservation_id, [...(out.get(l.reservation_id) ?? []), { jour: l.jour, repas: l.repas, personnelId: l.personnel_id }]);
  } catch (e) {
    console.error("[cuisine-repas] lecture impossible :", e);
  }
  return out;
}

// Retire les repas d'une personne sur une réservation et remet son nb_repas à NULL : à appeler
// quand quelqu'un modifie à l'ancienne (nbJours, formule) ou retire l'affectation, pour qu'aucun
// détail périmé ne contredise la ligne historique.
export async function detacherRepas(reservationId: string, personnelId: string, remettreNbRepasANull = true): Promise<void> {
  try {
    await assurerTableRepas();
    const db = getDb();
    await db.execute(sql`DELETE FROM cuisine_repas WHERE reservation_id = ${reservationId} AND personnel_id = ${personnelId}`);
    if (remettreNbRepasANull) {
      await db.update(personnelAffectations).set({ nbRepas: null }).where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnelAffectations.personnelId, personnelId), eq(personnelAffectations.moment, "unique")));
    }
  } catch (e) {
    console.error("[cuisine-repas] détachement impossible :", e);
  }
}

// Remplacement d'une cuisinière par une autre (planning public) : ses repas suivent.
export async function deplacerRepas(reservationId: string, ancienPersonnelId: string, nouveauPersonnelId: string): Promise<void> {
  try {
    await assurerTableRepas();
    await getDb().execute(sql`UPDATE cuisine_repas SET personnel_id = ${nouveauPersonnelId} WHERE reservation_id = ${reservationId} AND personnel_id = ${ancienPersonnelId}`);
  } catch (e) {
    console.error("[cuisine-repas] déplacement impossible :", e);
  }
}

// Remet les lignes historiques d'équerre avec le détail, pour les personnes données :
// - repas > 0 : nbJours = jours distincts, nbRepas = repas, avecDejeuner = plus de repas que de jours ;
// - plus aucun repas : ligne supprimée si elle n'est ni payée ni confirmée, sinon gardée avec
//   nbRepas = 0 (on ne supprime jamais une ligne payée).
export async function synchroniserAffectationsCuisine(reservationId: string, personnelIds: string[]): Promise<{ dejaPayee: boolean }> {
  await assurerTableRepas();
  const db = getDb();
  const toutes = lignes(await db.execute(sql`SELECT reservation_id, jour, repas, personnel_id FROM cuisine_repas WHERE reservation_id = ${reservationId}`));
  let dejaPayee = false;
  // Ajouter un repas un jour de dîner seul change aussi la part de la cuisinière du dîner.
  const avecDiner = toutes.filter((l) => l.repas === "diner").map((l) => l.personnel_id);
  for (const pid of [...new Set([...personnelIds, ...avecDiner])]) {
    const siens = toutes.filter((l) => l.personnel_id === pid);
    const repas = siens.length;
    // nb_repas sert à la paie : il compte les parts de 100 MAD (dîner seul = 2 parts).
    const parts = partsCuisiniere(toutes.map((l) => ({ jour: l.jour, repas: l.repas, personnelId: l.personnel_id })), pid);
    const jours = new Set(siens.map((l) => l.jour)).size;
    const [existante] = await db
      .select({ id: personnelAffectations.id, payeAt: personnelAffectations.payeAt, faitAt: personnelAffectations.faitAt })
      .from(personnelAffectations)
      .where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnelAffectations.personnelId, pid), eq(personnelAffectations.moment, "unique")))
      .limit(1);
    if (repas > 0) {
      if (existante) {
        if (existante.payeAt && personnelIds.includes(pid)) dejaPayee = true;
        await db.update(personnelAffectations).set({ nbJours: jours, nbRepas: parts, avecDejeuner: repas > jours }).where(eq(personnelAffectations.id, existante.id));
      } else {
        await db.insert(personnelAffectations).values({ reservationId, personnelId: pid, moment: "unique", nbJours: jours, nbRepas: parts, avecDejeuner: repas > jours }).onConflictDoNothing();
      }
    } else if (existante) {
      if (!existante.payeAt && !existante.faitAt) await db.delete(personnelAffectations).where(eq(personnelAffectations.id, existante.id));
      else await db.update(personnelAffectations).set({ nbJours: null, nbRepas: 0, avecDejeuner: false }).where(eq(personnelAffectations.id, existante.id));
    }
  }
  return { dejaPayee };
}

// Anciennes données : une réservation qui a des cuisinières affectées mais aucun repas détaillé
// reçoit les repas équivalents (idempotent). nb_repas reste NULL : le montant ne bouge pas.
export async function semerRepasDepuisAffectations(db: Db, resas: { id: string; checkIn: Date; checkOut: Date }[]): Promise<boolean> {
  if (resas.length === 0) return false;
  try {
    await assurerTableRepas();
    const ids = resas.map((r) => r.id);
    const affectations = await db
      .select({
        reservationId: personnelAffectations.reservationId,
        personnelId: personnelAffectations.personnelId,
        nbJours: personnelAffectations.nbJours,
        avecDejeuner: personnelAffectations.avecDejeuner,
        nbRepas: personnelAffectations.nbRepas,
        createdAt: personnelAffectations.createdAt,
      })
      .from(personnelAffectations)
      .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
      .where(and(inArray(personnelAffectations.reservationId, ids), eq(personnel.role, "cuisine")));
    if (affectations.length === 0) return false;
    const deja = lignes(await db.execute(sql`SELECT DISTINCT reservation_id, jour, repas, personnel_id FROM cuisine_repas WHERE reservation_id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)})`));
    const avecRepas = new Set(deja.map((l) => l.reservation_id));
    let cree = false;
    for (const r of resas) {
      if (avecRepas.has(r.id)) continue;
      const siennes = affectations.filter((a) => a.reservationId === r.id && a.nbRepas == null).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      if (siennes.length === 0) continue;
      const jours = joursDuSejour(r.checkIn, r.checkOut);
      const pris = new Set<string>();
      for (const a of siennes) {
        for (const l of repasEquivalents(jours, a.nbJours, a.avecDejeuner, a.personnelId, pris)) {
          await db.execute(sql`INSERT INTO cuisine_repas (reservation_id, jour, repas, personnel_id) VALUES (${r.id}, ${l.jour}, ${l.repas}, ${l.personnelId}) ON CONFLICT DO NOTHING`);
          cree = true;
        }
      }
    }
    return cree;
  } catch (e) {
    console.error("[cuisine-repas] semis impossible :", e);
    return false;
  }
}
