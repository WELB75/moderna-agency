"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { assurerTableVols } from "@/lib/vols-db";
import { actualiserVol, type VolReservation } from "@/lib/vols";

async function arriveeDe(reservationId: string): Promise<Date> {
  const [r] = await getDb().select({ checkIn: reservations.checkIn }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!r) throw new Error("Réservation introuvable.");
  return new Date(r.checkIn);
}

// Enregistre (ou efface, si vide) le numéro de vol de l'arrivée et interroge tout de suite FlightAware.
export async function enregistrerNumeroVol(reservationId: string, numero: string): Promise<VolReservation | null> {
  await auth.protect();
  const propre = numero.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const arrivee = await arriveeDe(reservationId);
  await assurerTableVols();
  const db = getDb();
  if (!propre) {
    await db.execute(sql`DELETE FROM vols_reservation WHERE reservation_id = ${reservationId}`);
    revalidatePath(`/reservations/${reservationId}`);
    return null;
  }
  await db.execute(sql`
    INSERT INTO vols_reservation (reservation_id, numero) VALUES (${reservationId}, ${propre})
    ON CONFLICT (reservation_id) DO UPDATE SET numero = EXCLUDED.numero, donnees = NULL, erreur = NULL, maj_le = NULL
  `);
  const vol = await actualiserVol(reservationId, arrivee, true);
  revalidatePath(`/reservations/${reservationId}`);
  return vol;
}

// Appelée régulièrement par les cartes affichées : le serveur ne réinterroge FlightAware que si la
// dernière réponse est trop ancienne (voir delaiAvantRelance), donc plusieurs écrans = une requête.
export async function rafraichirVol(reservationId: string, forcer = false): Promise<VolReservation | null> {
  await auth.protect();
  return actualiserVol(reservationId, await arriveeDe(reservationId), forcer);
}
