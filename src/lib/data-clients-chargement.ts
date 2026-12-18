import { asc, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { assurerTablesVoyageur } from "@/lib/activite-voyageur";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { regrouperClients, type ClientData, type SejourData } from "@/lib/data-clients";

// Tous les séjours de voyageurs depuis le début (réservations non annulées ; ni blocages, ni
// séjours du propriétaire ou de la famille), regroupés en clients pour l'onglet Data. Tous les
// logements comptent, y compris ceux retirés de la gestion : c'est un historique.
// Deux requêtes légères : les réservations (sans leur raw_data entier, seulement le pays et la
// langue transmis par la plateforme) et les coordonnées données par les voyageurs dans leur espace.
export async function chargerClientsData(maintenant: Date = new Date()): Promise<ClientData[]> {
  const db = getDb();
  const lignes = await db
    .select({
      reservationId: reservations.id,
      guestName: reservations.guestName,
      telephone: reservations.guestPhone,
      email: reservations.guestEmail,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      voyageurs: reservations.guestsCount,
      nbAdultes: reservations.nbAdultes,
      nbEnfants: reservations.nbEnfants,
      canal: reservations.canal,
      loyer: reservations.loyerTotal,
      devise: reservations.devisePaiement,
      logement: villas.nom,
      typeLogement: villas.type,
      paysPlateforme: sql<string | null>`${reservations.rawData}->'beds24Infos'->>'pays'`,
      langue: sql<string | null>`${reservations.rawData}->'beds24Infos'->>'langue'`,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(ne(reservations.status, "annulee"))
    .orderBy(asc(reservations.checkIn));

  const coordonnees = new Map<string, { whatsapp: string | null; email: string | null }>();
  try {
    await assurerTablesVoyageur();
    const res = await db.execute(sql`SELECT reservation_id, whatsapp, email FROM voyageur_coordonnees`);
    const rows = (Array.isArray(res) ? res : ((res as unknown as { rows?: unknown[] }).rows ?? [])) as { reservation_id: string; whatsapp: string | null; email: string | null }[];
    for (const r of rows) coordonnees.set(r.reservation_id, { whatsapp: r.whatsapp, email: r.email });
  } catch (e) {
    console.error("[data] coordonnées de l'espace voyageur illisibles :", e);
  }

  const sejours: SejourData[] = lignes
    .filter((l) => l.guestName?.trim() && !sejourSansVoyageur({ canal: l.canal, guestName: l.guestName }))
    .map((l) => {
      const c = coordonnees.get(l.reservationId);
      const groupe = l.voyageurs ?? ((l.nbAdultes ?? 0) + (l.nbEnfants ?? 0) || null);
      const type = l.typeLogement === "villa" || l.typeLogement === "appartement" ? l.typeLogement : null;
      return {
        reservationId: l.reservationId,
        guestName: l.guestName,
        telephone: l.telephone,
        email: l.email,
        whatsappVoyageur: c?.whatsapp ?? null,
        emailVoyageur: c?.email ?? null,
        checkIn: new Date(l.checkIn).toISOString(),
        checkOut: new Date(l.checkOut).toISOString(),
        voyageurs: groupe,
        canal: l.canal,
        logement: l.logement,
        typeLogement: type,
        paysPlateforme: l.paysPlateforme,
        langue: l.langue,
        loyer: l.loyer === null ? null : Number(l.loyer) || null,
        devise: l.devise,
      };
    });
  return regrouperClients(sejours, maintenant);
}
