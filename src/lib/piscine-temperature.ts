import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Température actuelle de la piscine chauffée, affichée au voyageur dans son espace (villas 16, 13
// et 3 ; Kamel, 2026-12-18 : « la 16 est à 26,2, la 13 à 27,4, la 3 à 24,8 »). Saisie à la main sur
// la fiche du logement, avec sa date de relevé. Table créée à la volée.
export const TEMPERATURE_CIBLE = 30;

// Relevés transmis à distance, quand personne ne peut les saisir sur la fiche (Fouad, 2026-12-22, au
// téléphone : « la Villa Tania […] elle est à 29 degrés 4 », « la Villa Wimiliim […] 28 degrés 9 »).
// Posés à la première lecture, seulement s'ils sont plus récents que le relevé enregistré : une
// saisie faite ensuite sur la fiche l'emporte toujours. Idempotent.
const RELEVES_TRANSMIS: { villaId: string; valeur: number; le: string }[] = [
  { villaId: "e7df576b-111b-4fcd-874b-c6885a6b95cb", valeur: 29.4, le: "2026-12-22T00:10:00Z" }, // Villa Tania (n°3)
  { villaId: "ea6cd59d-287b-41f8-8d4f-aa147b93d083", valeur: 28.9, le: "2026-12-22T00:11:00Z" }, // Villa Wimiliim (n°16)
];

let tablePrete: Promise<void> | null = null;
function assurerTable(): Promise<void> {
  if (!tablePrete) {
    tablePrete = getDb()
      .execute(sql`CREATE TABLE IF NOT EXISTS piscine_temperature (villa_id uuid PRIMARY KEY, temperature numeric(4,1) NOT NULL, releve_at timestamptz NOT NULL DEFAULT now())`)
      .then(async () => {
        for (const r of RELEVES_TRANSMIS) {
          await getDb().execute(sql`
            INSERT INTO piscine_temperature (villa_id, temperature, releve_at) VALUES (${r.villaId}, ${r.valeur}, ${r.le}::timestamptz)
            ON CONFLICT (villa_id) DO UPDATE SET temperature = EXCLUDED.temperature, releve_at = EXCLUDED.releve_at
            WHERE piscine_temperature.releve_at < EXCLUDED.releve_at
          `);
        }
      })
      .catch((e) => {
        tablePrete = null;
        throw e;
      });
  }
  return tablePrete;
}

export type TemperaturePiscine = { valeur: number; releveeLe: string };

export async function temperaturePiscine(villaId: string | null): Promise<TemperaturePiscine | null> {
  if (!villaId) return null;
  try {
    await assurerTable();
    const res = await getDb().execute(sql`SELECT temperature, releve_at FROM piscine_temperature WHERE villa_id = ${villaId}`);
    const l = ((res as unknown as { rows?: { temperature: string; releve_at: string | Date }[] }).rows ?? [])[0];
    return l ? { valeur: Number(l.temperature), releveeLe: new Date(l.releve_at).toISOString() } : null;
  } catch (e) {
    console.error("[piscine-temperature] lecture impossible :", e);
    return null;
  }
}

// Plusieurs villas d'un coup (tableau de bord), indexées par villa.
export async function temperaturesPiscine(villaIds: string[]): Promise<Map<string, TemperaturePiscine>> {
  const out = new Map<string, TemperaturePiscine>();
  const ids = [...new Set(villaIds.filter(Boolean))];
  if (ids.length === 0) return out;
  try {
    await assurerTable();
    const res = await getDb().execute(sql`SELECT villa_id, temperature, releve_at FROM piscine_temperature WHERE villa_id::text IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
    for (const l of (res as unknown as { rows?: { villa_id: string; temperature: string; releve_at: string | Date }[] }).rows ?? []) {
      out.set(l.villa_id, { valeur: Number(l.temperature), releveeLe: new Date(l.releve_at).toISOString() });
    }
  } catch (e) {
    console.error("[piscine-temperature] lecture groupée impossible :", e);
  }
  return out;
}

export async function enregistrerTemperaturePiscine(villaId: string, valeur: number | null): Promise<void> {
  await assurerTable();
  if (valeur == null) await getDb().execute(sql`DELETE FROM piscine_temperature WHERE villa_id = ${villaId}`);
  else await getDb().execute(sql`INSERT INTO piscine_temperature (villa_id, temperature, releve_at) VALUES (${villaId}, ${valeur}, now()) ON CONFLICT (villa_id) DO UPDATE SET temperature = EXCLUDED.temperature, releve_at = now()`);
}
