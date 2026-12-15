import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Catalogue COMMUN des extras (Kamel, 2026-12-15) : prestations proposées aux voyageurs (quad, chef,
// massage...) avec leur prix et la société qui les assure. Visible de tous les managers, géré par
// l'administrateur seul (actions/extras-catalogue.ts). Table créée à la volée, comme
// reservation_lignes : pas de migration à lancer sur Neon.

export type EntreeCatalogue = {
  id: string;
  nom: string;
  categorie: string | null;
  prix: number;
  devise: "EUR" | "MAD";
  societe: string | null;
  telephone: string | null;
  email: string | null;
  note: string | null;
  actif: boolean;
  createdAt: string;
};

let tablePrete: Promise<void> | null = null;

export function assurerTableCatalogueExtras(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      await getDb().execute(sql`
        CREATE TABLE IF NOT EXISTS extras_catalogue (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          nom text NOT NULL,
          categorie text,
          prix numeric(12,2) NOT NULL DEFAULT 0,
          devise text NOT NULL DEFAULT 'EUR',
          societe text,
          telephone text,
          email text,
          note text,
          actif boolean NOT NULL DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
    })().catch((e) => {
      tablePrete = null; // on retentera au prochain appel
      throw e;
    });
  }
  return tablePrete;
}

type Brute = {
  id: string;
  nom: string;
  categorie: string | null;
  prix: string;
  devise: string;
  societe: string | null;
  telephone: string | null;
  email: string | null;
  note: string | null;
  actif: boolean;
  created_at: string | Date;
};

function versEntree(r: Brute): EntreeCatalogue {
  return {
    id: r.id,
    nom: r.nom,
    categorie: r.categorie,
    prix: Number(r.prix),
    devise: r.devise === "MAD" ? "MAD" : "EUR",
    societe: r.societe,
    telephone: r.telephone,
    email: r.email,
    note: r.note,
    actif: r.actif,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

// Entrées du catalogue, rangées par catégorie puis par nom. Les entrées archivées (actif = false)
// ne sont renvoyées que sur demande ; le devis ne propose que les actives.
export async function listerCatalogueExtras(options: { inclureArchives?: boolean } = {}): Promise<EntreeCatalogue[]> {
  await assurerTableCatalogueExtras();
  const res = await getDb().execute(sql`
    SELECT id, nom, categorie, prix, devise, societe, telephone, email, note, actif, created_at
    FROM extras_catalogue
    ${options.inclureArchives ? sql`` : sql`WHERE actif = true`}
    ORDER BY lower(coalesce(categorie, '')), lower(nom)
  `);
  return (res.rows as Brute[]).map(versEntree);
}
