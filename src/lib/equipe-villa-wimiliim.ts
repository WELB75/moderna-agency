import { and, eq, inArray } from "drizzle-orm";
import type { getDb } from "@/db";
import { personnel, personnelAffectations } from "@/db/schema";

// Villa Wimiliim (n°16) : Aicha est la femme de ménage fixe (Kamel, 2026-12-18). Elle est posée
// d'office sur le ménage de départ de chaque séjour, tant que personne d'autre n'y est affecté :
// l'équipe peut toujours choisir quelqu'un d'autre pour un séjour précis (ajouter une autre
// personne suffit, Aicha n'est alors pas rajoutée). Elle est enregistrée « Aisha » dans la table
// personnel (fiche ménage).
export const VILLA_WIMILIIM_ID = "ea6cd59d-287b-41f8-8d4f-aa147b93d083";
const AICHA_MENAGE = "5830a6c3-2585-4da7-8271-2d2d5cad972a";

type Db = ReturnType<typeof getDb>;

// Idempotent. Retourne vrai si au moins une affectation a été créée.
export async function synchroniserMenageWimiliim(db: Db, reservationIds: string[]): Promise<boolean> {
  if (reservationIds.length === 0) return false;
  const existantes = await db
    .select({ reservationId: personnelAffectations.reservationId })
    .from(personnelAffectations)
    .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
    .where(and(inArray(personnelAffectations.reservationId, reservationIds), eq(personnel.role, "menage"), eq(personnelAffectations.moment, "depart")));
  const dejaServies = new Set(existantes.map((e) => e.reservationId));
  const aPoser = reservationIds.filter((id) => !dejaServies.has(id));
  if (aPoser.length === 0) return false;
  await db.insert(personnelAffectations).values(aPoser.map((reservationId) => ({ reservationId, personnelId: AICHA_MENAGE, moment: "depart" as const }))).onConflictDoNothing();
  return true;
}
