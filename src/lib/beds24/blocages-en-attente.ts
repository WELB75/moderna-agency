import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { fermerDatesBeds24 } from "@/lib/beds24/fermeture";
import { journaliser } from "@/lib/journal";

// Blocage enregistré hors de l'app (raw_data.aFermerBeds24) : seul le serveur a la clé Beds24, la
// synchro ferme donc les nuits, puis retire le drapeau. En cas d'échec il reste, et la synchro
// suivante réessaie.
export async function fermerBlocagesEnAttente(): Promise<void> {
  const db = getDb();
  const enAttente = await db
    .select({
      id: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      villaId: villas.id,
      villaNom: villas.nom,
      roomId: villas.beds24RoomId,
    })
    .from(reservations)
    .innerJoin(villas, eq(reservations.villaId, villas.id))
    .where(and(eq(reservations.status, "confirmee"), gt(reservations.checkOut, new Date()), sql`${reservations.rawData}->>'aFermerBeds24' = 'true'`));

  for (const r of enAttente) {
    if (!r.roomId) continue;
    const debut = r.checkIn.toISOString().slice(0, 10);
    // Beds24 attend la dernière NUIT, pas le jour du départ.
    const derniere = new Date(r.checkOut.getTime() - 86_400_000).toISOString().slice(0, 10);
    if (derniere < debut) continue;
    const resultat = await fermerDatesBeds24(Number(r.roomId), debut, derniere);
    if (resultat.statut === "ok") {
      await db.update(reservations).set({ rawData: sql`${reservations.rawData} - 'aFermerBeds24'` }).where(eq(reservations.id, r.id));
    }
    await journaliser({
      action: "creation",
      auteur: { type: "humain", id: null, nom: "Kamel (via Claude)", email: null },
      reservationId: r.id,
      villaId: r.villaId,
      villaNom: r.villaNom,
      resume: `${r.guestName} · fermeture des dates`,
      beds24Statut: resultat.statut,
      beds24Detail: resultat.detail,
    });
  }
}
