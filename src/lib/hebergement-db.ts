import { cache } from "react";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { optionsValides, type Hebergement, type OptionId, type StatutDemande } from "@/lib/hebergement-regles";

// Tables de l'espace hébergements, créées à la volée comme les codes promo (pas de migration).
let prete: Promise<void> | null = null;

export function assurerTablesHebergement(): Promise<void> {
  if (!prete) {
    prete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS hebergement_fiches (
          villa_id uuid PRIMARY KEY,
          publie boolean NOT NULL DEFAULT false,
          resume text NOT NULL DEFAULT '',
          capacite integer,
          options jsonb NOT NULL DEFAULT '[]'::jsonb,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS hebergement_demandes (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          villa_id uuid NOT NULL,
          arrivee date NOT NULL,
          depart date NOT NULL,
          voyageurs integer NOT NULL,
          nom text NOT NULL,
          telephone text,
          email text,
          message text,
          code_promo text,
          promo_pourcentage integer NOT NULL DEFAULT 0,
          total_eur numeric(10,2) NOT NULL,
          plateforme_eur numeric(10,2) NOT NULL,
          statut text NOT NULL DEFAULT 'nouvelle',
          reservation_id uuid,
          traite_par text,
          traite_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`ALTER TABLE hebergement_fiches ADD COLUMN IF NOT EXISTS photos jsonb NOT NULL DEFAULT '[]'::jsonb`);
      await db.execute(sql`ALTER TABLE hebergement_fiches ADD COLUMN IF NOT EXISTS chambres integer`);
      // Numéro de l'annonce Airbnb, retenu au premier import des photos : « Actualiser depuis
      // Airbnb » marche ensuite en un clic.
      await db.execute(sql`ALTER TABLE hebergement_fiches ADD COLUMN IF NOT EXISTS airbnb_id text`);
      // Paiement en ligne (2026-12-24) : session Stripe de la demande, compte, état et échéance.
      await db.execute(sql`ALTER TABLE hebergement_demandes ADD COLUMN IF NOT EXISTS stripe_session_id text`);
      await db.execute(sql`ALTER TABLE hebergement_demandes ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text`);
      await db.execute(sql`ALTER TABLE hebergement_demandes ADD COLUMN IF NOT EXISTS stripe_compte text`);
      await db.execute(sql`ALTER TABLE hebergement_demandes ADD COLUMN IF NOT EXISTS paiement text`);
      await db.execute(sql`ALTER TABLE hebergement_demandes ADD COLUMN IF NOT EXISTS expire_at timestamptz`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS hebergement_demandes_session_idx ON hebergement_demandes (stripe_session_id)`);
    })().catch((e) => {
      prete = null;
      throw e;
    });
  }
  return prete;
}

type Ligne = Record<string, unknown>;

export type FicheEquipe = {
  villaId: string;
  nom: string;
  type: "villa" | "appartement";
  chambres: number | null;
  publie: boolean;
  resume: string;
  capacite: number | null;
  options: OptionId[];
  photo: string | null;
  nbPhotos: number;
  photos: string[];
  airbnb: boolean; // un lien iCal Airbnb existe : les photos de l'annonce peuvent être importées
};

export async function listerFiches(): Promise<FicheEquipe[]> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT v.id, v.nom, v.type, COALESCE(f.chambres, v.nb_chambres) AS nb_chambres, v.photo_url, v.airbnb_ical_url, f.airbnb_id, f.publie, f.resume, f.capacite, f.options, f.photos
    FROM villas v LEFT JOIN hebergement_fiches f ON f.villa_id = v.id
    ORDER BY v.nom
  `);
  return (r.rows as Ligne[]).map((l) => ({
    villaId: String(l.id),
    nom: String(l.nom),
    type: l.type === "appartement" ? "appartement" : "villa",
    chambres: l.nb_chambres == null ? null : Number(l.nb_chambres),
    publie: Boolean(l.publie),
    resume: String(l.resume ?? ""),
    capacite: l.capacite == null ? null : Number(l.capacite),
    options: optionsValides(l.options),
    photo: (Array.isArray(l.photos) && typeof l.photos[0] === "string" ? (l.photos[0] as string) : null) ?? (l.photo_url as string | null) ?? null,
    nbPhotos: Array.isArray(l.photos) ? l.photos.length : 0,
    photos: Array.isArray(l.photos) ? (l.photos as unknown[]).filter((u): u is string => typeof u === "string") : [],
    airbnb: Boolean(l.airbnb_id) || /\/ical\/\d+\.ics/.test(String(l.airbnb_ical_url ?? "")),
  }));
}

export async function enregistrerFiche(f: { villaId: string; publie: boolean; resume: string; capacite: number | null; chambres: number | null; options: OptionId[] }): Promise<void> {
  await assurerTablesHebergement();
  await getDb().execute(sql`
    INSERT INTO hebergement_fiches (villa_id, publie, resume, capacite, chambres, options, updated_at)
    VALUES (${f.villaId}, ${f.publie}, ${f.resume.slice(0, 1200)}, ${f.capacite}, ${f.chambres}, ${JSON.stringify(f.options)}::jsonb, now())
    ON CONFLICT (villa_id) DO UPDATE SET publie = EXCLUDED.publie, resume = EXCLUDED.resume,
      capacite = EXCLUDED.capacite, chambres = COALESCE(EXCLUDED.chambres, hebergement_fiches.chambres), options = EXCLUDED.options, updated_at = now()
  `);
}

// Photos de la fiche (copiées chez nous depuis l'annonce Airbnb, voir lib/hebergement-photos.ts).
export async function enregistrerPhotosFiche(villaId: string, photos: string[], airbnbId: string | null = null): Promise<void> {
  await assurerTablesHebergement();
  await getDb().execute(sql`
    INSERT INTO hebergement_fiches (villa_id, photos, airbnb_id, updated_at) VALUES (${villaId}, ${JSON.stringify(photos)}::jsonb, ${airbnbId}, now())
    ON CONFLICT (villa_id) DO UPDATE SET photos = EXCLUDED.photos, airbnb_id = COALESCE(EXCLUDED.airbnb_id, hebergement_fiches.airbnb_id), updated_at = now()
  `);
}

// Retire une photo de la vitrine (photo d'un autre logement, doublon…). Rend le nombre restant.
export async function retirerPhotoFiche(villaId: string, url: string): Promise<number> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    UPDATE hebergement_fiches SET photos = COALESCE((SELECT jsonb_agg(p ORDER BY n) FROM jsonb_array_elements(photos) WITH ORDINALITY AS t(p, n) WHERE p <> to_jsonb(${url}::text)), '[]'::jsonb), updated_at = now()
    WHERE villa_id = ${villaId} RETURNING jsonb_array_length(photos) AS n
  `);
  return Number((r.rows as Ligne[])[0]?.n ?? 0);
}

// Annonce Airbnb du logement : le numéro retenu au dernier import, sinon son lien iCal Airbnb.
export async function annonceAirbnb(villaId: string): Promise<string | null> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT f.airbnb_id, v.airbnb_ical_url FROM villas v LEFT JOIN hebergement_fiches f ON f.villa_id = v.id WHERE v.id = ${villaId} LIMIT 1
  `);
  const l = (r.rows as Ligne[])[0];
  return (l?.airbnb_id as string | null) ?? (l?.airbnb_ical_url as string | null) ?? null;
}

