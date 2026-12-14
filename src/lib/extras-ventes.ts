// Coût de revient d'un extra vendu (Kamel, 2026-12-14 : « si une prestation on la facture 500 MAD et
// que notre marge est de 100 MAD, à la fin on voit la marge en réel »). Fichier sans accès base,
// (pas de test node : il importe les tarifs du personnel, qui passent par l'alias @/).
//
// Coût par défaut, en dirhams par unité (jour ou prestation), d'après ce que l'agence paie
// vraiment au personnel (lib/personnel-tarifs.ts) :
//  - ménage (fin de séjour ou pendant le séjour) : tarif du ménage du logement (200 MAD, 100 ou 150
//    MAD pour un appartement Noria) ;
//  - cuisinière : 100 MAD par jour pour le petit-déjeuner seul, 200 MAD si le déjeuner est compris ;
//  - piscine chauffée et prestations libres : aucun coût connu, à saisir à la main (null).
// Le coût d'une ligne peut toujours être corrigé à la main par un administrateur.
import { TARIF_CUISINE_PETIT_DEJEUNER, TARIF_CUISINE_PETIT_DEJEUNER_DEJEUNER, tarifMenageJournalier } from "@/lib/personnel-tarifs";

export type LigneVente = { categorie: string; libelle: string; quantite: number };

export function coutParDefautMad(l: LigneVente, villa: { domaineNom: string | null; nbChambres: number | null }): number | null {
  const q = l.quantite > 0 ? l.quantite : 1;
  if (l.categorie === "menage" || l.categorie === "menage_journalier") return tarifMenageJournalier(villa) * q;
  if (l.categorie === "cuisine") {
    const t = l.libelle.toLowerCase();
    const petit = t.includes("petit");
    const dejeuner = /d[ée]jeuner/.test(t.replace(/petit.{0,3}d[ée]j(euner)?/, ""));
    const parJour = petit && !dejeuner ? TARIF_CUISINE_PETIT_DEJEUNER : TARIF_CUISINE_PETIT_DEJEUNER_DEJEUNER;
    return parJour * q;
  }
  return null;
}

// Marge d'une ligne : prix facturé moins coût, en dirhams. null tant que le coût est inconnu.
export function margeMad(prixMad: number, coutMad: number | null): number | null {
  return coutMad == null ? null : Math.round((prixMad - coutMad) * 100) / 100;
}

export function tauxMarge(prixMad: number, coutMad: number | null): number | null {
  if (coutMad == null || prixMad <= 0) return null;
  return Math.round(((prixMad - coutMad) / prixMad) * 1000) / 10;
}
