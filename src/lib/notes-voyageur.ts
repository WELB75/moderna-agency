import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";

// L'espace voyageur recopiait ses choix en texte dans les notes. Depuis le 2026-12-31 (Kamel :
// « pas un champ texte, un truc propre d'un coup d'œil ») la fiche les montre à part (demandes,
// extras, coordonnées) : on retire ces anciennes lignes, le reste des notes n'est jamais touché.
export const PREFIXE_NOTE = "[Espace voyageur]";

export async function synchroniserNotesVoyageur(reservationId: string): Promise<void> {
  try {
    const db = getDb();
    const [resa] = await db.select({ notes: reservations.notes }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
    if (!resa?.notes?.includes(PREFIXE_NOTE)) return;
    const reste = resa.notes.split("\n").filter((l) => !l.startsWith(PREFIXE_NOTE)).join("\n").trimEnd();
    await db.update(reservations).set({ notes: reste || null, updatedAt: new Date() }).where(eq(reservations.id, reservationId));
  } catch (e) {
    console.error("[notes-voyageur] nettoyage impossible :", e);
  }
}
