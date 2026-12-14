// Registre des extras vendus : qui les a vendus et combien ils coûtent à l'agence (Kamel,
// 2026-12-14). Les lignes facturées (reservation_lignes) sont supprimées puis recréées à chaque
// modification ; ce registre, lui, garde le vendeur d'origine et le coût corrigé à la main.
// Table créée à la première utilisation (pas de migration à lancer).
import { sql } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { lignesDeLaReservation } from "@/lib/compta-reservation";
import { estExtra, codeDeviseLigne } from "@/lib/compta-reservation-format";
import { estCanalPlateforme } from "@/lib/revenus-plateforme";
import { convertirMontant } from "@/lib/devises";
import { CAISSES_PERSO } from "@/lib/caisses-perso";
import { coutParDefautMad } from "@/lib/extras-ventes";

let tablePrete: Promise<void> | null = null;

export function assurerTableVentes(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS extras_ventes (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
          cle_ligne text NOT NULL,
          categorie text NOT NULL,
          libelle text NOT NULL,
          quantite numeric(10,2) NOT NULL DEFAULT 1,
          prix_total numeric(10,2) NOT NULL DEFAULT 0,
          devise text NOT NULL DEFAULT 'MAD',
          prix_mad numeric(12,2) NOT NULL DEFAULT 0,
          cout_mad numeric(12,2),
          cout_manuel boolean NOT NULL DEFAULT false,
          vendeur_nom text,
          vendeur_caisse text,
          cree_le timestamptz NOT NULL DEFAULT now(),
          maj_le timestamptz NOT NULL DEFAULT now(),
          UNIQUE (reservation_id, cle_ligne)
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS extras_ventes_cree_idx ON extras_ventes (cree_le)`);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

function cleLigne(l: { categorie: string; libelle: string }): string {
  return l.categorie === "autre" ? `autre|${l.libelle.trim().toLowerCase()}` : l.categorie;
}

// À appeler après chaque réécriture des lignes d'une réservation. Ne doit jamais faire échouer
// l'enregistrement : les erreurs sont seulement journalisées.
export async function synchroniserVentesExtras(reservationId: string, options: { sansVendeur?: boolean } = {}): Promise<void> {
  try {
    await assurerTableVentes();
    const db = getDb();
    const lignes = await lignesDeLaReservation(reservationId);
    const ctx = (
      await db.execute(sql`
        SELECT r.canal, r.devise_paiement, r.check_in, d.nom AS domaine_nom, v.nb_chambres
        FROM reservations r LEFT JOIN villas v ON v.id = r.villa_id LEFT JOIN domaines d ON d.id = v.domaine_id
        WHERE r.id = ${reservationId}::uuid
      `)
    ).rows[0] as { canal: string | null; devise_paiement: string | null; check_in: string | Date | null; domaine_nom: string | null; nb_chambres: number | null } | undefined;
    if (!ctx) return;
    const plateforme = estCanalPlateforme(ctx.canal);
    const extras = lignes.filter((l) => estExtra(l, plateforme));

    // Rattrapage d'une réservation ancienne : le vendeur est inconnu, on ne l'attribue pas à celui qui regarde.
    const user = options.sansVendeur ? null : await currentUser().catch(() => null);
    const emails = (user?.emailAddresses ?? []).map((e) => e.emailAddress.trim().toLowerCase());
    const vendeurCaisse = CAISSES_PERSO.find((c) => c.email && emails.includes(c.email))?.code ?? null;
    const vendeurNom = user?.fullName ?? user?.username ?? null;

    // Réservation ancienne rattrapée : la vente est datée du séjour, pas du jour du rattrapage.
    const creeLe = options.sansVendeur && ctx.check_in ? new Date(ctx.check_in).toISOString() : new Date().toISOString();
    const cles: string[] = [];
    for (const l of extras) {
      const cle = cleLigne(l);
      cles.push(cle);
      const devise = codeDeviseLigne(l.devise ?? ctx.devise_paiement);
      const prixTotal = Math.round(l.quantite * l.prixUnitaire * 100) / 100;
      const prixMad = Math.round((await convertirMontant(prixTotal, devise, "MAD")) * 100) / 100;
      const cout = coutParDefautMad(l, { domaineNom: ctx.domaine_nom, nbChambres: ctx.nb_chambres });
      await db.execute(sql`
        INSERT INTO extras_ventes (reservation_id, cle_ligne, categorie, libelle, quantite, prix_total, devise, prix_mad, cout_mad, vendeur_nom, vendeur_caisse, cree_le)
        VALUES (${reservationId}::uuid, ${cle}, ${l.categorie}, ${l.libelle}, ${l.quantite}, ${prixTotal}, ${devise}, ${prixMad}, ${cout}, ${vendeurNom}, ${vendeurCaisse}, ${creeLe}::timestamptz)
        ON CONFLICT (reservation_id, cle_ligne) DO UPDATE SET
          categorie = EXCLUDED.categorie, libelle = EXCLUDED.libelle, quantite = EXCLUDED.quantite,
          prix_total = EXCLUDED.prix_total, devise = EXCLUDED.devise, prix_mad = EXCLUDED.prix_mad,
          cout_mad = CASE WHEN extras_ventes.cout_manuel THEN extras_ventes.cout_mad ELSE EXCLUDED.cout_mad END,
          maj_le = now()
      `);
    }
    if (cles.length === 0) await db.execute(sql`DELETE FROM extras_ventes WHERE reservation_id = ${reservationId}::uuid`);
    else await db.execute(sql`DELETE FROM extras_ventes WHERE reservation_id = ${reservationId}::uuid AND cle_ligne NOT IN (${sql.join(cles.map((c) => sql`${c}`), sql`, `)})`);
  } catch (err) {
    console.error("[extras-ventes] synchronisation impossible:", err instanceof Error ? err.message : err);
  }
}

export type MargeLigne = { prixMad: number; coutMad: number | null; manuel: boolean };

// Prix, coût et marge par ligne (clé = cleLigneExtra), pour l'affichage administrateur.
export async function margesDeLaReservation(reservationId: string): Promise<Record<string, MargeLigne>> {
  await assurerTableVentes();
  const existe = await getDb().execute(sql`SELECT 1 FROM extras_ventes WHERE reservation_id = ${reservationId}::uuid LIMIT 1`);
  if (existe.rows.length === 0) await synchroniserVentesExtras(reservationId, { sansVendeur: true });
  const res = await getDb().execute(sql`SELECT cle_ligne, prix_mad, cout_mad, cout_manuel FROM extras_ventes WHERE reservation_id = ${reservationId}::uuid`);
  const out: Record<string, MargeLigne> = {};
  for (const r of res.rows as { cle_ligne: string; prix_mad: string; cout_mad: string | null; cout_manuel: boolean }[]) {
    out[r.cle_ligne] = { prixMad: Number(r.prix_mad), coutMad: r.cout_mad == null ? null : Number(r.cout_mad), manuel: r.cout_manuel };
  }
  return out;
}


// ---- Défi extras : ventes par personne, en temps réel ----

// Réservations anciennes dont les extras ne sont pas encore dans le registre : on les y met (par
// paquets), puis on retrouve le vendeur et la date d'après le journal (« Option ajoutée : … »).
export async function rattraperVentesAnciennes(): Promise<void> {
  try {
    await assurerTableVentes();
    const db = getDb();
    const manquantes = await db.execute(sql`
      SELECT DISTINCT l.reservation_id FROM reservation_lignes l JOIN reservations r ON r.id = l.reservation_id
      WHERE l.categorie <> 'sejour' AND NOT (l.categorie = 'menage' AND r.canal ~* '(airbnb|booking)')
        AND NOT EXISTS (SELECT 1 FROM extras_ventes v WHERE v.reservation_id = l.reservation_id)
      LIMIT 60
    `);
    for (const r of manquantes.rows as { reservation_id: string }[]) await synchroniserVentesExtras(r.reservation_id, { sansVendeur: true });
    await db.execute(sql`
      UPDATE extras_ventes v SET
        vendeur_nom = j.auteur_nom,
        vendeur_caisse = CASE WHEN lower(split_part(j.auteur_nom, ' ', 1)) IN ('mohamed','imane','kamel','brahim') THEN lower(split_part(j.auteur_nom, ' ', 1)) END,
        cree_le = j.created_at
      FROM (
        SELECT DISTINCT ON (reservation_id, libelle) reservation_id, replace(libelle, 'Option ajoutée : ', '') AS lib, auteur_nom, created_at
        FROM reservation_journal WHERE action = 'option_facturee' AND libelle LIKE 'Option ajoutée : %'
        ORDER BY reservation_id, libelle, created_at DESC
      ) j
      WHERE v.vendeur_nom IS NULL AND v.reservation_id = j.reservation_id
        AND j.lib = CASE v.categorie WHEN 'menage' THEN 'Ménage de fin de séjour' WHEN 'cuisine' THEN 'Service cuisinière'
                     WHEN 'piscine' THEN 'Piscine chauffée' WHEN 'menage_journalier' THEN 'Ménage pendant le séjour' ELSE v.libelle END
    `);
  } catch (err) {
    console.error("[extras-ventes] rattrapage impossible:", err instanceof Error ? err.message : err);
  }
}

export type PersonneDefi = "mohamed" | "imane" | "autres";
export type DefiExtras = {
  mois: string; // YYYY-MM
  joursDuMois: number;
  jourCourant: number; // 0 si le mois n'est pas le mois en cours (tout est affiché)
  // Cumul du chiffre d'affaires jour par jour (index 0 = jour 1), null après aujourd'hui.
  courbes: Record<PersonneDefi, (number | null)[]>;
  stats: Record<PersonneDefi, { ca: number; nb: number; marge: number | null; caMoisPrecedent: number; nbMoisPrecedent: number }>;
  // Par type de prestation : nombre de ventes et chiffre d'affaires de chacun.
  parType: { type: string; mohamed: { nb: number; ca: number }; imane: { nb: number; ca: number } }[];
  recentes: { vendeur: string; libelle: string; prixMad: number; le: string; caisse: string | null }[];
};

const PERSONNES: PersonneDefi[] = ["mohamed", "imane", "autres"];
const clePersonne = (c: string | null): PersonneDefi => (c === "mohamed" || c === "imane" ? c : "autres");

export async function defiExtras(mois: string, maintenantMaroc: Date): Promise<DefiExtras> {
  await rattraperVentesAnciennes();
  const [a, m] = mois.split("-").map(Number);
  const joursDuMois = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const moisCourant = maintenantMaroc.toISOString().slice(0, 7) === mois;
  const jourCourant = moisCourant ? maintenantMaroc.getUTCDate() : 0;
  const debut = `${mois}-01`;
  const precedent = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7);
  const db = getDb();

  const parJour = await db.execute(sql`
    SELECT (cree_le AT TIME ZONE 'Africa/Casablanca')::date AS jour, vendeur_caisse AS caisse, sum(prix_mad) AS ca, count(*) AS nb,
           sum(prix_mad - cout_mad) FILTER (WHERE cout_mad IS NOT NULL) AS marge
    FROM extras_ventes
    WHERE to_char(cree_le AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM') = ${mois}
    GROUP BY 1, 2
  `);
  const prec = await db.execute(sql`
    SELECT vendeur_caisse AS caisse, sum(prix_mad) AS ca, count(*) AS nb
    FROM extras_ventes
    WHERE to_char(cree_le AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM') = ${precedent}
    GROUP BY 1
  `);

  const quotidien: Record<PersonneDefi, number[]> = { mohamed: Array(joursDuMois).fill(0), imane: Array(joursDuMois).fill(0), autres: Array(joursDuMois).fill(0) };
  const stats = Object.fromEntries(PERSONNES.map((p) => [p, { ca: 0, nb: 0, marge: null as number | null, caMoisPrecedent: 0, nbMoisPrecedent: 0 }])) as DefiExtras["stats"];
  for (const r of parJour.rows as { jour: string | Date; caisse: string | null; ca: string; nb: string; marge: string | null }[]) {
    const p = clePersonne(r.caisse);
    const j = new Date(r.jour).getUTCDate();
    quotidien[p][j - 1] += Number(r.ca);
    stats[p].ca += Number(r.ca);
    stats[p].nb += Number(r.nb);
    if (r.marge != null) stats[p].marge = (stats[p].marge ?? 0) + Number(r.marge);
  }
  for (const r of prec.rows as { caisse: string | null; ca: string; nb: string }[]) {
    const p = clePersonne(r.caisse);
    stats[p].caMoisPrecedent += Number(r.ca);
    stats[p].nbMoisPrecedent += Number(r.nb);
  }
  const jusqua = moisCourant ? jourCourant : joursDuMois;
  const courbes = Object.fromEntries(
    PERSONNES.map((p) => {
      let cumul = 0;
      return [p, quotidien[p].map((v, i) => (i < jusqua ? (cumul += v) : null))];
    })
  ) as DefiExtras["courbes"];

  const types = await db.execute(sql`
    SELECT CASE categorie WHEN 'cuisine' THEN 'Cuisinière' WHEN 'piscine' THEN 'Piscine chauffée'
                          WHEN 'menage' THEN 'Ménage' WHEN 'menage_journalier' THEN 'Ménage' ELSE 'Autres prestations' END AS type,
           vendeur_caisse AS caisse, sum(prix_mad) AS ca, count(*) AS nb
    FROM extras_ventes
    WHERE to_char(cree_le AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM') = ${mois} AND vendeur_caisse IN ('mohamed', 'imane')
    GROUP BY 1, 2
  `);
  const parTypeMap = new Map<string, DefiExtras["parType"][number]>();
  for (const r of types.rows as { type: string; caisse: string; ca: string; nb: string }[]) {
    const ligne = parTypeMap.get(r.type) ?? { type: r.type, mohamed: { nb: 0, ca: 0 }, imane: { nb: 0, ca: 0 } };
    const cible = r.caisse === "mohamed" ? ligne.mohamed : ligne.imane;
    cible.nb += Number(r.nb);
    cible.ca += Number(r.ca);
    parTypeMap.set(r.type, ligne);
  }
  const recentes = await db.execute(sql`
    SELECT coalesce(vendeur_nom, 'Non attribué') AS vendeur, vendeur_caisse, libelle, prix_mad, cree_le
    FROM extras_ventes WHERE cree_le >= ${debut}::date - interval '1 day' ORDER BY cree_le DESC LIMIT 12
  `);
  return {
    mois,
    joursDuMois,
    jourCourant,
    courbes,
    stats,
    parType: [...parTypeMap.values()].sort((a, b) => b.mohamed.ca + b.imane.ca - (a.mohamed.ca + a.imane.ca)),
    recentes: (recentes.rows as { vendeur: string; vendeur_caisse: string | null; libelle: string; prix_mad: string; cree_le: string | Date }[]).map((r) => ({
      vendeur: r.vendeur,
      caisse: r.vendeur_caisse,
      libelle: r.libelle,
      prixMad: Number(r.prix_mad),
      le: new Date(r.cree_le).toISOString(),
    })),
  };
}
