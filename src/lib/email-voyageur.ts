import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { estEquipeConnectee } from "@/lib/consultations-lien";
import { emailReel } from "@/lib/data-clients";

// Faut-il demander son e-mail au voyageur avant sa fiche de police ? Oui tant que la réservation
// n'en a pas de vrai (une adresse relais Booking/Airbnb ne compte pas). Jamais pour l'équipe.
export async function emailRequis(reservationId: string | null | undefined): Promise<boolean> {
  if (!reservationId || (await estEquipeConnectee())) return false;
  const [r] = await getDb().select({ email: reservations.guestEmail }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  return Boolean(r) && !emailReel(r.email);
}
