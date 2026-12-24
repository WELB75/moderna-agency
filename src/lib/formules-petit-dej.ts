// Les quatre formules de petit-déjeuner de la cuisinière (Kamel, 2026-12-22) : elles remplacent la
// composition à la pièce (13 articles). Prix PAR PERSONNE, en dirhams, courses comprises ; la
// cuisinière reste facturée à part, par jour. Le voyageur dit combien de personnes prennent chaque
// formule, les quantités à préparer se calculent toutes seules pour l'équipe.
// Fichier sans import, testable.

export type CleFormule = "express" | "marocaine" | "americaine" | "healthy";

// n = quantité par personne ; sans n = servi pour la table. `equipe` / `equipePluriel` : le nom lu
// par la cuisinière dans la liste à préparer. chaud : la boisson chaude au choix, thé ou café.
export type ArticleFormule = { fr: string; en: string; n?: number; equipe?: string; equipePluriel?: string; chaud?: boolean };
export type Formule = { key: CleFormule; fr: string; en: string; mad: number; photo: string; articles: ArticleFormule[] };

const JUS: ArticleFormule = { fr: "jus d'orange", en: "orange juice", n: 1, equipe: "verre de jus d'orange", equipePluriel: "verres de jus d'orange" };
const CHAUD: ArticleFormule = { fr: "thé ou café", en: "tea or coffee", n: 1, chaud: true };
const FROMAGE_BLANC: ArticleFormule = { fr: "fromage blanc et granola", en: "fromage blanc with granola", n: 1, equipe: "fromage blanc avec granola", equipePluriel: "fromages blancs avec granola" };

export const FORMULES_PETIT_DEJ: Formule[] = [
  {
    key: "express", fr: "L'Express", en: "Express", mad: 40, photo: "/sejour/petit-dej-express.jpg",
    articles: [{ fr: "2 viennoiseries", en: "2 pastries", n: 2, equipe: "viennoiserie", equipePluriel: "viennoiseries" }, FROMAGE_BLANC, CHAUD, JUS],
  },
  {
    key: "marocaine", fr: "La Marocaine", en: "Moroccan", mad: 60, photo: "/sejour/petit-dej-marocaine.jpg",
    articles: [
      { fr: "msemen", en: "msemen", n: 1 },
      { fr: "baghrir", en: "baghrir", n: 1 },
      { fr: "harcha", en: "harcha", n: 1 },
      { fr: "pain marocain", en: "Moroccan bread" },
      { fr: "omelette", en: "omelette", n: 1, equipePluriel: "omelettes" },
      { fr: "fromage frais", en: "fresh cheese" },
      { fr: "miel", en: "honey" },
      { fr: "beurre", en: "butter" },
      { fr: "huile d'olive", en: "olive oil" },
      { fr: "amlou", en: "amlou" },
      { fr: "thé à la menthe", en: "mint tea", n: 1, equipe: "verre de thé à la menthe", equipePluriel: "verres de thé à la menthe" },
      JUS,
    ],
  },
  {
    key: "americaine", fr: "L'Américaine", en: "American", mad: 80, photo: "/sejour/petit-dej-americaine.jpg",
    articles: [
      { fr: "2 œufs", en: "2 eggs", n: 2, equipe: "œuf", equipePluriel: "œufs" },
      { fr: "saucisses", en: "sausages", n: 1, equipe: "part de saucisses", equipePluriel: "parts de saucisses" },
      { fr: "dinde fumée", en: "smoked turkey", n: 1, equipe: "part de dinde fumée", equipePluriel: "parts de dinde fumée" },
      { fr: "fromage rouge", en: "Edam cheese", n: 1, equipe: "part de fromage rouge", equipePluriel: "parts de fromage rouge" },
      { fr: "petite salade", en: "small salad", n: 1, equipePluriel: "petites salades" },
      { fr: "olives", en: "olives" },
      { fr: "pancake au Nutella", en: "Nutella pancake", n: 1, equipePluriel: "pancakes au Nutella" },
      { fr: "panier à pain", en: "bread basket" },
      CHAUD,
      JUS,
    ],
  },
  {
    key: "healthy", fr: "La Healthy", en: "Healthy", mad: 60, photo: "/sejour/petit-dej-healthy.jpg",
    articles: [
      { fr: "salade de fruits", en: "fruit salad", n: 1, equipePluriel: "salades de fruits" },
      { fr: "assiette de légumes et 2 œufs", en: "vegetable plate with 2 eggs", n: 1, equipe: "assiette de légumes avec 2 œufs", equipePluriel: "assiettes de légumes avec 2 œufs" },
      FROMAGE_BLANC,
      { fr: "jus d'avocat aux fruits secs", en: "avocado juice with dried fruit and nuts", n: 1, equipe: "verre de jus d'avocat aux fruits secs", equipePluriel: "verres de jus d'avocat aux fruits secs" },
    ],
  },
];

