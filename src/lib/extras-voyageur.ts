import { listerCatalogueExtras } from "@/lib/extras-catalogue";

// Extras du catalogue commun (/extras/catalogue) proposés au voyageur sur /sejour/[id] (Kamel,
// 2026-12-18 : « il faut tout entrer »). Jamais le prix, la société ni le téléphone : le voyageur voit
// le nom et la catégorie, l'équipe confirme chaque demande. La clé « extra-<id> » est celle des
// demandes (demandes_services.service_key).
export type ExtraVoyageur = { key: string; nom: string; categorie: string };

export const PREFIXE_EXTRA = "extra-";

export async function extrasPourVoyageur(): Promise<ExtraVoyageur[]> {
  const lignes = await listerCatalogueExtras();
  return lignes.map((e) => ({ key: `${PREFIXE_EXTRA}${e.id}`, nom: e.nom, categorie: e.categorie?.trim() || "Autres" }));
}
