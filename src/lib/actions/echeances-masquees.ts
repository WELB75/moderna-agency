"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableEcheancesMasquees } from "@/lib/echeances-masquees";
import { auteurConnecte } from "@/lib/journal";

// Retirer une arrivée de la liste « À régler avant l'arrivée » de l'accueil, ou l'y remettre.
// Rien d'autre ne change : la réservation, ses documents et ses rappels restent tels quels.
export async function definirEcheanceMasquee(reservationId: string, masquee: boolean): Promise<void> {
  await auth.protect();
  if (!/^[0-9a-f-]{36}$/i.test(reservationId)) throw new Error("Réservation inconnue.");
  await assurerTableEcheancesMasquees();
  const db = getDb();
  if (masquee) {
    const auteur = await auteurConnecte();
    await db.execute(sql`
      INSERT INTO echeances_masquees (reservation_id, masque_par)
      VALUES (${reservationId}, ${auteur.nom})
      ON CONFLICT (reservation_id) DO NOTHING
    `);
  } else {
    await db.execute(sql`DELETE FROM echeances_masquees WHERE reservation_id = ${reservationId}`);
  }
  revalidatePath("/dashboard");
}
