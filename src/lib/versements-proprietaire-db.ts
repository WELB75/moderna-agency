import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Versements faits au propriétaire du logement pour une réservation (virement ou espèces), saisis
// depuis la fiche réservation avec le bouton « Régler le propriétaire » (Kamel, 2026-12-15 : la
// comptable doit voir d'un coup d'œil ce que le propriétaire a reçu). Table créée à la volée,
// comme les autres tables de la compta : pas de migration à lancer.
let tablePrete: Promise<void> | null = null;
export function assurerTableVersements(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS versements_proprietaire (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
          montant numeric(12,2) NOT NULL,
          devise text NOT NULL DEFAULT 'EUR',
          moyen text NOT NULL,
          date_versement date NOT NULL DEFAULT current_date,
          note text,
          par text,
          cree_le timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS versements_proprietaire_resa_idx ON versements_proprietaire (reservation_id)`);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

export type VersementProprietaire = {
  id: string;
  montant: number;
  devise: string;
  moyen: "virement" | "especes";
  date: string; // AAAA-MM-JJ
  note: string | null;
  par: string | null;
};

// Extra encaissé par l'équipe puis reversé au propriétaire (marquage « reversé » de la ligne).
export type ExtraReverse = { id: string; libelle: string; montant: number; devise: string; moyen: "virement" | "especes"; date: string | null; par: string | null };

export type SituationProprietaire = {
  proprietaireNom: string | null;
  versements: VersementProprietaire[];
  extrasReverses: ExtraReverse[];
};

export async function situationProprietaire(reservationId: string): Promise<SituationProprietaire> {
  await assurerTableVersements();
  const db = getDb();
  const [proprio, vers, extras] = await Promise.all([
    db.execute(sql`SELECT v.proprietaire_nom AS nom FROM reservations r LEFT JOIN villas v ON v.id = r.villa_id WHERE r.id = ${reservationId}::uuid`),
    db.execute(sql`
      SELECT id, montant, devise, moyen, to_char(date_versement, 'YYYY-MM-DD') AS date, note, par
      FROM versements_proprietaire WHERE reservation_id = ${reservationId}::uuid ORDER BY date_versement DESC, cree_le DESC
    `),
    db.execute(sql`
      SELECT id, cle_ligne, montant, devise, reverse_mode, reverse_le, reverse_par
      FROM reservation_encaissements
      WHERE reservation_id = ${reservationId}::uuid AND objet = 'extra' AND reverse_mode IS NOT NULL
      ORDER BY reverse_le DESC NULLS LAST
    `).catch(() => ({ rows: [] as Record<string, unknown>[] })),
  ]);
  const moyen = (m: unknown): "virement" | "especes" => (m === "virement" ? "virement" : "especes");
  return {
    proprietaireNom: ((proprio.rows[0] as { nom: string | null } | undefined)?.nom ?? null) || null,
    versements: (vers.rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      montant: Number(r.montant),
      devise: String(r.devise),
      moyen: moyen(r.moyen),
      date: String(r.date),
      note: (r.note as string | null) ?? null,
      par: (r.par as string | null) ?? null,
    })),
    extrasReverses: (extras.rows as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      libelle: String(r.cle_ligne ?? "Extra").split("|").pop() ?? "Extra",
      montant: Number(r.montant),
      devise: String(r.devise),
      moyen: moyen(r.reverse_mode),
      date: r.reverse_le ? new Date(r.reverse_le as string).toISOString() : null,
      par: (r.reverse_par as string | null) ?? null,
    })),
  };
}
