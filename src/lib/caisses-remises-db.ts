// Tables des remises d'espèces d'extras (caisse_remises, colonne remise_id), créées à la première
// utilisation. Plus utilisées par la Caisse depuis le 2026-12-15 (les extras n'y figurent plus, leur
// suivi est dans la fiche réservation et la compta) : les données restent en base, rien n'est lu.
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableEncaissements } from "@/lib/encaissements-db";

let tablesPretes: Promise<void> | null = null;

export function assurerTablesRemises(): Promise<void> {
  if (!tablesPretes) {
    tablesPretes = (async () => {
      await assurerTableEncaissements();
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS caisse_remises (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          personne text NOT NULL,
          montant numeric(10,2) NOT NULL,
          devise text NOT NULL,
          statut text NOT NULL DEFAULT 'en_attente',
          montant_recu numeric(10,2),
          nb_lignes integer NOT NULL DEFAULT 0,
          cree_par_nom text,
          cree_le timestamptz NOT NULL DEFAULT now(),
          traite_par_nom text,
          traite_le timestamptz,
          motif text,
          cash_entry_id uuid
        )
      `);
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS remise_id uuid`);
    })().catch((err) => {
      tablesPretes = null;
      throw err;
    });
  }
  return tablesPretes;
}
