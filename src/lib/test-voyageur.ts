import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Réservation de TEST de l'espace voyageur (Kamel, 2026-12-18) : « un lien qui se remet à zéro à
// chaque fois, pour tester du départ à l'arrivée ». Le lien se termine par ?reset=1 ; à
// l'ouverture, tout ce que le testeur avait fait (coordonnées, réponses, demandes, fiche de police,
// code promo, notes) est effacé et les dates sont replacées dans le futur. Réservé à la
// réservation nommée ci-dessous : aucune autre réservation ne peut être remise à zéro par ce biais.
export const NOM_RESERVATION_TEST = "TEST Espace Voyageur";

export async function reinitialiserReservationTest(reservationId: string): Promise<boolean> {
  const db = getDb();
  const res = await db.execute(sql`SELECT villa_id FROM reservations WHERE id = ${reservationId} AND guest_name = ${NOM_RESERVATION_TEST}`);
  const ligne = ((res as unknown as { rows?: { villa_id: string | null }[] }).rows ?? [])[0];
  if (!ligne) return false;

  // Les tables de l'espace voyageur sont créées à la volée : on s'assure qu'elles existent.
  const { assurerTablesVoyageur } = await import("@/lib/activite-voyageur");
  const { assurerColonnesExtras } = await import("@/lib/extras-paiement");
  await assurerTablesVoyageur();
  await assurerColonnesExtras();
  const { assurerTableCodesPromo } = await import("@/lib/fidelisation");
  await assurerTableCodesPromo();

  await db.execute(sql`DELETE FROM demandes_services WHERE reservation_id = ${reservationId}`);
  await db.execute(sql`DELETE FROM activite_voyageur WHERE reservation_id = ${reservationId}`);
  await db.execute(sql`DELETE FROM voyageur_coordonnees WHERE reservation_id = ${reservationId}`);
  await db.execute(sql`DELETE FROM voyageur_propositions WHERE reservation_id = ${reservationId}`);
  await db.execute(sql`DELETE FROM codes_promo WHERE reservation_origine_id = ${reservationId}`);
  await db.execute(sql`DELETE FROM sejour_evenements WHERE reservation_id = ${reservationId}`).catch(() => undefined);

  // Dates toujours dans le futur : arrivée dans 3 jours, départ 4 jours plus tard (heures du Maroc en UTC).
  const arrivee = new Date();
  arrivee.setUTCDate(arrivee.getUTCDate() + 3);
  arrivee.setUTCHours(15, 0, 0, 0);
  const depart = new Date(arrivee);
  depart.setUTCDate(depart.getUTCDate() + 4);
  depart.setUTCHours(11, 0, 0, 0);
  await db.execute(sql`UPDATE reservations SET notes = NULL, guest_phone = NULL, guest_email = NULL, check_in = ${arrivee.toISOString()}, check_out = ${depart.toISOString()}, nb_adultes = 2, nb_enfants = 0, updated_at = now() WHERE id = ${reservationId}`);

  // Fiche de police vierge (créée si besoin) pour tester aussi cette étape.
  const fiches = await db.execute(sql`SELECT id FROM gendarmerie_forms WHERE reservation_id = ${reservationId}`);
  const liste = ((fiches as unknown as { rows?: { id: string }[] }).rows ?? []) as { id: string }[];
  if (liste.length === 0) {
    await db.execute(sql`INSERT INTO gendarmerie_forms (reservation_id, villa_id, statut, nb_adultes_prevu) VALUES (${reservationId}, ${ligne.villa_id}, 'en_attente', 2)`);
  } else {
    for (const f of liste) await db.execute(sql`DELETE FROM gendarmerie_occupants WHERE form_id = ${f.id}`);
    await db.execute(sql`UPDATE gendarmerie_forms SET statut = 'en_attente', completed_at = NULL, nb_adultes_prevu = 2 WHERE reservation_id = ${reservationId}`);
  }
  return true;
}
