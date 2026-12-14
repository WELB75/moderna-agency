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
        SELECT r.canal, r.devise_paiement, d.nom AS domaine_nom, v.nb_chambres
        FROM reservations r LEFT JOIN villas v ON v.id = r.villa_id LEFT JOIN domaines d ON d.id = v.domaine_id
        WHERE r.id = ${reservationId}::uuid
      `)
    ).rows[0] as { canal: string | null; devise_paiement: string | null; domaine_nom: string | null; nb_chambres: number | null } | undefined;
    if (!ctx) return;
    const plateforme = estCanalPlateforme(ctx.canal);
    const extras = lignes.filter((l) => estExtra(l, plateforme));

    // Rattrapage d'une réservation ancienne : le vendeur est inconnu, on ne l'attribue pas à celui qui regarde.
    const user = options.sansVendeur ? null : await currentUser().catch(() => null);
    const emails = (user?.emailAddresses ?? []).map((e) => e.emailAddress.trim().toLowerCase());
    const vendeurCaisse = CAISSES_PERSO.find((c) => c.email && emails.includes(c.email))?.code ?? null;
    const vendeurNom = user?.fullName ?? user?.username ?? null;

    const cles: string[] = [];
    for (const l of extras) {
      const cle = cleLigne(l);
      cles.push(cle);
      const devise = codeDeviseLigne(l.devise ?? ctx.devise_paiement);
      const prixTotal = Math.round(l.quantite * l.prixUnitaire * 100) / 100;
      const prixMad = Math.round((await convertirMontant(prixTotal, devise, "MAD")) * 100) / 100;
      const cout = coutParDefautMad(l, { domaineNom: ctx.domaine_nom, nbChambres: ctx.nb_chambres });
      await db.execute(sql`
        INSERT INTO extras_ventes (reservation_id, cle_ligne, categorie, libelle, quantite, prix_total, devise, prix_mad, cout_mad, vendeur_nom, vendeur_caisse)
        VALUES (${reservationId}::uuid, ${cle}, ${l.categorie}, ${l.libelle}, ${l.quantite}, ${prixTotal}, ${devise}, ${prixMad}, ${cout}, ${vendeurNom}, ${vendeurCaisse})
        ON CONFLICT (reservation_id, cle_ligne) DO UPDATE SET
          categorie = EXCLUDED.categorie, libelle = EXCLUDED.libelle, quantite = EXCLUDED.quantite,
          prix_total = EXCLUDED.prix_total, devise = EXCLUDED.devise, prix_mad = EXCLUDED.prix_mad,
          cout_mad = CASE WHEN extras_ventes.cout_manuel THEN extras_ventes.cout_mad ELSE EXCLUDED.cout_mad END,
          maj_le = now()
      `);
    }
    if (cles.length === 0) await db.execute(sql`DELETE FROM extras_ventes WHERE reservation_id = ${reservationId}::uuid`);
    else await db.execute(sql`DELETE FROM extras_ventes WHERE reservation_id = ${reservationId}::uuid AND NOT (cle_ligne = ANY(${cles}::text[]))`);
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
