// Contrôles de caisse (Kamel, 2026-12-14, après l'avis des comptables) : comptage physique avec écart,
// alertes d'ancienneté, corbeille des mouvements supprimés. Tables créées à la première utilisation.
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { CAISSES_PERSO, nomCaissePerso, type CaissePerso } from "@/lib/caisses-perso";
import { assurerTablesRemises } from "@/lib/caisses-remises-db";

let tablesPretes: Promise<void> | null = null;

export function assurerTablesControle(): Promise<void> {
  if (!tablesPretes) {
    tablesPretes = (async () => {
      await assurerTablesRemises();
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS caisse_comptages (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          personne text NOT NULL,
          devise text NOT NULL,
          compte numeric(10,2) NOT NULL,
          theorique numeric(10,2) NOT NULL,
          ecart numeric(10,2) NOT NULL,
          par text,
          le timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS caisse_corbeille (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          caisse text NOT NULL,
          entree jsonb NOT NULL,
          liee jsonb,
          supprime_par text,
          supprime_le timestamptz NOT NULL DEFAULT now(),
          restaure_le timestamptz
        )
      `);
    })().catch((err) => {
      tablesPretes = null;
      throw err;
    });
  }
  return tablesPretes;
}

// Espèces que la personne devrait avoir en main : son avance (confié − dépensé − restitué). Les
// extras encaissés chez les clients n'entrent plus dans la caisse (Kamel, 2026-12-15) : leur suivi
// est dans la fiche réservation et la compta.
export async function theoriquePersonne(personne: CaissePerso, devise: string): Promise<{ avance: number; clients: number; total: number }> {
  await assurerTablesControle();
  const db = getDb();
  const a = await db.execute(sql`
    SELECT coalesce(sum(CASE type WHEN 'remise' THEN montant WHEN 'depense' THEN -montant WHEN 'restitution' THEN -montant ELSE 0 END), 0) AS avance
    FROM cash_entries WHERE caisse = ${personne} AND devise = ${devise}
  `);
  const avance = Number((a.rows[0] as { avance: string }).avance);
  return { avance, clients: 0, total: Math.round(avance * 100) / 100 };
}

export type Comptage = { id: string; personne: CaissePerso; devise: string; compte: number; theorique: number; ecart: number; par: string | null; le: string };

export async function derniersComptages(personne?: CaissePerso): Promise<Comptage[]> {
  await assurerTablesControle();
  const res = personne
    ? await getDb().execute(sql`SELECT * FROM caisse_comptages WHERE personne = ${personne} ORDER BY le DESC LIMIT 12`)
    : await getDb().execute(sql`SELECT * FROM caisse_comptages ORDER BY le DESC LIMIT 60`);
  return (res.rows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    personne: String(r.personne) as CaissePerso,
    devise: String(r.devise),
    compte: Number(r.compte),
    theorique: Number(r.theorique),
    ecart: Number(r.ecart),
    par: (r.par as string | null) ?? null,
    le: new Date(r.le as string).toISOString(),
  }));
}

export type AlerteCaisse = { niveau: "rouge" | "orange"; personne: CaissePerso | null; texte: string };

const JOUR = 86_400_000;

// Alertes d'ancienneté et d'écart, pour une personne ou pour toute l'équipe.
export async function alertesCaisse(personne?: CaissePerso): Promise<AlerteCaisse[]> {
  await assurerTablesControle();
  const db = getDb();
  const maintenant = Date.now();
  const alertes: AlerteCaisse[] = [];
  const cibles = personne ? CAISSES_PERSO.filter((c) => c.code === personne) : CAISSES_PERSO;

  // Dépenses sans photo depuis plus de 24 h, et avance négative.
  const sansPhoto = await db.execute(sql`
    SELECT caisse, count(*) AS nb FROM cash_entries
    WHERE type = 'depense' AND caisse <> 'societe' AND jsonb_array_length(coalesce(photo_urls, '[]'::jsonb)) = 0 AND created_at < now() - interval '24 hours'
      AND created_at > now() - interval '60 days'
    GROUP BY caisse
  `);
  for (const r of sansPhoto.rows as { caisse: string; nb: string }[]) {
    if (!cibles.some((c) => c.code === r.caisse)) continue;
    alertes.push({ niveau: "orange", personne: r.caisse as CaissePerso, texte: `${nomCaissePerso(r.caisse)} : ${r.nb} dépense(s) sans photo de justificatif.` });
  }
  const negatives = await db.execute(sql`
    SELECT caisse, devise, sum(CASE type WHEN 'remise' THEN montant WHEN 'depense' THEN -montant WHEN 'restitution' THEN -montant ELSE 0 END) AS avance
    FROM cash_entries WHERE caisse <> 'societe' GROUP BY caisse, devise
  `);
  for (const r of negatives.rows as { caisse: string; devise: string; avance: string }[]) {
    if (!cibles.some((c) => c.code === r.caisse)) continue;
    if (Number(r.avance) < 0) alertes.push({ niveau: "orange", personne: r.caisse as CaissePerso, texte: `L'avance de ${nomCaissePerso(r.caisse)} est négative (${Math.round(Number(r.avance))} ${r.devise}) : une avance manque ou une écriture est fausse.` });
  }

  // Comptage : dernier écart non nul, et comptage de plus de 7 jours (seulement pour qui détient de l'argent).
  const comptes = await db.execute(sql`SELECT DISTINCT ON (personne, devise) personne, devise, ecart, le FROM caisse_comptages ORDER BY personne, devise, le DESC`);
  const parPersonne = new Map<string, { ecart: number; devise: string; le: string }[]>();
  for (const r of comptes.rows as { personne: string; devise: string; ecart: string; le: string }[]) {
    parPersonne.set(r.personne, [...(parPersonne.get(r.personne) ?? []), { ecart: Number(r.ecart), devise: r.devise, le: r.le }]);
  }
  for (const c of cibles.filter((x) => x.code !== "brahim" || personne === "brahim")) {
    const liste = parPersonne.get(c.code) ?? [];
    for (const x of liste) {
      if (Math.abs(x.ecart) >= 50) alertes.push({ niveau: "rouge", personne: c.code, texte: `Écart de caisse ${c.nom} : ${x.ecart > 0 ? "+" : ""}${Math.round(x.ecart)} ${x.devise} au dernier comptage.` });
    }
    const dernier = liste.length ? Math.max(...liste.map((x) => new Date(x.le).getTime())) : 0;
    if (dernier === 0 || maintenant - dernier > 7 * JOUR) {
      alertes.push({ niveau: "orange", personne: c.code, texte: dernier === 0 ? `${c.nom} n'a encore jamais compté sa caisse.` : `${c.nom} n'a pas compté sa caisse depuis plus d'une semaine.` });
    }
  }

  return alertes.sort((a, b) => (a.niveau === b.niveau ? 0 : a.niveau === "rouge" ? -1 : 1));
}

export type MouvementSupprime = { id: string; caisse: string; type: string; montant: number; devise: string; description: string | null; supprimePar: string | null; supprimeLe: string };

export async function corbeilleCaisse(): Promise<MouvementSupprime[]> {
  await assurerTablesControle();
  const res = await getDb().execute(sql`SELECT * FROM caisse_corbeille WHERE restaure_le IS NULL ORDER BY supprime_le DESC LIMIT 20`);
  return (res.rows as Record<string, unknown>[]).map((r) => {
    const e = r.entree as Record<string, unknown>;
    return {
      id: String(r.id),
      caisse: String(r.caisse),
      type: String(e.type ?? ""),
      montant: Number(e.montant ?? 0),
      devise: String(e.devise ?? "MAD"),
      description: (e.description as string | null) ?? null,
      supprimePar: (r.supprime_par as string | null) ?? null,
      supprimeLe: new Date(r.supprime_le as string).toISOString(),
    };
  });
}
