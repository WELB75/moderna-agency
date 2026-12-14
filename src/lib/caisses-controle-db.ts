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

// Espèces que la personne devrait avoir en main : avance (confié − dépensé − restitué) + espèces des
// clients pas encore remises. Les remises déjà déclarées (en transit) ne comptent plus : l'argent a
// quitté sa poche.
export async function theoriquePersonne(personne: CaissePerso, devise: string): Promise<{ avance: number; clients: number; total: number }> {
  await assurerTablesControle();
  const db = getDb();
  const a = await db.execute(sql`
    SELECT coalesce(sum(CASE type WHEN 'remise' THEN montant WHEN 'depense' THEN -montant WHEN 'restitution' THEN -montant ELSE 0 END), 0) AS avance
    FROM cash_entries WHERE caisse = ${personne} AND devise = ${devise}
  `);
  const c = await db.execute(sql`
    SELECT coalesce(sum(e.montant), 0) AS clients FROM reservation_encaissements e
    WHERE e.objet = 'extra' AND e.moyen = 'especes' AND e.reverse_mode IS NULL AND e.remise_id IS NULL
      AND e.devise = ${devise} AND lower(split_part(trim(coalesce(e.par, '')), ' ', 1)) = ${personne}
  `);
  const avance = Number((a.rows[0] as { avance: string }).avance);
  const clients = Number((c.rows[0] as { clients: string }).clients);
  return { avance, clients, total: Math.round((avance + clients) * 100) / 100 };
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

  // Espèces clients gardées depuis plus de 7 jours.
  const anciens = await db.execute(sql`
    SELECT lower(split_part(trim(coalesce(e.par, '')), ' ', 1)) AS p, min(e.created_at) AS plus_ancien, e.devise, sum(e.montant) AS montant
    FROM reservation_encaissements e
    WHERE e.objet = 'extra' AND e.moyen = 'especes' AND e.reverse_mode IS NULL AND e.remise_id IS NULL
    GROUP BY 1, 3
  `);
  for (const r of anciens.rows as { p: string; plus_ancien: string; devise: string; montant: string }[]) {
    const c = cibles.find((x) => x.code === r.p);
    if (!c) continue;
    const jours = Math.floor((maintenant - new Date(r.plus_ancien).getTime()) / JOUR);
    if (jours >= 7) alertes.push({ niveau: "rouge", personne: c.code, texte: `${c.nom} garde ${Math.round(Number(r.montant))} ${r.devise} d'espèces clients depuis ${jours} jours : à remettre.` });
  }

  // Remises déclarées mais pas confirmées depuis plus de 48 h.
  const attente = await db.execute(sql`SELECT personne, montant, devise, cree_le FROM caisse_remises WHERE statut = 'en_attente'`);
  for (const r of attente.rows as { personne: string; montant: string; devise: string; cree_le: string }[]) {
    if (!cibles.some((c) => c.code === r.personne)) continue;
    const heures = (maintenant - new Date(r.cree_le).getTime()) / 3_600_000;
    if (heures >= 48) alertes.push({ niveau: "orange", personne: r.personne as CaissePerso, texte: `Remise de ${nomCaissePerso(r.personne)} (${Math.round(Number(r.montant))} ${r.devise}) en attente de confirmation depuis ${Math.floor(heures / 24)} jours.` });
  }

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
