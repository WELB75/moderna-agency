// Accès base des paiements (loyer en plusieurs fois, extras un par un). Voir lib/encaissements.ts.
// Table créée à la première utilisation, comme reservation_lignes (pas de migration à lancer).
import type { PaiementExtra } from "@/lib/compta-reservation-format";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { codeDevise } from "@/lib/devises";
import type { MoyenEncaissement } from "@/lib/encaissements";

let tablePrete: Promise<void> | null = null;

export function assurerTableEncaissements(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS reservation_encaissements (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
          montant numeric(10,2) NOT NULL,
          devise text NOT NULL DEFAULT 'EUR',
          moyen text NOT NULL DEFAULT 'especes',
          montant_devise_resa numeric(10,2) NOT NULL,
          par text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS reservation_encaissements_resa_idx ON reservation_encaissements (reservation_id, created_at)`);
      // Paiement d'un extra précis : objet « extra », clé de la ligne, et devise dans laquelle le
      // montant compté (montant_devise_resa) est exprimé. Ajouts non destructifs.
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS objet text NOT NULL DEFAULT 'loyer'`);
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS cle_ligne text`);
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS devise_comptee text`);
      // Reversement au propriétaire d'un paiement encaissé par l'équipe : virement ou espèces.
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS reverse_mode text`);
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS reverse_le timestamptz`);
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS reverse_par text`);
      // Pièces jointes d'un paiement (reçu, photo, preuve de virement) : liste d'adresses (Kamel, 2026-12-11).
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS pieces_jointes jsonb NOT NULL DEFAULT '[]'::jsonb`);
      // Paiement Stripe d'une demande du voyageur : noté une seule fois (lib/extras-demandes.ts).
      await db.execute(sql`ALTER TABLE reservation_encaissements ADD COLUMN IF NOT EXISTS demande_id uuid`);
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS reservation_encaissements_demande_idx ON reservation_encaissements (demande_id) WHERE demande_id IS NOT NULL`);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

type Brute = { id: string; reservation_id: string; montant: string; devise: string; moyen: string; montant_devise_resa: string; devise_comptee: string | null; cle_ligne: string | null; par: string | null; created_at: string | Date; reverse_mode: string | null; reverse_le: string | Date | null; reverse_par: string | null; pieces_jointes: string[] | null };

function versPaiement(r: Brute): PaiementExtra {
  return {
    id: r.id,
    cle: r.cle_ligne ?? "",
    montant: Number(r.montant),
    devise: codeDevise(r.devise),
    moyen: r.moyen as MoyenEncaissement,
    compte: Number(r.montant_devise_resa),
    deviseCompte: codeDevise(r.devise_comptee || r.devise),
    par: r.par,
    le: new Date(r.created_at).toISOString(),
    reverseMode: r.reverse_mode === "virement" || r.reverse_mode === "especes" ? r.reverse_mode : null,
    reverseLe: r.reverse_le ? new Date(r.reverse_le).toISOString() : null,
    reversePar: r.reverse_par,
    piecesJointes: Array.isArray(r.pieces_jointes) ? r.pieces_jointes : [],
  };
}

export async function paiementsExtrasDeLaReservation(reservationId: string): Promise<PaiementExtra[]> {
  await assurerTableEncaissements();
  const res = await getDb().execute(sql`
    SELECT id, reservation_id, montant, devise, moyen, montant_devise_resa, devise_comptee, cle_ligne, par, created_at, reverse_mode, reverse_le, reverse_par, pieces_jointes
    FROM reservation_encaissements WHERE reservation_id = ${reservationId} AND objet = 'extra' ORDER BY created_at
  `);
  return (res.rows as Brute[]).map(versPaiement);
}

export async function paiementsExtrasDesReservations(ids: string[]): Promise<Map<string, PaiementExtra[]>> {
  const par = new Map<string, PaiementExtra[]>();
  if (ids.length === 0) return par;
  await assurerTableEncaissements();
  const res = await getDb().execute(sql`
    SELECT id, reservation_id, montant, devise, moyen, montant_devise_resa, devise_comptee, cle_ligne, par, created_at, reverse_mode, reverse_le, reverse_par, pieces_jointes
    FROM reservation_encaissements
    WHERE objet = 'extra' AND reservation_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ORDER BY created_at
  `);
  for (const r of res.rows as Brute[]) {
    const liste = par.get(r.reservation_id) ?? [];
    liste.push(versPaiement(r));
    par.set(r.reservation_id, liste);
  }
  return par;
}
