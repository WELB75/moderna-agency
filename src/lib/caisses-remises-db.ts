// Remises d'espèces encaissées chez les clients (extras) : la personne qui a l'argent en main le
// remet à l'agence en deux temps (Kamel, 2026-12-14). Elle déclare « je remets X », un
// administrateur confirme « Reçu ». Tant que ce n'est pas confirmé, la somme reste « en transit ».
// Tables créées à la première utilisation, comme reservation_lignes (pas de migration à lancer).
//
// Deux soldes distincts, jamais additionnés (conseil des comptables) :
//  - l'avance : argent confié par la société pour dépenser (cash_entries) ;
//  - les espèces clients à remettre : extras encaissés en espèces (reservation_encaissements).
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableEncaissements } from "@/lib/encaissements-db";
import { caisseDuPrenom, type CaissePerso } from "@/lib/caisses-perso";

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

export type ExtraEnMain = {
  id: string;
  reservationId: string;
  caisse: CaissePerso;
  montant: number;
  devise: string;
  le: string;
  client: string | null;
  logement: string | null;
  prestation: string | null;
  remiseId: string | null;
};

// Extras encaissés en espèces et pas encore remis à l'agence (remiseId null), ou déclarés en
// remise et en attente de confirmation (remiseId renseigné).
export async function extrasEnMain(): Promise<ExtraEnMain[]> {
  await assurerTablesRemises();
  const res = await getDb().execute(sql`
    SELECT e.id, e.reservation_id, e.montant, e.devise, e.par, e.created_at, e.cle_ligne, e.remise_id,
           r.guest_name, v.nom AS villa_nom
    FROM reservation_encaissements e
    LEFT JOIN reservations r ON r.id = e.reservation_id
    LEFT JOIN villas v ON v.id = r.villa_id
    LEFT JOIN caisse_remises cr ON cr.id = e.remise_id
    WHERE e.objet = 'extra' AND e.moyen = 'especes' AND e.reverse_mode IS NULL
      AND (e.remise_id IS NULL OR cr.statut = 'en_attente')
    ORDER BY e.created_at DESC
  `);
  const out: ExtraEnMain[] = [];
  for (const row of res.rows as { id: string; reservation_id: string; montant: string; devise: string; par: string | null; created_at: string | Date; cle_ligne: string | null; remise_id: string | null; guest_name: string | null; villa_nom: string | null }[]) {
    const caisse = caisseDuPrenom(row.par);
    if (!caisse) continue;
    out.push({
      id: row.id,
      reservationId: row.reservation_id,
      caisse,
      montant: Number(row.montant),
      devise: row.devise,
      le: new Date(row.created_at).toISOString(),
      client: row.guest_name,
      logement: row.villa_nom,
      prestation: row.cle_ligne ? row.cle_ligne.replace(/^autre\|/, "") : null,
      remiseId: row.remise_id,
    });
  }
  return out;
}

// Espèces encaissées par quelqu'un qui n'a pas de caisse (ex. « Chauffeur ») : à rattacher à la main.
export async function extrasSansCaisse(): Promise<{ par: string; montant: number; devise: string; nb: number }[]> {
  await assurerTablesRemises();
  const res = await getDb().execute(sql`
    SELECT coalesce(nullif(trim(e.par), ''), 'Non renseigné') AS par, e.devise, sum(e.montant) AS montant, count(*) AS nb
    FROM reservation_encaissements e
    WHERE e.objet = 'extra' AND e.moyen = 'especes' AND e.reverse_mode IS NULL AND e.remise_id IS NULL
    GROUP BY 1, 2
  `);
  return (res.rows as { par: string; devise: string; montant: string; nb: string }[])
    .filter((r) => !caisseDuPrenom(r.par))
    .map((r) => ({ par: r.par, devise: r.devise, montant: Number(r.montant), nb: Number(r.nb) }));
}

export type RemiseCaisse = {
  id: string;
  personne: CaissePerso;
  montant: number;
  devise: string;
  statut: "en_attente" | "confirmee" | "refusee";
  montantRecu: number | null;
  nbLignes: number;
  creePar: string | null;
  creeLe: string;
  traitePar: string | null;
  traiteLe: string | null;
  motif: string | null;
};

export async function remisesRecentes(opts: { personne?: CaissePerso; limite?: number } = {}): Promise<RemiseCaisse[]> {
  await assurerTablesRemises();
  const limite = Math.min(opts.limite ?? 30, 100);
  const res = opts.personne
    ? await getDb().execute(sql`SELECT * FROM caisse_remises WHERE personne = ${opts.personne} ORDER BY cree_le DESC LIMIT ${limite}`)
    : await getDb().execute(sql`SELECT * FROM caisse_remises ORDER BY cree_le DESC LIMIT ${limite}`);
  return (res.rows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    personne: String(r.personne) as CaissePerso,
    montant: Number(r.montant),
    devise: String(r.devise),
    statut: String(r.statut) as RemiseCaisse["statut"],
    montantRecu: r.montant_recu == null ? null : Number(r.montant_recu),
    nbLignes: Number(r.nb_lignes ?? 0),
    creePar: (r.cree_par_nom as string | null) ?? null,
    creeLe: new Date(r.cree_le as string).toISOString(),
    traitePar: (r.traite_par_nom as string | null) ?? null,
    traiteLe: r.traite_le ? new Date(r.traite_le as string).toISOString() : null,
    motif: (r.motif as string | null) ?? null,
  }));
}
