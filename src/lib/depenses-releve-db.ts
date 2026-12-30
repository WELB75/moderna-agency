import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Réglages d'une dépense de caisse pour le relevé propriétaire (cahier des charges du 2026-12-30) :
// sa vraie date (une dépense de décembre saisie le 2 janvier reste en décembre) et, si la
// comptabilité l'a choisi à la main, facturée ou non au propriétaire. La caisse elle-même garde sa
// date de saisie : ses soldes ne bougent pas. Pas de clé étrangère : une dépense restaurée depuis la
// corbeille retrouve ainsi ses réglages.
export type ReglageDepense = { date: string | null; facturee: boolean | null };

let tablePrete: Promise<unknown> | null = null;
export function assurerTableDepensesReleve(): Promise<unknown> {
  tablePrete ??= getDb()
    .execute(sql`CREATE TABLE IF NOT EXISTS releve_depenses (cash_entry_id uuid PRIMARY KEY, date_depense date, facturee boolean)`)
    .catch((err) => {
      tablePrete = null;
      throw err;
    });
  return tablePrete;
}

export async function reglagesDepenses(): Promise<Map<string, ReglageDepense>> {
  await assurerTableDepensesReleve();
  const res = await getDb().execute(sql`SELECT cash_entry_id, to_char(date_depense, 'YYYY-MM-DD') AS date, facturee FROM releve_depenses`);
  return new Map((res.rows as { cash_entry_id: string; date: string | null; facturee: boolean | null }[]).map((r) => [r.cash_entry_id, { date: r.date, facturee: r.facturee }]));
}

export async function reglerDepense(id: string, r: { date?: string; facturee?: boolean }): Promise<void> {
  await assurerTableDepensesReleve();
  await getDb().execute(sql`
    INSERT INTO releve_depenses (cash_entry_id, date_depense, facturee) VALUES (${id}::uuid, ${r.date ?? null}::date, ${r.facturee ?? null})
    ON CONFLICT (cash_entry_id) DO UPDATE SET date_depense = COALESCE(excluded.date_depense, releve_depenses.date_depense),
      facturee = COALESCE(excluded.facturee, releve_depenses.facturee)
  `);
}

export function dateValide(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}
