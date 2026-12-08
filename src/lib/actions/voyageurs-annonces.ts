"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { gendarmerieForms } from "@/db/schema";

// Prénoms des personnes qui doivent encore scanner leur passeport, saisis dans l'espace voyageur
// (Kamel, 2026-12-08 : « j'ai besoin de savoir qui n'a pas scanné »). Sans auth.protect() : le
// voyageur passe par son lien public /sejour/[réservation].
export async function enregistrerNomsAttendus(reservationId: string, noms: string[]): Promise<void> {
  const propres = noms
    .map((n) => String(n).trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 30);
  await getDb().update(gendarmerieForms).set({ nomsAttendus: propres }).where(eq(gendarmerieForms.reservationId, reservationId));
  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/dashboard");
}
