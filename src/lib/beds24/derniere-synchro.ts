import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { nowInMorocco } from "@/lib/now";

// Résultat de la dernière synchro Beds24 (bouton, webhook ou cron), affiché dans le menu Options du
// tableau de bord. Une seule ligne, remplacée à chaque synchro. Table créée à la volée. Jamais
// bloquant : un échec ici ne doit ni faire échouer la synchro, ni empêcher l'accueil de s'afficher.
export type DerniereSynchroBeds24 = { termineeLe: Date; succes: boolean; erreur: string | null };

let tablePrete: Promise<void> | null = null;
function assurerTable(): Promise<void> {
  if (!tablePrete) {
    tablePrete = getDb()
      .execute(sql`CREATE TABLE IF NOT EXISTS beds24_derniere_synchro (id integer PRIMARY KEY, terminee_le timestamptz NOT NULL, succes boolean NOT NULL, erreur text)`)
      .then(() => undefined)
      .catch((e) => {
        tablePrete = null;
        throw e;
      });
  }
  return tablePrete;
}

export async function enregistrerSynchroBeds24(succes: boolean, erreur: string | null): Promise<void> {
  try {
    await assurerTable();
    await getDb().execute(sql`
      INSERT INTO beds24_derniere_synchro (id, terminee_le, succes, erreur)
      VALUES (1, ${nowInMorocco().toISOString()}::timestamptz, ${succes}, ${erreur?.slice(0, 300) ?? null})
      ON CONFLICT (id) DO UPDATE SET terminee_le = EXCLUDED.terminee_le, succes = EXCLUDED.succes, erreur = EXCLUDED.erreur
    `);
  } catch (e) {
    console.error("[beds24] résultat de la synchro non enregistré :", e);
  }
}

export async function derniereSynchroBeds24(): Promise<DerniereSynchroBeds24 | null> {
  try {
    await assurerTable();
    const res = await getDb().execute(sql`SELECT terminee_le, succes, erreur FROM beds24_derniere_synchro WHERE id = 1`);
    const l = ((res as unknown as { rows?: { terminee_le: string | Date; succes: boolean; erreur: string | null }[] }).rows ?? [])[0];
    return l ? { termineeLe: new Date(l.terminee_le), succes: l.succes, erreur: l.erreur } : null;
  } catch (e) {
    console.error("[beds24] dernière synchro illisible :", e);
    return null;
  }
}
