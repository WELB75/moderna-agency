// Factures d'eau, d'électricité, d'internet et de syndic : à la charge du propriétaire (Kamel,
// 2026-12-28), même quand le coursier les règle. Rattachées à un logement, elles passent en
// « hébergement » pour entrer dans son solde. Fonction PURE.
const FACTURE = /\binternet\b|t[eé]l[eé]com|\binwi\b|\bwifi\b|[eé]lectricit[eé]|radeema|\bsrm\b|facture (d['’ ])?eau|\bsyndic\b/i;

export function estFactureDuLogement(description: string | null | undefined): boolean {
  return FACTURE.test(description ?? "");
}
