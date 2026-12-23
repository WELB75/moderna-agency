import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import type { EtapeAnnonce, Plateforme } from "@/lib/connexion-client-regles";

let prete: Promise<void> | null = null;

export function assurerTablesConnexion(): Promise<void> {
  if (!prete) {
    prete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS connexion_clients (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          token text NOT NULL UNIQUE,
          nom text NOT NULL,
          societe text,
          email text NOT NULL,
          telephone text NOT NULL,
          appel_demande_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS connexion_annonces (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          client_id uuid NOT NULL REFERENCES connexion_clients(id) ON DELETE CASCADE,
          plateforme text NOT NULL,
          url text,
          reference text,
          titre text,
          etape text NOT NULL DEFAULT 'a_ajouter',
          note_equipe text,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
    })().catch((e) => {
      prete = null;
      throw e;
    });
  }
  return prete;
}

type Ligne = Record<string, unknown>;

export type AnnonceClient = { id: string; plateforme: Plateforme; url: string | null; titre: string | null; etape: EtapeAnnonce; noteEquipe: string | null };
export type ClientConnexion = { id: string; token: string; nom: string; societe: string | null; email: string; telephone: string; appelDemandeAt: Date | null; createdAt: Date; annonces: AnnonceClient[] };

function client(l: Ligne, annonces: AnnonceClient[]): ClientConnexion {
  return {
    id: String(l.id), token: String(l.token), nom: String(l.nom), societe: (l.societe as string | null) ?? null,
    email: String(l.email), telephone: String(l.telephone),
    appelDemandeAt: l.appel_demande_at ? new Date(l.appel_demande_at as string) : null,
    createdAt: new Date(l.created_at as string), annonces,
  };
}

function annonce(l: Ligne): AnnonceClient {
  return { id: String(l.id), plateforme: l.plateforme as Plateforme, url: (l.url as string | null) ?? null, titre: (l.titre as string | null) ?? null, etape: l.etape as EtapeAnnonce, noteEquipe: (l.note_equipe as string | null) ?? null };
}

export async function creerClient(c: { token: string; nom: string; societe: string; email: string; telephone: string }): Promise<string> {
  await assurerTablesConnexion();
  const r = await getDb().execute(sql`INSERT INTO connexion_clients (token, nom, societe, email, telephone) VALUES (${c.token}, ${c.nom}, ${c.societe || null}, ${c.email}, ${c.telephone}) RETURNING id`);
  return String((r.rows as Ligne[])[0].id);
}

export async function ajouterAnnonce(clientId: string, a: { plateforme: Plateforme; url: string | null; reference: string | null; titre: string | null }): Promise<void> {
  await assurerTablesConnexion();
  const etape = a.plateforme === "manuel" ? "a_ajouter" : "attente_client";
  await getDb().execute(sql`INSERT INTO connexion_annonces (client_id, plateforme, url, reference, titre, etape) VALUES (${clientId}, ${a.plateforme}, ${a.url}, ${a.reference}, ${a.titre}, ${etape})`);
}

export async function compterAnnonces(clientId: string): Promise<number> {
  await assurerTablesConnexion();
  const r = await getDb().execute(sql`SELECT count(*)::int AS n FROM connexion_annonces WHERE client_id = ${clientId}`);
  return Number((r.rows as Ligne[])[0]?.n ?? 0);
}

export async function clientsCreesRecemment(): Promise<number> {
  await assurerTablesConnexion();
  const r = await getDb().execute(sql`SELECT count(*)::int AS n FROM connexion_clients WHERE created_at > now() - interval '1 hour'`);
  return Number((r.rows as Ligne[])[0]?.n ?? 0);
}

async function avecAnnonces(lignes: Ligne[]): Promise<ClientConnexion[]> {
  if (lignes.length === 0) return [];
  const ids = lignes.map((l) => String(l.id));
  const r = await getDb().execute(sql`SELECT * FROM connexion_annonces WHERE client_id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}) ORDER BY created_at`);
  const par = new Map<string, AnnonceClient[]>();
  for (const l of r.rows as Ligne[]) par.set(String(l.client_id), [...(par.get(String(l.client_id)) ?? []), annonce(l)]);
  return lignes.map((l) => client(l, par.get(String(l.id)) ?? []));
}

export async function clientParToken(token: string): Promise<ClientConnexion | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  await assurerTablesConnexion();
  const r = await getDb().execute(sql`SELECT * FROM connexion_clients WHERE token = ${token} LIMIT 1`);
  return (await avecAnnonces(r.rows as Ligne[]))[0] ?? null;
}

export async function listerClients(): Promise<ClientConnexion[]> {
  await assurerTablesConnexion();
  const r = await getDb().execute(sql`SELECT * FROM connexion_clients ORDER BY created_at DESC LIMIT 200`);
  return avecAnnonces(r.rows as Ligne[]);
}

export async function demanderAppelDb(clientId: string): Promise<void> {
  await assurerTablesConnexion();
  await getDb().execute(sql`UPDATE connexion_clients SET appel_demande_at = COALESCE(appel_demande_at, now()) WHERE id = ${clientId}`);
}

export async function changerEtapeDb(annonceId: string, etape: EtapeAnnonce, note: string | null): Promise<void> {
  await assurerTablesConnexion();
  await getDb().execute(sql`UPDATE connexion_annonces SET etape = ${etape}, note_equipe = ${note}, updated_at = now() WHERE id = ${annonceId}`);
}
