"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTablesVoyageur } from "@/lib/activite-voyageur";

// Côté équipe (connectée) : marquer comme « vues » les nouveautés de l'espace voyageur d'une
// réservation, ou de toutes.
export async function marquerActiviteVue(reservationId: string | null): Promise<void> {
  await auth.protect();
  await assurerTablesVoyageur();
  if (reservationId) await getDb().execute(sql`UPDATE activite_voyageur SET vu_at = now() WHERE reservation_id = ${reservationId} AND vu_at IS NULL`);
  else await getDb().execute(sql`UPDATE activite_voyageur SET vu_at = now() WHERE vu_at IS NULL`);
  revalidatePath("/dashboard");
  if (reservationId) revalidatePath(`/reservations/${reservationId}`);
}