export type HebergementPublic = Hebergement & { photo: string | null; galerie: string[] };

function depuisLigne(l: Ligne): HebergementPublic {
  const chambres = l.nb_chambres == null ? 1 : Number(l.nb_chambres);
  const fiche = Array.isArray(l.photos) ? (l.photos as string[]).filter((u) => typeof u === "string") : [];
  return {
    id: String(l.id),
    type: l.type === "appartement" ? "appartement" : "villa",
    nom: String(l.nom),
    resume: String(l.resume ?? ""),
    chambres,
    capacite: l.capacite == null ? Math.max(2, chambres * 2) : Number(l.capacite),
    options: optionsValides(l.options),
    photo: fiche[0] ?? (l.photo_url as string | null) ?? null,
    galerie: (fiche.length > 0 ? fiche : Array.isArray(l.gallery_urls) ? (l.gallery_urls as string[]) : []).filter((u) => typeof u === "string").slice(0, 100),
  };
}

// Seuls les logements publiés par l'équipe sont visibles : jamais de code, d'adresse exacte ni de propriétaire.
// `cache` : une seule requête par page, même si le titre, la liste et la fiche la demandent.
export const hebergementsPublies = cache(async function hebergementsPublies(): Promise<HebergementPublic[]> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT v.id, v.nom, v.type, COALESCE(f.chambres, v.nb_chambres) AS nb_chambres, v.photo_url, v.gallery_urls, f.photos, f.resume, f.capacite, f.options
    FROM hebergement_fiches f JOIN villas v ON v.id = f.villa_id
    WHERE f.publie = true ORDER BY v.nom
  `);
  return (r.rows as Ligne[]).map(depuisLigne);
});

export async function hebergementPublie(id: string): Promise<HebergementPublic | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await hebergementsPublies()).find((h) => h.id === id) ?? null;
}

export type DemandeHebergement = {
  id: string;
  villaId: string;
  villaNom: string;
  arrivee: string;
  depart: string;
  voyageurs: number;
  nom: string;
  telephone: string | null;
  email: string | null;
  message: string | null;
  codePromo: string | null;
  totalEur: number;
  plateformeEur: number;
  statut: StatutDemande;
  reservationId: string | null;
  createdAt: Date;
  // Paiement en ligne : null (simple demande), en_cours, autorise, paye, annule, echec_capture.
  paiement: string | null;
  expire: boolean; // page de paiement Stripe expirée sans paiement
};

export async function creerDemande(d: Omit<DemandeHebergement, "id" | "villaNom" | "statut" | "reservationId" | "createdAt" | "paiement" | "expire"> & { promoPourcentage: number; enPaiement?: boolean }): Promise<string> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    INSERT INTO hebergement_demandes (villa_id, arrivee, depart, voyageurs, nom, telephone, email, message, code_promo, promo_pourcentage, total_eur, plateforme_eur, statut, paiement, expire_at)
    VALUES (${d.villaId}, ${d.arrivee}, ${d.depart}, ${d.voyageurs}, ${d.nom}, ${d.telephone || null}, ${d.email || null}, ${d.message || null}, ${d.codePromo}, ${d.promoPourcentage}, ${d.totalEur}, ${d.plateformeEur},
      ${d.enPaiement ? "paiement" : "nouvelle"}, ${d.enPaiement ? "en_cours" : null}, ${d.enPaiement ? sql`now() + interval '35 minutes'` : null})
    RETURNING id
  `);
  return String((r.rows as Ligne[])[0].id);
}

