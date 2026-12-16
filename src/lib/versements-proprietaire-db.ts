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

// Tout ce qui a été versé aux propriétaires sur une période, toutes réservations confondues : les
// versements saisis avec « Régler le propriétaire » et les extras marqués « reversés » (Kamel,
// 2026-12-15 : voir d'un coup, depuis la Caisse, ce qui part chez les propriétaires, avec le détail).
export type VersementPeriode = {
  cle: string;
  type: "versement" | "extra";
  date: string; // AAAA-MM-JJ
  montant: number;
  devise: string;
  moyen: "virement" | "especes";
  par: string | null;
  detail: string | null; // note du versement, ou prestation de l'extra reversé
  encaissePar: string | null; // extra : qui avait encaissé l'argent
  reservationId: string;
  client: string;
  logement: string | null;
  proprietaire: string | null;
  sejour: string; // « 9 → 13 déc. »
};

export async function versementsPeriode(debut: Date, finExclusive: Date): Promise<VersementPeriode[]> {
  await assurerTableVersements();
  const db = getDb();
  const d = debut.toISOString().slice(0, 10);
  const f = finExclusive.toISOString().slice(0, 10);
  const [vers, extras] = await Promise.all([
    db.execute(sql`
      SELECT v.id, v.montant, v.devise, v.moyen, to_char(v.date_versement, 'YYYY-MM-DD') AS date, v.note, v.par,
             r.id AS reservation_id, r.guest_name, r.check_in, r.check_out, vl.nom AS logement, vl.proprietaire_nom AS proprietaire
      FROM versements_proprietaire v
      JOIN reservations r ON r.id = v.reservation_id
      LEFT JOIN villas vl ON vl.id = r.villa_id
      WHERE v.date_versement >= ${d}::date AND v.date_versement < ${f}::date
    `),
    db.execute(sql`
      SELECT e.id, e.cle_ligne, e.montant, e.devise, e.reverse_mode, to_char(e.reverse_le AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD') AS date, e.reverse_par, e.par,
             r.id AS reservation_id, r.guest_name, r.check_in, r.check_out, vl.nom AS logement, vl.proprietaire_nom AS proprietaire
      FROM reservation_encaissements e
      JOIN reservations r ON r.id = e.reservation_id
      LEFT JOIN villas vl ON vl.id = r.villa_id
      WHERE e.objet = 'extra' AND e.reverse_mode IS NOT NULL AND e.reverse_le >= ${d}::date AND e.reverse_le < ${f}::date
    `).catch(() => ({ rows: [] as Record<string, unknown>[] })),
  ]);
  const moyen = (m: unknown): "virement" | "especes" => (m === "virement" ? "virement" : "especes");
  const sejour = (r: Record<string, unknown>) => {
    const f2 = (x: unknown) => new Date(x as string).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Africa/Casablanca" });
    return `${f2(r.check_in)} → ${f2(r.check_out)}`;
  };
  const base = (r: Record<string, unknown>) => ({
    reservationId: String(r.reservation_id),
    client: String(r.guest_name ?? ""),
    logement: (r.logement as string | null) ?? null,
    proprietaire: (r.proprietaire as string | null) ?? null,
    sejour: sejour(r),
  });
  const liste: VersementPeriode[] = [
    ...(vers.rows as Record<string, unknown>[]).map((r) => ({
      ...base(r),
      cle: `v-${r.id}`,
      type: "versement" as const,
      date: String(r.date),
      montant: Number(r.montant),
      devise: String(r.devise),
      moyen: moyen(r.moyen),
      par: (r.par as string | null) ?? null,
      detail: (r.note as string | null) ?? null,
      encaissePar: null,
    })),
    ...(extras.rows as Record<string, unknown>[]).map((r) => ({
      ...base(r),
      cle: `e-${r.id}`,
      type: "extra" as const,
      date: String(r.date),
      montant: Number(r.montant),
      devise: String(r.devise),
      moyen: moyen(r.reverse_mode),
      par: (r.reverse_par as string | null) ?? null,
      detail: String(r.cle_ligne ?? "Extra").split("|").pop() ?? "Extra",
      encaissePar: (r.par as string | null) ?? null,
    })),
  ];
  return liste.sort((a, b) => b.date.localeCompare(a.date));
}