// Photos d'illustration, en attendant celles des vrais plateaux de la cuisinière. Toutes
// sous licence Pexels (nos 10069877, 14017952, 33254063, 30770320), recadrées au format de la carte.
export const CREDITS_FORMULES = "cottonbro studio, Gül Işık, Synchronous NY, Noora (Pexels)";

// Suppléments (Kamel, 2026-12-22) : on ne compose plus à la pièce, on ajoute à sa formule. 10 MAD la
// portion, par jour, le même prix pour tous. key = icône de icones-carte-repas.tsx.
export const PRIX_SUPPLEMENT_MAD = 10;
export type Supplement = { key: string; fr: string; en: string; pluriel: string };
export const SUPPLEMENTS_PETIT_DEJ: Supplement[] = [
  { key: "omelette", fr: "Œuf", en: "Egg", pluriel: "œufs" },
  { key: "fromage", fr: "Fromage", en: "Cheese", pluriel: "parts de fromage" },
  { key: "huile-olive", fr: "Huile d'olive", en: "Olive oil", pluriel: "portions d'huile d'olive" },
  { key: "miel", fr: "Miel", en: "Honey", pluriel: "portions de miel" },
  { key: "beurre", fr: "Beurre", en: "Butter", pluriel: "portions de beurre" },
  { key: "msemen", fr: "Msemen", en: "Msemen", pluriel: "msemen" },
];
export type ChoixSupplements = Record<string, number>;

export function prixSupplementsMad(s: ChoixSupplements = {}): number {
  return SUPPLEMENTS_PETIT_DEJ.reduce((t, x) => t + (s[x.key] ?? 0) * PRIX_SUPPLEMENT_MAD, 0);
}

export type ChoixFormules = Partial<Record<CleFormule, number>>;

const choisies = (c: ChoixFormules) => FORMULES_PETIT_DEJ.map((f) => ({ f, nb: c[f.key] ?? 0 })).filter((x) => x.nb > 0);

export function personnesFormules(c: ChoixFormules): number {
  return choisies(c).reduce((s, x) => s + x.nb, 0);
}

// Montant d'un jour de petit-déjeuner, pour tout le groupe.
export function prixFormulesMad(c: ChoixFormules): number {
  return choisies(c).reduce((s, x) => s + x.nb * x.f.mad, 0);
}

// Combien de personnes ont le choix entre thé et café.
export function boissonsChaudes(c: ChoixFormules): number {
  return choisies(c).reduce((s, x) => s + (x.f.articles.some((a) => a.chaud) ? x.nb : 0), 0);
}

// La phrase lue par l'équipe et la cuisinière (toujours en français) : les formules, le montant, puis
// les quantités à préparer, additionnées d'une formule à l'autre.
export function texteFormules(c: ChoixFormules, cafes: number, supplements: ChoixSupplements = {}, offert = false): string {
  const liste = choisies(c);
  const quantites = new Map<string, { n: number; pluriel: string }>();
  const table = new Set<string>();
  const ajouter = (nom: string, pluriel: string, n: number) => {
    if (n > 0) quantites.set(nom, { n: (quantites.get(nom)?.n ?? 0) + n, pluriel });
  };
  for (const { f, nb } of liste) {
    for (const a of f.articles) {
      if (a.chaud) continue;
      if (a.n === undefined) table.add(a.fr);
      else ajouter(a.equipe ?? a.fr, a.equipePluriel ?? a.equipe ?? a.fr, a.n * nb);
    }
  }
  const chaudes = boissonsChaudes(c);
  const nbCafes = Math.min(Math.max(0, cafes), chaudes);
  ajouter("thé", "thés", chaudes - nbCafes);
  ajouter("café", "cafés", nbCafes);
  const aPreparer = [...quantites].map(([nom, q]) => `${q.n} ${q.n > 1 ? q.pluriel : nom}`);
  if (table.size > 0) aPreparer.push(`pour la table ${[...table].join(", ")}`);
  const sup = SUPPLEMENTS_PETIT_DEJ.filter((x) => (supplements[x.key] ?? 0) > 0).map((x) => `${supplements[x.key]} ${supplements[x.key] > 1 ? x.pluriel : x.fr.toLowerCase()}`);
  const enPlus = sup.length > 0 ? `. Suppléments : ${sup.join(", ")}` : "";
  return `${liste.map(({ f, nb }) => `${nb} × ${f.fr}`).join(", ")} (${offert ? "offert" : `${prixFormulesMad(c) + prixSupplementsMad(supplements)} MAD par jour`}). À préparer : ${aPreparer.join(", ")}${enPlus}`;
}
