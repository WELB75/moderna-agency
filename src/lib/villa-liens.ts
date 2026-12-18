import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Liens destinés aux FUTURS voyageurs (Kamel, 2026-12-18) : annonce Airbnb (photos et description)
// et position du logement (Google Maps). Ils partent dans le devis, en WhatsApp et en PDF. Table à
// part, créée à la volée : rien à lancer sur Neon. À défaut de position propre au logement, le lien
// Maps du domaine sert de repli.
export type LiensVilla = { annonce: string | null; position: string | null };

let tablePrete: Promise<void> | null = null;
function assurerTable(): Promise<void> {
  if (!tablePrete) {
    tablePrete = getDb()
      .execute(sql`CREATE TABLE IF NOT EXISTS villa_liens (villa_id uuid PRIMARY KEY, lien_annonce text, position_url text, updated_at timestamptz NOT NULL DEFAULT now())`)
      .then(() => undefined)
      .catch((e) => {
        tablePrete = null;
        throw e;
      });
  }
  return tablePrete;
}

type Ligne = { lien_annonce: string | null; position_url: string | null; maps_url: string | null };

export async function liensDeLaVilla(villaId: string | null): Promise<LiensVilla> {
  if (!villaId) return { annonce: null, position: null };
  try {
    await assurerTable();
    const res = await getDb().execute(sql`
      SELECT l.lien_annonce, l.position_url, d.maps_url
      FROM villas v
      LEFT JOIN villa_liens l ON l.villa_id = v.id
      LEFT JOIN domaines d ON d.id = v.domaine_id
      WHERE v.id = ${villaId}
    `);
    const l = ((res as unknown as { rows?: Ligne[] }).rows ?? [])[0];
    return { annonce: l?.lien_annonce ?? null, position: l?.position_url ?? l?.maps_url ?? null };
  } catch (e) {
    console.error("[villa-liens] lecture impossible :", e);
    return { annonce: null, position: null };
  }
}

// Valeurs propres au logement (sans repli), pour les champs de la fiche villa.
export async function liensPropresDeLaVilla(villaId: string): Promise<LiensVilla> {
  try {
    await assurerTable();
    const res = await getDb().execute(sql`SELECT lien_annonce, position_url FROM villa_liens WHERE villa_id = ${villaId}`);
    const l = ((res as unknown as { rows?: Ligne[] }).rows ?? [])[0];
    return { annonce: l?.lien_annonce ?? null, position: l?.position_url ?? null };
  } catch {
    return { annonce: null, position: null };
  }
}

export async function enregistrerLien(villaId: string, champ: "annonce" | "position", valeur: string | null): Promise<void> {
  await assurerTable();
  if (champ === "annonce") {
    await getDb().execute(sql`INSERT INTO villa_liens (villa_id, lien_annonce) VALUES (${villaId}, ${valeur}) ON CONFLICT (villa_id) DO UPDATE SET lien_annonce = EXCLUDED.lien_annonce, updated_at = now()`);
  } else {
    await getDb().execute(sql`INSERT INTO villa_liens (villa_id, position_url) VALUES (${villaId}, ${valeur}) ON CONFLICT (villa_id) DO UPDATE SET position_url = EXCLUDED.position_url, updated_at = now()`);
  }
}
