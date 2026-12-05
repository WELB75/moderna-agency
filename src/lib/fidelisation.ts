import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Fidélisation (Kamel, 2026-12-05 : « un code promo pour leur prochain séjour avec nous, on leur
// offre 10 % ») : après son départ, chaque voyageur reçoit un code personnel valable un an sur sa
// prochaine réservation en direct. Généré depuis la page Clients, envoyé par WhatsApp, appliqué
// dans le devis rapide, puis marqué utilisé à la réservation. Table créée à la volée, comme les
// cautions (lib/caution/store.ts) : pas de migration à lancer sur Neon.

import { normaliserCode, POURCENTAGE_FIDELITE, VALIDITE_MOIS } from "@/lib/fidelisation-regles";

export { etatCode, normaliserCode, POURCENTAGE_FIDELITE, VALIDITE_MOIS } from "@/lib/fidelisation-regles";

export type CodePromo = {
  id: string;
  code: string;
  pourcentage: number;
  guestName: string;
  guestPhone: string | null;
  reservationOrigineId: string | null;
  villaNom: string | null;
  expireAt: Date;
  envoyeAt: Date | null;
  utiliseAt: Date | null;
  utiliseNote: string | null;
  createdAt: Date;
};

let tablePrete: Promise<void> | null = null;

export function assurerTableCodesPromo(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS codes_promo (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          code text NOT NULL,
          pourcentage integer NOT NULL DEFAULT 10,
          guest_name text NOT NULL,
          guest_phone text,
          reservation_origine_id uuid,
          villa_nom text,
          expire_at timestamptz NOT NULL,
          envoye_at timestamptz,
          utilise_at timestamptz,
          utilise_note text,
          cree_par text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS codes_promo_code_idx ON codes_promo (code)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS codes_promo_reservation_idx ON codes_promo (reservation_origine_id)`);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

// Lisible au téléphone et sans ambiguïté (pas de 0/O ni 1/I/L) : SH10-7K3M.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function genererCode(pourcentage: number = POURCENTAGE_FIDELITE): string {
  let suffixe = "";
  for (let i = 0; i < 4; i++) suffixe += ALPHABET[randomInt(ALPHABET.length)];
  return `SH${pourcentage}-${suffixe}`;
}

function depuisLigne(l: Record<string, unknown>): CodePromo {
  return {
    id: String(l.id),
    code: String(l.code),
    pourcentage: Number(l.pourcentage),
    guestName: String(l.guest_name),
    guestPhone: (l.guest_phone as string | null) ?? null,
    reservationOrigineId: (l.reservation_origine_id as string | null) ?? null,
    villaNom: (l.villa_nom as string | null) ?? null,
    expireAt: new Date(l.expire_at as string),
    envoyeAt: l.envoye_at ? new Date(l.envoye_at as string) : null,
    utiliseAt: l.utilise_at ? new Date(l.utilise_at as string) : null,
    utiliseNote: (l.utilise_note as string | null) ?? null,
    createdAt: new Date(l.created_at as string),
  };
}

export async function listerCodesPromo(): Promise<CodePromo[]> {
  await assurerTableCodesPromo();
  const res = await getDb().execute(sql`SELECT * FROM codes_promo ORDER BY created_at DESC LIMIT 500`);
  return (res.rows as Record<string, unknown>[]).map(depuisLigne);
}

export async function codePromoParCode(code: string): Promise<CodePromo | null> {
  await assurerTableCodesPromo();
  const res = await getDb().execute(sql`SELECT * FROM codes_promo WHERE code = ${normaliserCode(code)} LIMIT 1`);
  const l = (res.rows as Record<string, unknown>[])[0];
  return l ? depuisLigne(l) : null;
}

export async function codePromoDeLaReservation(reservationId: string): Promise<CodePromo | null> {
  await assurerTableCodesPromo();
  const res = await getDb().execute(sql`SELECT * FROM codes_promo WHERE reservation_origine_id = ${reservationId} ORDER BY created_at DESC LIMIT 1`);
  const l = (res.rows as Record<string, unknown>[])[0];
  return l ? depuisLigne(l) : null;
}

export async function insererCodePromo(input: {
  guestName: string;
  guestPhone: string | null;
  reservationOrigineId: string | null;
  villaNom: string | null;
  pourcentage?: number;
  creePar: string | null;
}): Promise<CodePromo> {
  await assurerTableCodesPromo();
  const db = getDb();
  const pourcentage = input.pourcentage ?? POURCENTAGE_FIDELITE;
  const expireAt = new Date();
  expireAt.setUTCMonth(expireAt.getUTCMonth() + VALIDITE_MOIS);
  // Collision de code improbable (31^4) mais possible : on retente avec un autre suffixe.
  for (let essai = 0; essai < 5; essai++) {
    const code = genererCode(pourcentage);
    const res = await db.execute(sql`
      INSERT INTO codes_promo (code, pourcentage, guest_name, guest_phone, reservation_origine_id, villa_nom, expire_at, cree_par)
      VALUES (${code}, ${pourcentage}, ${input.guestName}, ${input.guestPhone}, ${input.reservationOrigineId}, ${input.villaNom}, ${expireAt.toISOString()}, ${input.creePar})
      ON CONFLICT (code) DO NOTHING
      RETURNING *
    `);
    const l = (res.rows as Record<string, unknown>[])[0];
    if (l) return depuisLigne(l);
  }
  throw new Error("Impossible de générer un code unique, réessayez.");
}

export async function marquerCodeEnvoye(id: string): Promise<void> {
  await assurerTableCodesPromo();
  await getDb().execute(sql`UPDATE codes_promo SET envoye_at = COALESCE(envoye_at, now()) WHERE id = ${id}`);
}

export async function marquerCodeUtilise(id: string, note: string | null, utilise: boolean): Promise<void> {
  await assurerTableCodesPromo();
  if (utilise) await getDb().execute(sql`UPDATE codes_promo SET utilise_at = now(), utilise_note = ${note} WHERE id = ${id}`);
  else await getDb().execute(sql`UPDATE codes_promo SET utilise_at = NULL, utilise_note = NULL WHERE id = ${id}`);
}

export async function supprimerCodePromo(id: string): Promise<void> {
  await assurerTableCodesPromo();
  await getDb().execute(sql`DELETE FROM codes_promo WHERE id = ${id}`);
}

