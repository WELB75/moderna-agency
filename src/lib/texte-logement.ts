// L'espace voyageur est rédigé pour les villas ; pour un appartement on remplace le vocabulaire
// (Kamel, 2026-12-08 : « c'est une cliente appartement, pas villa »). Les règles dépendent de la
// langue : « la villa » ne se remplace pas pareil en français, en espagnol et en italien.
import type { Langue } from "@/lib/sejour/langue";

type Regles = [RegExp, string][];
const FR_EN: Regles = [
  [/villa manager's contact/gi, "on-site contact"],
  [/votre villa manager/gi, "votre contact sur place"],
  [/Your villa manager/g, "Your on-site contact"],
  [/your villa manager/g, "your on-site contact"],
  [/à la villa/g, "à l'appartement"],
  [/la villa/g, "l'appartement"],
  [/La villa/g, "L'appartement"],
  [/the villa/g, "the apartment"],
  [/The villa/g, "The apartment"],
  [/Villa decoration/g, "Apartment decoration"],
];
const REGLES: Record<Langue, Regles> = {
  fr: FR_EN,
  en: FR_EN,
  es: [[/en la villa/g, "en el apartamento"], [/a la villa/g, "al apartamento"], [/la villa/g, "el apartamento"]],
  de: [[/Villa/g, "Wohnung"]],
  it: [[/alla villa/g, "all'appartamento"], [/la villa/g, "l'appartamento"]],
  pt: [[/na villa/g, "no apartamento"], [/para a villa/g, "para o apartamento"], [/a villa/g, "o apartamento"]],
};

export function texteAppartement(texte: string, langue: Langue = "fr"): string {
  return REGLES[langue].reduce((t, [motif, par]) => t.replace(motif, par), texte);
}

// Applique le remplacement à tout un dictionnaire de textes (chaînes, listes, fonctions).
export function pourLogement<T>(valeur: T, appartement: boolean, langue: Langue = "fr"): T {
  if (!appartement) return valeur;
  const v = valeur as unknown;
  if (typeof v === "string") return texteAppartement(v, langue) as T;
  if (typeof v === "function") return ((...args: unknown[]) => pourLogement((v as (...a: unknown[]) => unknown)(...args), true, langue)) as T;
  if (Array.isArray(v)) return v.map((x) => pourLogement(x, true, langue)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pourLogement(x, true, langue)])) as T;
  return valeur;
}
