// Villa Azur (Kamel, 2026-12-24) : « le petit-déj est offert, donc les courses et l'essence sont aux
// frais de Moderna, pas au frais du client ou du propriétaire ». Le voyageur ne paie ni la formule, ni
// la cuisinière du petit-déjeuner, ni les courses, ni l'essence ; le déjeuner reste payant comme
// ailleurs. Règle unique, lue partout (espace voyageur, demandes, messages, décompte, bilan
// propriétaire). Fichier sans import, testable.
export const VILLA_AZUR_ID = "bce855b7-acca-4a4a-a181-fcbb7b5953ee";

export function petitDejOffert(villaId: string | null | undefined): boolean {
  return villaId === VILLA_AZUR_ID;
}

// Date de la règle : les mois déjà montrés au propriétaire ne changent pas.
const DEPUIS = "2026-12-24";
const COURSES_OU_ESSENCE = /\bcourses?\b|\bessence\b|\bcarburant\b|\bgasoil\b|petit[\s-]*d[eé]j/i;

// Dépense de caisse saisie sur le logement mais à la charge de Moderna : elle n'apparaît jamais dans
// le bilan du propriétaire. `jour` : AAAA-MM-JJ.
export function depenseAChargeDeModerna(d: { villaId: string; description: string | null; jour: string }): boolean {
  return petitDejOffert(d.villaId) && d.jour >= DEPUIS && COURSES_OU_ESSENCE.test(d.description ?? "");
}

// Début de la note des demandes de petit-déjeuner (« comprises » et « coursier » sont relus par
// lib/demandes-message.ts et lib/nouveautes-voyageur-resume.ts).
export const COURSES_PETIT_DEJ_OFFERT = "comprises, petit-déjeuner offert (courses et essence payées par Moderna Agency), par notre coursier";

type Textes = { offert: string; ligne: string; composer: string; dejeuner: string };
export const TXT_PETIT_DEJ_OFFERT: Record<"fr" | "en" | "es" | "de" | "it" | "pt", Textes> = {
  fr: { offert: "Offert", ligne: "Petit-déjeuner offert, courses comprises. Déjeuner : courses non comprises", composer: "Offert, courses comprises. Vous pouvez en mélanger plusieurs.", dejeuner: "par jour de déjeuner" },
  en: { offert: "Free", ligne: "Breakfast is on us, groceries included. Lunch: groceries not included", composer: "On us, groceries included. You can mix several.", dejeuner: "per lunch day" },
  es: { offert: "Gratis", ligne: "Desayuno gratis, compra incluida. Almuerzo: compra no incluida", composer: "Gratis, compra incluida. Puede combinar varios.", dejeuner: "por día de almuerzo" },
  de: { offert: "Gratis", ligne: "Frühstück gratis, Einkäufe inklusive. Mittagessen: Einkäufe nicht inklusive", composer: "Gratis, Einkäufe inklusive. Sie können mehrere kombinieren.", dejeuner: "pro Tag mit Mittagessen" },
  it: { offert: "Gratis", ligne: "Colazione gratis, spesa inclusa. Pranzo: spesa non inclusa", composer: "Gratis, spesa inclusa. Potete combinarne diverse.", dejeuner: "per giorno di pranzo" },
  pt: { offert: "Grátis", ligne: "Pequeno-almoço grátis, compras incluídas. Almoço: compras não incluídas", composer: "Grátis, compras incluídas. Pode combinar vários.", dejeuner: "por dia de almoço" },
};
