import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { numeroLisible, statutEffectif, type LigneDevis, type Remise, type StatutDevis } from "@/lib/devis-calcul";

// Devis établis par l'équipe (Kamel, 2026-12-15) : suivi des statuts brouillon / envoyé / accepté /
// refusé / expiré. Table créée à la volée (comme reservation_lignes) : pas de migration sur Neon.

export type Devis = {
  id: string;
  numero: string; // D-2026-0042
  clientNom: string;
  clientTelephone: string | null;
  clientEmail: string | null;
  villaId: string | null;
  villaNom: string | null;
  debut: string | null; // yyyy-MM-dd
  fin: string | null;
  nuits: number;
  devise: string;
  lignes: LigneDevis[];
  remise: Remise | null;
  valideJusqu: string | null;
  statutBrut: StatutDevis;
  statut: StatutDevis; // « expiré » calculé à la lecture
  note: string | null;
  crePar: string | null;
  createdAt: string;
  envoyeAt: string | null;
  accepteAt: string | null;
  refuseAt: string | null;
};

let tablePrete: Promise<void> | null = null;

export function assurerTableDevis(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      await getDb().execute(sql`
        CREATE TABLE IF NOT EXISTS devis (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          numero serial,
          client_nom text NOT NULL,
          client_telephone text,
          client_email text,
          villa_id uuid,
          villa_nom text,
          date_debut date,
          date_fin date,
          nuits integer NOT NULL DEFAULT 0,
          devise text NOT NULL DEFAULT 'EUR',
          lignes jsonb NOT NULL DEFAULT '[]'::jsonb,
          remise_pourcentage numeric(5,2),
          remise_code text,
          valide_jusqu date,
          statut text NOT NULL DEFAULT 'brouillon',
          note text,
          cree_par text,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now(),
          envoye_at timestamptz,
          accepte_at timestamptz,
          refuse_at timestamptz
        )
      `);
    })().catch((e) => {
      tablePrete = null; // on retentera au prochain appel
      throw e;
    });
  }
  return tablePrete;
}

function iso(v: unknown): string | null {
  if (v == null) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function jour(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

function depuisLigne(l: Record<string, unknown>, aujourdhui: string): Devis {
  const created = iso(l.created_at) ?? new Date().toISOString();
  const statutBrut = String(l.statut) as StatutDevis;
  const valideJusqu = jour(l.valide_jusqu);
  const lignes = (Array.isArray(l.lignes) ? l.lignes : []) as LigneDevis[];
  const pct = l.remise_pourcentage != null ? Number(l.remise_pourcentage) : 0;
  return {
    id: String(l.id),
    numero: numeroLisible(Number(l.numero), new Date(created).getUTCFullYear()),
    clientNom: String(l.client_nom),
    clientTelephone: (l.client_telephone as string | null) ?? null,
    clientEmail: (l.client_email as string | null) ?? null,
    villaId: (l.villa_id as string | null) ?? null,
    villaNom: (l.villa_nom as string | null) ?? null,
    debut: jour(l.date_debut),
    fin: jour(l.date_fin),
    nuits: Number(l.nuits ?? 0),
    devise: String(l.devise ?? "EUR"),
    lignes,
    remise: pct > 0 ? { pourcentage: pct, code: (l.remise_code as string | null) ?? null } : null,
    valideJusqu,
    statutBrut,
    statut: statutEffectif(statutBrut, valideJusqu, aujourdhui),
    note: (l.note as string | null) ?? null,
    crePar: (l.cree_par as string | null) ?? null,
    createdAt: created,
    envoyeAt: iso(l.envoye_at),
    accepteAt: iso(l.accepte_at),
    refuseAt: iso(l.refuse_at),
  };
}

const aujourdhuiIso = () => new Date().toISOString().slice(0, 10);

export async function listerDevis(): Promise<Devis[]> {
  await assurerTableDevis();
  const res = await getDb().execute(sql`SELECT * FROM devis ORDER BY created_at DESC LIMIT 500`);
  const auj = aujourdhuiIso();
  return (res.rows as Record<string, unknown>[]).map((l) => depuisLigne(l, auj));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function devisParId(id: string): Promise<Devis | null> {
  if (!UUID_RE.test(id)) return null;
  await assurerTableDevis();
  const res = await getDb().execute(sql`SELECT * FROM devis WHERE id = ${id} LIMIT 1`);
  const l = (res.rows as Record<string, unknown>[])[0];
  return l ? depuisLigne(l, aujourdhuiIso()) : null;
}

export type NouveauDevis = {
  clientNom: string;
  clientTelephone: string | null;
  clientEmail: string | null;
  villaId: string | null;
  villaNom: string | null;
  debut: string | null;
  fin: string | null;
  nuits: number;
  devise: string;
  lignes: LigneDevis[];
  remise: Remise | null;
  valideJusqu: string | null;
  note: string | null;
  crePar: string | null;
};

export async function insererDevis(d: NouveauDevis): Promise<Devis> {
  await assurerTableDevis();
  const res = await getDb().execute(sql`
    INSERT INTO devis (client_nom, client_telephone, client_email, villa_id, villa_nom, date_debut, date_fin, nuits, devise, lignes,
                       remise_pourcentage, remise_code, valide_jusqu, note, cree_par)
    VALUES (${d.clientNom}, ${d.clientTelephone}, ${d.clientEmail}, ${d.villaId}, ${d.villaNom}, ${d.debut}, ${d.fin}, ${d.nuits}, ${d.devise},
            ${JSON.stringify(d.lignes)}::jsonb, ${d.remise?.pourcentage ?? null}, ${d.remise?.code ?? null}, ${d.valideJusqu}, ${d.note}, ${d.crePar})
    RETURNING *
  `);
  return depuisLigne((res.rows as Record<string, unknown>[])[0], aujourdhuiIso());
}

export async function majStatutDevis(id: string, statut: StatutDevis): Promise<Devis | null> {
  if (!UUID_RE.test(id)) return null;
  await assurerTableDevis();
  // Les dates de changement sont conservées : on ne les écrase qu'à la première fois, et on les
  // efface quand le devis revient en arrière (brouillon).
  await getDb().execute(sql`
    UPDATE devis SET
      statut = ${statut},
      updated_at = now(),
      envoye_at = CASE WHEN ${statut} = 'brouillon' THEN NULL WHEN ${statut} = 'envoye' THEN now() ELSE envoye_at END,
      accepte_at = CASE WHEN ${statut} = 'accepte' THEN now() ELSE NULL END,
      refuse_at = CASE WHEN ${statut} = 'refuse' THEN now() ELSE NULL END
    WHERE id = ${id}
  `);
  return devisParId(id);
}

export async function supprimerDevisDb(id: string): Promise<void> {
  if (!UUID_RE.test(id)) return;
  await assurerTableDevis();
  await getDb().execute(sql`DELETE FROM devis WHERE id = ${id}`);
}
