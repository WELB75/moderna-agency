// L'espace voyageur est rédigé pour les villas ; pour un appartement on remplace le vocabulaire
// (Kamel, 2026-12-08 : « c'est une cliente appartement, pas villa »).
const REMPLACEMENTS: [RegExp, string][] = [
  [/villa manager's contact/gi, "on-site contact"],
  [/votre villa manager/gi, "votre contact sur place"],
  [/Your villa manager/g, "Your on-site contact"],
  [/your villa manager/g, "your on-site contact"],
  [/à la villa/g, "à l'appartement"],
  [/la villa/g, "l'appartement"],
  [/La villa/g, "L'appartement"],
  [/the villa/g, "the apartment"],
  [/Villa decoration/g, "Apartment decoration"],
  [/The villa/g, "The apartment"],
];

export function texteAppartement(texte: string): string {
  return REMPLACEMENTS.reduce((t, [motif, par]) => t.replace(motif, par), texte);
}

// Applique le remplacement à tout un dictionnaire de textes (chaînes, listes, fonctions).
export function pourLogement<T>(valeur: T, appartement: boolean): T {
  if (!appartement) return valeur;
  const v = valeur as unknown;
  if (typeof v === "string") return texteAppartement(v) as T;
  if (typeof v === "function") return ((...args: unknown[]) => pourLogement((v as (...a: unknown[]) => unknown)(...args), true)) as T;
  if (Array.isArray(v)) return v.map((x) => pourLogement(x, true)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pourLogement(x, true)])) as T;
  return valeur;
}