export async function listerDemandes(): Promise<DemandeHebergement[]> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT d.*, v.nom AS villa_nom, d.arrivee::text AS arrivee_t, d.depart::text AS depart_t, (d.statut = 'paiement' AND d.expire_at < now()) AS expire
    FROM hebergement_demandes d JOIN villas v ON v.id = d.villa_id
    ORDER BY (d.statut = 'nouvelle') DESC, d.created_at DESC LIMIT 200
  `);
  return (r.rows as Ligne[]).map((l) => ({
    id: String(l.id),
    villaId: String(l.villa_id),
    villaNom: String(l.villa_nom),
    arrivee: String(l.arrivee_t),
    depart: String(l.depart_t),
    voyageurs: Number(l.voyageurs),
    nom: String(l.nom),
    telephone: (l.telephone as string | null) ?? null,
    email: (l.email as string | null) ?? null,
    message: (l.message as string | null) ?? null,
    codePromo: (l.code_promo as string | null) ?? null,
    totalEur: Number(l.total_eur),
    plateformeEur: Number(l.plateforme_eur),
    statut: (l.statut as StatutDemande) ?? "nouvelle",
    reservationId: (l.reservation_id as string | null) ?? null,
    createdAt: new Date(l.created_at as string),
    paiement: (l.paiement as string | null) ?? null,
    expire: Boolean(l.expire),
  }));
}

export async function compterDemandesNouvelles(): Promise<number> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`SELECT count(*)::int AS n FROM hebergement_demandes WHERE statut = 'nouvelle' OR (statut = 'paiement' AND expire_at < now())`);
  return Number((r.rows as Ligne[])[0]?.n ?? 0);
}
