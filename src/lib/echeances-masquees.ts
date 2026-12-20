import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Arrivées retirées à la main de la liste « À régler avant l'arrivée » de l'accueil (Kamel,
// 2026-12-20 : « donne-nous la possibilité de supprimer ceux qu'on souhaite, par exemple villa
// Gaspard ne sert à rien là »). La réservation elle-même n'est pas touchée : seule la ligne de la
// liste disparaît, pour toute l'équipe, et on peut la remettre. Table créée à la volée, comme les
// autres : pas de migration.
let tablePrete: Promise<void> | null = null;
export function assurerTableEcheancesMasquees(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      await getDb().execute(sql`
        CREATE TABLE IF NOT EXISTS echeances_masquees (
          reservation_id uuid PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
          masque_par text,
          masque_le timestamptz NOT NULL DEFAULT now()
        )
      `);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

// Identifiants des réservations retirées de la liste. Une erreur de lecture ne doit jamais vider
// ni casser l'accueil : dans ce cas, rien n'est considéré comme retiré.
export async function echeancesMasquees(): Promise<Set<string>> {
  try {
    await assurerTableEcheancesMasquees();
    const res = await getDb().execute(sql`SELECT reservation_id FROM echeances_masquees`);
    const lignes = (Array.isArray(res) ? res : ((res as unknown as { rows?: unknown[] }).rows ?? [])) as { reservation_id: string }[];
    return new Set(lignes.map((l) => l.reservation_id));
  } catch (err) {
    console.error("Accueil : arrivées retirées de la liste illisibles", err);
    return new Set();
  }
}
