"use server";

import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { gendarmerieForms, reservations } from "@/db/schema";
import { emailReel } from "@/lib/data-clients";

// Action publique (fiche de police, sans compte) : l'id de la fiche borne la portée, et un vrai
// e-mail déjà connu n'est jamais remplacé.
export async function enregistrerEmailFiche(formId: string, saisie: string): Promise<{ ok: boolean }> {
  const email = emailReel(String(saisie ?? "").slice(0, 200));
  if (!email || !/^[0-9a-f-]{36}$/i.test(formId)) return { ok: false };
  const db = getDb();
  const [r] = await db
    .select({ id: reservations.id, email: reservations.guestEmail })
    .from(gendarmerieForms)
    .innerJoin(reservations, eq(gendarmerieForms.reservationId, reservations.id))
    .where(eq(gendarmerieForms.id, formId))
    .limit(1);
  if (!r) return { ok: false };
  if (!emailReel(r.email)) await db.update(reservations).set({ guestEmail: email, updatedAt: new Date() }).where(eq(reservations.id, r.id));
  return { ok: true };
}
