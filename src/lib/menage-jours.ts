import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { domaines, personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { joursDuSejour } from "@/lib/cuisine-repas-format";
import { resumerServices, type ServiceLigne, type TypeService } from "@/lib/menage-jours-format";
import { tarifMenageJournalier } from "@/lib/personnel-tarifs";

// Ménage pendant le séjour, jour par jour (Kamel, 2026-12-20) : une ligne par jour de service, avec le
// type (rafraîchissement 100 MAD ou ménage 200 MAD) et la femme de ménage. Même mécanique que le
// planning de cuisine : table créée à la volée, et la ligne historique personnel_affectations
// (moment « sejour ») reste la référence de la paie, remise d'équerre après chaque changement
// (nbJours, montantMenage). Le ménage de DÉPART n'est pas concerné : un seul jour, 200 MAD.
type Db = ReturnType<typeof getDb>;

let tablePrete: Promise<void> | null = null;

export function assurerTableServices(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS menage_jours (
          reservation_id uuid NOT NULL,
          jour text NOT NULL,
          type text NOT NULL,
          personnel_id uuid NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (reservation_id, jour)
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS menage_jours_personnel_idx ON menage_jours (reservation_id, personnel_id)`);
    })().catch((e) => {
      tablePrete = null;
      throw e;
    });
  }
  return tablePrete;
}

type Brute = { reservation_id: string; jour: string; type: TypeService; personnel_id: string };

function lignes(res: unknown): Brute[] {
  const r = res as { rows?: Brute[] } | Brute[];
  return Array.isArray(r) ? r : (r.rows ?? []);
}

export async function servicesDesReservations(ids: string[]): Promise<Map<string, ServiceLigne[]>> {
  const out = new Map<string, ServiceLigne[]>();
  if (ids.length === 0) return out;
  try {
    await assurerTableServices();
    const res = await getDb().execute(sql`SELECT reservation_id, jour, type, personnel_id FROM menage_jours WHERE reservation_id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}) ORDER BY jour`);
    for (const l of lignes(res)) out.set(l.reservation_id, [...(out.get(l.reservation_id) ?? []), { jour: l.jour, type: l.type, personnelId: l.personnel_id }]);
  } catch (e) {
    console.error("[menage-jours] lecture impossible :", e);
  }
  return out;
}

// Retire les jours d'une personne sur une réservation et remet son montant détaillé à NULL : à
// appeler quand quelqu'un modifie à l'ancienne (nombre de jours) ou retire l'affectation.
export async function detacherServices(reservationId: string, personnelId: string, remettreMontantANull = true): Promise<void> {
  try {
    await assurerTableServices();
    const db = getDb();
    await db.execute(sql`DELETE FROM menage_jours WHERE reservation_id = ${reservationId} AND personnel_id = ${personnelId}`);
    if (remettreMontantANull) {
      await db.update(personnelAffectations).set({ montantMenage: null }).where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnelAffectations.personnelId, personnelId), eq(personnelAffectations.moment, "sejour")));
    }
  } catch (e) {
    console.error("[menage-jours] détachement impossible :", e);
  }
}

// Remplacement d'une femme de ménage par une autre : ses jours suivent.
export async function deplacerServices(reservationId: string, ancienPersonnelId: string, nouveauPersonnelId: string): Promise<void> {
  try {
    await assurerTableServices();
    await getDb().execute(sql`UPDATE menage_jours SET personnel_id = ${nouveauPersonnelId} WHERE reservation_id = ${reservationId} AND personnel_id = ${ancienPersonnelId}`);
  } catch (e) {
    console.error("[menage-jours] déplacement impossible :", e);
  }
}

// Tarif du ménage (100 ou 150 MAD en appartement cosy selon 1 ou 2 chambres, 200 MAD ailleurs) du logement d'une réservation.
export async function tarifMenageDeLaReservation(reservationId: string): Promise<number> {
  const [r] = await getDb()
    .select({ domaineNom: domaines.nom, nbChambres: villas.nbChambres })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .leftJoin(domaines, eq(villas.domaineId, domaines.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  return tarifMenageJournalier(r ? { domaineNom: r.domaineNom, nbChambres: r.nbChambres } : null);
}

// Remet les lignes historiques (moment « sejour ») d'équerre avec le détail, pour les personnes données :
// - jours > 0 : nbJours = nombre de jours, montantMenage = somme des tarifs (100 rafraîchissement, 200, 150 ou 100 ménage) ;
// - plus aucun jour : ligne supprimée si elle n'est ni payée ni confirmée, sinon gardée avec
//   montantMenage = 0 (on ne supprime jamais une ligne payée).
export async function synchroniserAffectationsMenage(reservationId: string, personnelIds: string[]): Promise<{ dejaPayee: boolean }> {
  await assurerTableServices();
  const db = getDb();
  const toutes = lignes(await db.execute(sql`SELECT reservation_id, jour, type, personnel_id FROM menage_jours WHERE reservation_id = ${reservationId}`)).map((l) => ({ jour: l.jour, type: l.type, personnelId: l.personnel_id }));
  const tarifMenage = await tarifMenageDeLaReservation(reservationId);
  let dejaPayee = false;
  for (const pid of [...new Set(personnelIds)]) {
    const r = resumerServices(toutes, pid, tarifMenage);
    const [existante] = await db
      .select({ id: personnelAffectations.id, payeAt: personnelAffectations.payeAt, faitAt: personnelAffectations.faitAt })
      .from(personnelAffectations)
      .where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnelAffectations.personnelId, pid), eq(personnelAffectations.moment, "sejour")))
      .limit(1);
    if (r.jours > 0) {
      if (existante) {
        if (existante.payeAt) dejaPayee = true;
        await db.update(personnelAffectations).set({ nbJours: r.jours, montantMenage: r.montant }).where(eq(personnelAffectations.id, existante.id));
      } else {
        await db.insert(personnelAffectations).values({ reservationId, personnelId: pid, moment: "sejour", nbJours: r.jours, montantMenage: r.montant }).onConflictDoNothing();
      }
    } else if (existante) {
      if (!existante.payeAt && !existante.faitAt) await db.delete(personnelAffectations).where(eq(personnelAffectations.id, existante.id));
      else await db.update(personnelAffectations).set({ nbJours: null, montantMenage: 0 }).where(eq(personnelAffectations.id, existante.id));
    }
  }
  return { dejaPayee };
}

// Anciennes données : une réservation qui a des femmes de ménage « pendant le séjour » mais aucun jour
// détaillé reçoit des jours de ménage (200 MAD) équivalents à l'ancienne règle nbJours x tarif
// (idempotent). montant_menage reste NULL : le montant ne bouge pas. Même règle que la cuisine :
// jours consécutifs à partir du LENDEMAIN de l'arrivée, calés sur la fin du séjour si ça dépasse.
export async function semerServicesDepuisAffectations(db: Db, resas: { id: string; checkIn: Date; checkOut: Date }[]): Promise<boolean> {
  if (resas.length === 0) return false;
  try {
    await assurerTableServices();
    const ids = resas.map((r) => r.id);
    const affectations = await db
      .select({ reservationId: personnelAffectations.reservationId, personnelId: personnelAffectations.personnelId, nbJours: personnelAffectations.nbJours, montantMenage: personnelAffectations.montantMenage, createdAt: personnelAffectations.createdAt })
      .from(personnelAffectations)
      .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
      .where(and(inArray(personnelAffectations.reservationId, ids), eq(personnel.role, "menage"), eq(personnelAffectations.moment, "sejour")));
    if (affectations.length === 0) return false;
    const deja = lignes(await db.execute(sql`SELECT DISTINCT reservation_id, jour, type, personnel_id FROM menage_jours WHERE reservation_id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)})`));
    const avecServices = new Set(deja.map((l) => l.reservation_id));
    let cree = false;
    for (const r of resas) {
      if (avecServices.has(r.id)) continue;
      const siennes = affectations.filter((a) => a.reservationId === r.id && a.montantMenage == null).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      if (siennes.length === 0) continue;
      const jours = joursDuSejour(r.checkIn, r.checkOut);
      const pris = new Set<string>();
      for (const a of siennes) {
        const n = Math.max(1, Math.min(a.nbJours ?? 1, jours.length));
        let debut = 1;
        if (debut + n > jours.length) debut = Math.max(0, jours.length - n);
        for (const jour of jours.slice(debut, debut + n)) {
          if (pris.has(jour)) continue;
          pris.add(jour);
          await db.execute(sql`INSERT INTO menage_jours (reservation_id, jour, type, personnel_id) VALUES (${r.id}, ${jour}, 'menage', ${a.personnelId}) ON CONFLICT DO NOTHING`);
          cree = true;
        }
      }
    }
    return cree;
  } catch (e) {
    console.error("[menage-jours] semis impossible :", e);
    return false;
  }
}
