import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Numéro de vol d'une arrivée + dernière réponse FlightAware (Kamel, 2026-12-18 : « connecter les
// avions avec FlightAware »). Table créée à la volée, comme les autres : pas de migration.
let tablePrete: Promise<void> | null = null;
export function assurerTableVols(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS vols_reservation (
          reservation_id uuid PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
          numero text NOT NULL,
          donnees jsonb,
          erreur text,
          maj_le timestamptz,
          cree_le timestamptz NOT NULL DEFAULT now()
        )
      `);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}
