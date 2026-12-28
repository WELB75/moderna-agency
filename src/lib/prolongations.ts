import { and, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { addDays } from "date-fns";
import { getDb } from "@/db";
import { personnel, personnelAffectations, reservations, staffAssignmentRequests } from "@/db/schema";
import { sejourPrecedent, type SejourComparable } from "@/lib/prolongation-detection";

// Prolongations de séjour (Fouad, 2026-12-21) : « quand c'est une prolongation […] faut pas remettre
// fiche police, tout ça », puis « il faudrait aussi qu'il y ait pas 2 fois ménage de fin de séjour.
// Ça a déjà été payé […] il faut que le système soit intelligent, qu'il comprenne ».
//
// Une réservation est une prolongation CONFIRMÉE quand :
// - elle a été créée par « Prolonger » sur un séjour Airbnb/Booking (rawData.prolongationDe, voir
//   actions/prolongation.ts) ;
// - ou l'équipe l'a marquée d'un toucher (« C'est une prolongation ») : table prolongations_marquees,
//   créée à la volée comme les autres (pas de migration).
// Une prolongation confirmée n'a ni fiche police, ni contrat, ni compte à rebours d'arrivée, ni
// message de bienvenue, et pas de second ménage de fin de séjour : celui du premier séjour passe au
// nouveau départ, et rien n'est refacturé au client.
let tablePrete: Promise<void> | null = null;
export function assurerTableProlongations(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      await getDb().execute(sql`
        CREATE TABLE IF NOT EXISTS prolongations_marquees (
          reservation_id uuid PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
          origine_id uuid REFERENCES reservations(id) ON DELETE SET NULL,
          marque_par text,
          marque_le timestamptz NOT NULL DEFAULT now()
        )
      `);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

function lignes<T>(res: unknown): T[] {
  return (Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? [])) as T[];
}

const listeUuid = (ids: string[]) =>
  sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `
  );

export type LienProlongation = { prolongationId: string; origineId: string | null };

// Prolongations confirmées touchant ces réservations : celles qui SONT une prolongation, et celles
// dont le séjour CONTINUE dans une prolongation (origine). Une erreur de lecture ne casse jamais
// l'écran : rien n'est alors considéré comme prolongé.
export async function liensProlongation(ids: string[]): Promise<LienProlongation[]> {
  const uniques = Array.from(new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id))));
  if (uniques.length === 0) return [];
  try {
    await assurerTableProlongations();
    const db = getDb();
    const [marquees, creees] = await Promise.all([
      db.execute(sql`
        SELECT m.reservation_id, m.origine_id
        FROM prolongations_marquees m
        JOIN reservations r ON r.id = m.reservation_id AND r.status <> 'annulee'
        WHERE m.reservation_id IN (${listeUuid(uniques)}) OR m.origine_id IN (${listeUuid(uniques)})
      `),
      db
        .select({ id: reservations.id, origineId: sql<string | null>`${reservations.rawData}->'prolongationDe'->>'origineId'` })
        .from(reservations)
        .where(
          and(
            ne(reservations.status, "annulee"),
            sql`${reservations.rawData}->'prolongationDe' IS NOT NULL`,
            sql`(${reservations.id} IN (${listeUuid(uniques)}) OR ${reservations.rawData}->'prolongationDe'->>'origineId' IN (${sql.join(uniques.map((id) => sql`${id}`), sql`, `)}))`
          )
        ),
    ]);
    const parId = new Map<string, LienProlongation>();
    for (const c of creees) parId.set(c.id, { prolongationId: c.id, origineId: c.origineId });
    for (const m of lignes<{ reservation_id: string; origine_id: string | null }>(marquees)) {
      parId.set(m.reservation_id, { prolongationId: m.reservation_id, origineId: m.origine_id ?? parId.get(m.reservation_id)?.origineId ?? null });
    }
    return [...parId.values()];
  } catch (err) {
    console.error("Prolongations illisibles", err);
    return [];
  }
}

export async function estProlongationConfirmee(reservationId: string): Promise<boolean> {
  return (await liensProlongation([reservationId])).some((l) => l.prolongationId === reservationId);
}

export type EtatProlongation = {
  // Cette réservation est la suite d'un séjour : ni documents, ni compte à rebours, ni second ménage.
  prolongation: boolean;
  // Pas encore marquée, mais même logement, même voyageur, arrivée le jour d'un départ : le bouton
  // « C'est une prolongation » est proposé.
  prolongationProbable: boolean;
  // Le séjour continue dans cette réservation-là : son départ n'en est pas un (pas de ménage).
  prolongeePar: { id: string; checkOut: Date } | null;
};

// État de prolongation de chaque séjour de la liste (accueil). Les séjours voisins sont relus en
// une requête : ceux du même logement qui se terminent autour des arrivées de la liste.
export async function etatsProlongation(sejours: SejourComparable[]): Promise<Map<string, EtatProlongation>> {
  const etats = new Map<string, EtatProlongation>();
  if (sejours.length === 0) return etats;
  const liens = await liensProlongation(sejours.map((s) => s.id));
  const confirmees = new Set(liens.map((l) => l.prolongationId));

  // Suite de chaque origine (pour « Prolongé jusqu'au … » sur son départ).
  const suites = new Map<string, string>();
  for (const l of liens) if (l.origineId) suites.set(l.origineId, l.prolongationId);
  const idsSuites = [...new Set(suites.values())];
  const departsSuites = new Map<string, Date>();
  for (const s of sejours) if (idsSuites.includes(s.id)) departsSuites.set(s.id, new Date(s.checkOut));
  const manquantes = idsSuites.filter((id) => !departsSuites.has(id));

  // Séjours voisins (même logement, départ autour des arrivées de la liste) pour la détection.
  const aDetecter = sejours.filter((s) => s.villaId && !confirmees.has(s.id));
  const villaIds = [...new Set(aDetecter.map((s) => s.villaId as string))];
  const temps = aDetecter.map((s) => new Date(s.checkIn).getTime());
  const db = getDb();
  const [voisins, suitesLues] = await Promise.all([
    villaIds.length > 0
      ? db
          .select({
            id: reservations.id,
            villaId: reservations.villaId,
            checkIn: reservations.checkIn,
            checkOut: reservations.checkOut,
            guestName: reservations.guestName,
            guestPhone: reservations.guestPhone,
          })
          .from(reservations)
          .where(
            and(
              ne(reservations.status, "annulee"),
              inArray(reservations.villaId, villaIds),
              gte(reservations.checkOut, addDays(new Date(Math.min(...temps)), -1)),
              lte(reservations.checkOut, addDays(new Date(Math.max(...temps)), 1))
            )
          )
          .catch((err) => {
            console.error("Prolongations : séjours voisins illisibles", err);
            return [];
          })
      : [],
    manquantes.length > 0
      ? db.select({ id: reservations.id, checkOut: reservations.checkOut }).from(reservations).where(inArray(reservations.id, manquantes)).catch(() => [])
      : [],
  ]);
  for (const s of suitesLues) departsSuites.set(s.id, s.checkOut);

  for (const s of sejours) {
    const suiteId = suites.get(s.id);
    const suiteDepart = suiteId ? departsSuites.get(suiteId) : undefined;
    etats.set(s.id, {
      prolongation: confirmees.has(s.id),
      prolongationProbable: !confirmees.has(s.id) && sejourPrecedent(s, voisins) !== null,
      prolongeePar: suiteId && suiteDepart ? { id: suiteId, checkOut: suiteDepart } : null,
    });
  }
  return etats;
}

// Séjour d'origine d'une réservation : celui du même logement, du même voyageur, qui se termine le
// jour de son arrivée.
export async function trouverOrigine(r: SejourComparable): Promise<SejourComparable | null> {
  if (!r.villaId) return null;
  const debut = new Date(r.checkIn);
  const voisins = await getDb()
    .select({
      id: reservations.id,
      villaId: reservations.villaId,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      guestName: reservations.guestName,
      guestPhone: reservations.guestPhone,
    })
    .from(reservations)
    .where(and(ne(reservations.status, "annulee"), eq(reservations.villaId, r.villaId), gte(reservations.checkOut, addDays(debut, -1)), lte(reservations.checkOut, addDays(debut, 1))));
  return sejourPrecedent(r, voisins);
}

// Un seul ménage de fin de séjour pour un séjour prolongé : celui du premier départ (qui n'a plus
// lieu) passe au nouveau départ. Si la prolongation a déjà le sien, celui du premier départ est
// simplement retiré. Jamais un ménage déjà fait ou déjà payé (il reste dans l'historique). Les
// sollicitations WhatsApp encore en cours pour le premier départ sont arrêtées.
// Renvoie le nombre de ménages déplacés et retirés, pour le message à l'équipe.
export async function transfererMenageDepart(origineId: string, prolongationId: string): Promise<{ deplaces: number; retires: number }> {
  const db = getDb();
  const departMenage = (reservationId: string) =>
    db
      .select({ id: personnelAffectations.id, personnelId: personnelAffectations.personnelId, faitAt: personnelAffectations.faitAt, payeAt: personnelAffectations.payeAt })
      .from(personnelAffectations)
      .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
      .where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnel.role, "menage"), ne(personnelAffectations.moment, "sejour"), ne(personnelAffectations.moment, "arrivee")));

  const duPremier = await departMenage(origineId);
  const aDeplacer = duPremier.filter((a) => !a.faitAt && !a.payeAt);
  // Rien de prévu au premier départ (cas courant, l'accueil repasse ici à chaque chargement) : seules
  // d'éventuelles offres WhatsApp encore en cours pour ce jour-là sont arrêtées.
  const deLaSuite = aDeplacer.length > 0 ? await departMenage(prolongationId) : [];
  let deplaces = 0;
  let retires = 0;
  const suiteADejaSonMenage = deLaSuite.length > 0;
  for (const a of aDeplacer) {
    if (!suiteADejaSonMenage) {
      await db.update(personnelAffectations).set({ reservationId: prolongationId, moment: "depart", confirmeAt: null }).where(eq(personnelAffectations.id, a.id));
      deplaces++;
    } else {
      await db.delete(personnelAffectations).where(eq(personnelAffectations.id, a.id));
      retires++;
    }
  }

  // Offres encore en cours pour le premier départ : plus de ménage ce jour-là.
  await db
    .delete(staffAssignmentRequests)
    .where(and(eq(staffAssignmentRequests.reservationId, origineId), eq(staffAssignmentRequests.role, "menage"), eq(staffAssignmentRequests.statut, "en_recherche")));
  // Si une femme de ménage passe au nouveau départ, la recherche lancée pour la prolongation
  // elle-même n'a plus lieu d'être.
  if (deplaces > 0) {
    await db
      .delete(staffAssignmentRequests)
      .where(and(eq(staffAssignmentRequests.reservationId, prolongationId), eq(staffAssignmentRequests.role, "menage"), eq(staffAssignmentRequests.statut, "en_recherche")));
  }
  return { deplaces, retires };
}

// Ménage de départ encore à faire (ni fait ni payé) — utilisé pour savoir s'il faut solliciter
// quelqu'un pour le nouveau départ.
export async function aMenageDepart(reservationId: string): Promise<boolean> {
  const [a] = await getDb()
    .select({ id: personnelAffectations.id })
    .from(personnelAffectations)
    .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
    .where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnel.role, "menage"), ne(personnelAffectations.moment, "sejour"), ne(personnelAffectations.moment, "arrivee"), isNull(personnelAffectations.faitAt)))
    .limit(1);
  return Boolean(a);
}
