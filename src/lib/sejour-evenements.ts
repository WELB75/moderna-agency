import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Statistiques d'usage de l'espace voyageur (/sejour/[id]) — Kamel, 2026-12-10 : savoir sur quels
// onglets et catégories (bagages, cuisine...) les clients cliquent le plus. Aucun cookie ni
// identifiant personnel : on rattache l'événement à la réservation, jamais à une personne ou une IP.
// Une ligne par réservation, type, cible et heure marocaine (compteur `nb`), comme consultations_lien.

export const TYPES_EVENEMENT = ["onglet", "volet", "service", "demande", "langue", "lien"] as const;
export type TypeEvenement = (typeof TYPES_EVENEMENT)[number];

let tablePrete: Promise<void> | null = null;

export function assurerTableEvenements(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS sejour_evenements (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL,
          type text NOT NULL,
          cible text NOT NULL,
          langue text,
          creneau text NOT NULL,
          nb integer NOT NULL DEFAULT 1,
          premiere timestamptz NOT NULL DEFAULT now(),
          derniere timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS sejour_evenements_uniq_idx ON sejour_evenements (reservation_id, type, cible, creneau)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS sejour_evenements_date_idx ON sejour_evenements (premiere)`);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

export type LigneStat = { type: string; cible: string; reservations: number; clics: number };
export type StatsEspaceVoyageur = {
  jours: number;
  voyageursOuverts: number; // réservations dont le voyageur a ouvert l'espace (aperçus automatiques exclus)
  lignes: LigneStat[];
};

export async function statsEspaceVoyageur(jours: number): Promise<StatsEspaceVoyageur> {
  await assurerTableEvenements();
  const db = getDb();
  const depuis = new Date(Date.now() - jours * 86_400_000).toISOString();
  const [lignes, ouverts] = await Promise.all([
    db.execute(sql`
      SELECT type, cible, COUNT(DISTINCT reservation_id)::int AS reservations, SUM(nb)::int AS clics
      FROM sejour_evenements WHERE premiere >= ${depuis}
      GROUP BY type, cible ORDER BY reservations DESC, clics DESC
    `),
    db.execute(sql`
      SELECT COUNT(DISTINCT reservation_id)::int AS n FROM consultations_lien
      WHERE cible = 'sejour' AND robot = false AND derniere_vue >= ${depuis}
    `).catch(() => ({ rows: [{ n: 0 }] })),
  ]);
  return {
    jours,
    voyageursOuverts: Number((ouverts.rows[0] as { n: number } | undefined)?.n ?? 0),
    lignes: (lignes.rows as { type: string; cible: string; reservations: number; clics: number }[]).map((r) => ({ type: r.type, cible: r.cible, reservations: Number(r.reservations), clics: Number(r.clics) })),
  };
}
