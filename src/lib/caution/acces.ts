import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { accesSoumisACaution } from "./regles";
import { montantDemande } from "./service";

const JOUR_MS = 24 * 60 * 60 * 1000;

export type VerrouAcces = {
  bloque: boolean;
  // Caution validée (Stripe ou cochée par l'équipe), ici ou sur le séjour prolongé.
  validee: boolean;
  // Réservation Beds24 sur laquelle payer en ligne ; null = pas de lien possible (WhatsApp).
  beds24BookingId: string | null;
};

export async function verrouAcces(reservationId: string): Promise<VerrouAcces> {
  const db = getDb();
  const champs = {
    id: reservations.id,
    guestName: reservations.guestName,
    checkIn: reservations.checkIn,
    checkOut: reservations.checkOut,
    canal: reservations.canal,
    villaId: reservations.villaId,
    beds24BookingId: reservations.beds24BookingId,
    caution: reservations.caution,
    cautionPayee: reservations.cautionPayee,
    devise: reservations.devisePaiement,
    beds24RoomId: villas.beds24RoomId,
  };
  const [r] = await db.select(champs).from(reservations).leftJoin(villas, eq(reservations.villaId, villas.id)).where(eq(reservations.id, reservationId)).limit(1);
  if (!r) return { bloque: false, validee: false, beds24BookingId: null };

  // Prolongation et séjour d'origine (même logement, même voyageur, dates qui se touchent) : une
  // seule caution pour les deux.
  const nom = r.guestName.trim().toLowerCase();
  const voisines = r.villaId
    ? (await db.select(champs).from(reservations).leftJoin(villas, eq(reservations.villaId, villas.id)).where(and(eq(reservations.villaId, r.villaId), ne(reservations.status, "annulee")))).filter(
        (v) =>
          v.id !== r.id &&
          v.guestName.trim().toLowerCase() === nom &&
          (Math.abs(v.checkOut.getTime() - r.checkIn.getTime()) <= JOUR_MS || Math.abs(v.checkIn.getTime() - r.checkOut.getTime()) <= JOUR_MS),
      )
    : [];

  const montant = (x: typeof r) =>
    x.beds24BookingId ? montantDemande(x.caution, x.devise, x.beds24RoomId) : Number(x.caution) > 0 ? Math.round(Number(x.caution) * 100) : null;

  const validee = r.cautionPayee || voisines.some((v) => v.cautionPayee);
  let du = montant(r) ? r : null;
  // Prolongation sans caution propre : celle du séjour d'origine reste due.
  du ??= voisines.find((v) => !(v.canal ?? "").toLowerCase().includes("airbnb") && montant(v)) ?? null;

  const bloque = accesSoumisACaution({ canal: r.canal, sansVoyageur: sejourSansVoyageur(r), arrivee: r.checkIn, validee, montantDu: du !== null });
  return { bloque, validee, beds24BookingId: du?.beds24BookingId ?? r.beds24BookingId };
}
