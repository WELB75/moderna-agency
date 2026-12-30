import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Réglages d'une dépense de caisse pour le relevé propriétaire (cahier des charges du 2026-12-30) :
// sa vraie date (une dépense de décembre saisie le 2 janvier reste en décembre) et, si la
// comptabilité l'a choisi à la main, facturée ou non au propriétaire. La caisse elle-même garde sa
// date de saisie : ses soldes ne bougent pas. Pas de clé étrangère : une dépense restaurée depuis la
// corbeille retrouve ainsi ses réglages.
export type ReglageDepense = { date: string | null; facturee: boolean | null };

let tablePrete: Promise<void> | null = null;
export function assurerTableDepensesReleve(): Promise<void> {
  tablePrete ??= (async () => {
    const db = getDb();
    await db.execute(sql`CREATE TABLE IF NOT EXISTS releve_depenses (cash_entry_id uuid PRIMARY KEY, date_depense date, facturee boolean)`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS releve_depenses_ajoutees (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        villa_id uuid NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
        date_depense date NOT NULL,
        type text NOT NULL,
        description text,
        montant numeric(12,2) NOT NULL,
        devise text NOT NULL DEFAULT 'MAD',
        photos jsonb NOT NULL DEFAULT '[]'::jsonb,
        par text,
        cree_le timestamptz NOT NULL DEFAULT now()
      )
    `);
  })().catch((err) => {
    tablePrete = null;
    throw err;
  });
  return tablePrete;
}

// Dépenses ajoutées par la comptabilité directement sur le relevé (pisciniste, jardinier...) : elles
// ne passent par aucune caisse, donc ne changent aucun solde.
export type DepenseAjoutee = { id: string; villaId: string; date: string; type: string; description: string | null; montant: number; devise: string; photos: string[]; par: string | null };

export async function depensesAjoutees(filtre: { mois?: string; villaId?: string; id?: string }): Promise<DepenseAjoutee[]> {
  await assurerTableDepensesReleve();
  const res = await getDb().execute(sql`
    SELECT id, villa_id, to_char(date_depense, 'YYYY-MM-DD') AS date, type, description, montant, devise, photos, par
    FROM releve_depenses_ajoutees
    WHERE (${filtre.mois ?? null}::text IS NULL OR to_char(date_depense, 'YYYY-MM') = ${filtre.mois ?? null}::text)
      AND (${filtre.villaId ?? null}::uuid IS NULL OR villa_id = ${filtre.villaId ?? null}::uuid)
      AND (${filtre.id ?? null}::uuid IS NULL OR id = ${filtre.id ?? null}::uuid)
    ORDER BY date_depense, cree_le
  `);
  return (res.rows as { id: string; villa_id: string; date: string; type: string; description: string | null; montant: string; devise: string; photos: string[] | null; par: string | null }[]).map((r) => ({
    id: r.id, villaId: r.villa_id, date: r.date, type: r.type, description: r.description, montant: Number(r.montant), devise: r.devise, photos: r.photos ?? [], par: r.par,
  }));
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
