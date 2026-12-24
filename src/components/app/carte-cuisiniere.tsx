"use client";

import { useState } from "react";
import { Check, Minus, Plus, ShoppingBasket, X } from "lucide-react";
import { CARTE_REPAS, TARIF_CUISINIERE_JOUR_MAD, TAUX_MAD_PAR_EUR, type ArticleCarte, type TypeVillaCuisine, eurDepuisMad } from "@/lib/services-catalogue";
import { CREDITS_FORMULES, FORMULES_PETIT_DEJ, PRIX_SUPPLEMENT_MAD, SUPPLEMENTS_PETIT_DEJ, boissonsChaudes, personnesFormules, prixFormulesMad, prixSupplementsMad, texteFormules, type ChoixFormules, type ChoixSupplements, type CleFormule } from "@/lib/formules-petit-dej";
import { COURSES_PETIT_DEJ_OFFERT, TXT_PETIT_DEJ_OFFERT } from "@/lib/petit-dej-offert";
import { cn } from "@/lib/utils";
import { Prix } from "@/components/app/prix";
import { TARIFS_TEXTES } from "@/lib/sejour/textes-tarifs";
import { LOCALE, tr, type Langue } from "@/lib/sejour/langue";
import { TXT_ANNULATION } from "@/lib/sejour/textes-annulation";
import { CUISINE_DE, CUISINE_ES, CUISINE_IT, CUISINE_PT } from "@/lib/sejour/textes-cuisine";
import { IconeCarteRepas } from "@/components/app/icones-carte-repas";

// La cuisinière, dans l'espace voyageur (Kamel, 2026-12-05) :
// - pas de prix quand elle est incluse dans le loyer (ex. Villa 16), sinon 30 € / jour pour tout
//   le groupe, quel que soit le choix ;
// - petit-déjeuner et déjeuner se choisissent SÉPARÉMENT, chacun avec ses jours et son heure
//   (« petit-déjeuner à telle date, telle heure, déjeuner pareil ») ;
// - petit-déjeuner : quatre formules au prix par personne, courses comprises (2026-12-22, voir
//   lib/formules-petit-dej.ts) ; déjeuner : UN seul plat principal par jour (le même partout, ou un plat différent chaque jour), un accompagnement par
//   personne, boissons libres ;
// - les courses du déjeuner et les boissons sont à sa charge, bien en évidence : il les fait lui-même, ou notre coursier s'en
//   charge et il règle les courses + la livraison.
// Le résultat est une commande (CommandeCuisine) que la carte transforme en une demande par repas
// et par jour (lignesCommande), la composition écrite dans la note pour l'équipe.

export type Courses = "moi" | "coursier";
export type RepasChoix = { actif: boolean; jours: string[]; heure: string };
export type CommandeCuisine = {
  nb: number;
  courses: Courses;
  petitDej: RepasChoix & { formules: ChoixFormules; cafes: number; supplements: ChoixSupplements };
  dejeuner: RepasChoix & { platCommun: string | null; parJour: boolean; platParJour: Record<string, string>; accompagnements: Record<string, number> };
  boissons: Record<string, number>;
  note: string;
};

// Kamel, 2026-12-06 : petit-déjeuner à partir de 8h30 (8h trop tôt), déjeuner jusqu'à 17h.
export const HEURES_PETIT_DEJ = ["08:30", "09:00", "09:30", "10:00", "10:30", "11:00"];
export const HEURES_DEJEUNER = ["12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"];

export function commandeVide(nb: number, jours: string[]): CommandeCuisine {
  const unJour = jours.length === 1 ? [jours[0]] : [];
  return {
    nb,
    courses: "coursier",
    petitDej: { actif: true, jours: unJour, heure: "09:00", formules: {}, cafes: 0, supplements: {} },
    dejeuner: { actif: true, jours: unJour, heure: "13:00", platCommun: null, parJour: false, platParJour: {}, accompagnements: {} },
    boissons: {},
    note: "",
  };
}

export function platDuJour(c: CommandeCuisine, jour: string): string | null {
  return c.dejeuner.parJour && c.dejeuner.jours.length > 1 ? (c.dejeuner.platParJour[jour] ?? null) : c.dejeuner.platCommun;
}

// Jours de cuisinière facturés : union des jours petit-déjeuner et déjeuner (30 € / jour, quel
// que soit le nombre de repas ce jour-là). Petit-déjeuner offert (Villa Azur) : seuls les jours de
// déjeuner se paient.
export function joursFactures(c: CommandeCuisine, offert = false): number {
  const s = new Set<string>();
  if (c.petitDej.actif && !offert) c.petitDej.jours.forEach((j) => s.add(j));
  if (c.dejeuner.actif) c.dejeuner.jours.forEach((j) => s.add(j));
  return s.size;
}

// Un montant par jour de petit-déjeuner : les formules et leurs suppléments, en plus de la cuisinière.
export function montantsFormules(c: CommandeCuisine, offert = false): number[] {
  if (offert) return [];
  const parJour = c.petitDej.actif ? prixFormulesMad(c.petitDej.formules) + prixSupplementsMad(c.petitDej.supplements) : 0;
  return parJour > 0 ? c.petitDej.jours.map(() => parJour) : [];
}

// Il reste des courses à la charge du voyageur : le déjeuner ou des boissons.
const coursesACharge = (c: CommandeCuisine) => c.dejeuner.actif || Object.values(c.boissons).some((n) => n > 0);

export function erreurCommande(c: CommandeCuisine, t: Textes): string | null {
  if (!c.petitDej.actif && !c.dejeuner.actif) return t.manqueRepas;
  if (c.petitDej.actif && c.petitDej.jours.length === 0) return t.manqueJoursPd;
  if (c.petitDej.actif && personnesFormules(c.petitDej.formules) === 0) return t.manqueFormule;
  if (c.dejeuner.actif) {
    if (c.dejeuner.jours.length === 0) return t.manqueJoursDej;
    if (c.dejeuner.jours.some((j) => !platDuJour(c, j))) return t.manquePlat;
  }
  return null;
}

export type LigneCommande = { serviceKey: string; jour: string; heure: string; nbPersonnes: number; note: string };

// Une ligne par repas et par jour, la composition dans la note (toujours en français : c'est
// l'équipe qui la lit).
export function lignesCommande(c: CommandeCuisine, offert = false): LigneCommande[] {
  const nom = (liste: ArticleCarte[], key: string, n = 1) => {
    const a = liste.find((x) => x.key === key);
    return (n > 1 ? a?.pluriel : undefined) ?? a?.fr ?? key;
  };
  // Dans l'ordre de la carte (et non l'ordre des clics), pour que l'équipe lise toujours la même liste.
  const quantites = (liste: ArticleCarte[], q: Record<string, number>) =>
    Object.entries(q)
      .filter(([, n]) => n > 0)
      .sort(([a], [b]) => liste.findIndex((x) => x.key === a) - liste.findIndex((x) => x.key === b))
      .map(([k, n]) => `${n} ${nom(liste, k, n)}`)
      .join(", ");
  const courses = `Courses : ${c.courses === "moi" ? "faites par les voyageurs" : "par notre coursier (courses + livraison à leur charge)"}`;
  const boissons = quantites(CARTE_REPAS.boissons, c.boissons);
  const fin = [boissons ? `Boissons : ${boissons}` : "", c.note.trim() ? `Précision : ${c.note.trim()}` : ""].filter(Boolean);
  const lignes: LigneCommande[] = [];
  if (c.petitDej.actif) {
    const pd = texteFormules(c.petitDej.formules, c.petitDej.cafes, offert ? {} : c.petitDej.supplements, offert);
    for (const jour of c.petitDej.jours) lignes.push({ serviceKey: "cuisiniere-petit-dejeuner", jour, heure: c.petitDej.heure, nbPersonnes: personnesFormules(c.petitDej.formules), note: [`Courses : ${offert ? COURSES_PETIT_DEJ_OFFERT : "comprises dans la formule, par notre coursier"}`, `Petit-déjeuner : ${pd}`, ...fin].join(" | ") });
  }
  if (c.dejeuner.actif) {
    const acc = quantites(CARTE_REPAS.accompagnements, c.dejeuner.accompagnements);
    for (const jour of c.dejeuner.jours) {
      const plat = platDuJour(c, jour);
      lignes.push({ serviceKey: "cuisiniere-dejeuner", jour, heure: c.dejeuner.heure, nbPersonnes: c.nb, note: [courses, `Déjeuner : ${plat ? nom(CARTE_REPAS.platsPrincipaux, plat) : "plat à confirmer"}${acc ? ` · accompagnements ${acc}` : ""}`, ...fin].join(" | ") });
    }
  }
  return lignes.sort((a, b) => a.jour.localeCompare(b.jour) || a.heure.localeCompare(b.heure));
}

const T = {
  fr: {
    titre: "La cuisinière",
    inclus: "Incluse dans votre séjour",
    inclusTexte: "La cuisinière est comprise : vous ne payez que les courses.",
    prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / jour`,
    prixTexte: "pour tout le groupe, petit-déjeuner, déjeuner ou les deux.",
    coursesTitre: "Déjeuner et boissons : courses à votre charge",
    coursesTexte: "Deux possibilités, à vous de choisir :",
    coursesMoi: "Je fais mes courses",
    coursesMoiTexte: "Vous achetez les ingrédients, la cuisinière cuisine.",
    coursesCoursier: "Notre coursier s'en charge",
    coursesCoursierTexte: "Il fait les courses pour vous : vous réglez les courses et ses frais de livraison.",
    petitDej: "Petit-déjeuner",
    dejeuner: "Déjeuner",
    jours: "Quels jours ?",
    heure: "À quelle heure ?",
    tousLesJours: "Tout le séjour",
    personnes: "Personnes",
    composer: "Choisissez votre formule",
    composerTexte: "Prix par personne et par jour, courses comprises. Vous pouvez en mélanger plusieurs.",
    cafes: "Combien de cafés ?",
    cafesTexte: (the: number, cafe: number) => `Thé : ${the} · Café : ${cafe}`,
    manqueFormule: "Choisissez une formule de petit-déjeuner.",
    supplements: "Suppléments",
    supplementsTexte: `${PRIX_SUPPLEMENT_MAD} MAD la portion, par jour, en plus de la formule.`,
    photos: "Photos d'illustration :",
    plat: "Plat principal",
    platTexte: "Un seul plat par jour, servi avec une entrée.",
    memePlat: "Le même chaque jour",
    platParJour: "Un plat différent par jour",
    choisirPlat: "Choisir le plat…",
    accomp: "Accompagnements",
    accompTexte: (nb: number) => `Un par personne : ${nb} à choisir.`,
    boissons: "Boissons",
    boissonsTexte: "À votre convenance, pour tout le séjour.",
    note: "Une précision ? Allergies, enfants, régime… (facultatif)",
    composerBtn: "Composer mes repas",
    ajouter: "Ajouter à ma demande",
    ajoute: "Ajouté à votre demande",
    modifier: "Modifier",
    retirer: "Retirer",
    manqueRepas: "Choisissez au moins un repas.",
    manqueJoursPd: "Choisissez les jours du petit-déjeuner.",
    manqueJoursDej: "Choisissez les jours du déjeuner.",
    manquePlat: "Choisissez le plat principal de chaque jour de déjeuner.",
    resume: (c: CommandeCuisine) =>
      [c.petitDej.actif ? `Petit-déj ${c.petitDej.jours.length} j à ${c.petitDej.heure}` : "", c.dejeuner.actif ? `Déjeuner ${c.dejeuner.jours.length} j à ${c.dejeuner.heure}` : ""].filter(Boolean).join(" · ") + ` · ${c.nb} pers.`,
  },
  en: {
    titre: "The cook",
    inclus: "Included in your stay",
    inclusTexte: "The cook is included: you only pay for the groceries.",
    prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / day`,
    prixTexte: "for the whole group, breakfast, lunch or both.",
    coursesTitre: "Lunch and drinks: groceries at your expense",
    coursesTexte: "Two options, your choice:",
    coursesMoi: "I do the shopping",
    coursesMoiTexte: "You buy the ingredients, the cook cooks.",
    coursesCoursier: "Our courier does it",
    coursesCoursierTexte: "He shops for you: you pay for the groceries and his delivery fee.",
    petitDej: "Breakfast",
    dejeuner: "Lunch",
    jours: "Which days?",
    heure: "What time?",
    tousLesJours: "Whole stay",
    personnes: "Guests",
    composer: "Choose your breakfast",
    composerTexte: "Price per guest and per day, groceries included. You can mix several.",
    cafes: "How many coffees?",
    cafesTexte: (the: number, cafe: number) => `Tea: ${the} · Coffee: ${cafe}`,
    manqueFormule: "Choose a breakfast option.",
    supplements: "Extras",
    supplementsTexte: `${PRIX_SUPPLEMENT_MAD} MAD per portion and per day, on top of your breakfast.`,
    photos: "Photos for illustration:",
    plat: "Main dish",
    platTexte: "One dish per day, served with a starter.",
    memePlat: "Same dish every day",
    platParJour: "A different dish each day",
    choisirPlat: "Choose the dish…",
    accomp: "Sides",
    accompTexte: (nb: number) => `One per guest: ${nb} to choose.`,
    boissons: "Drinks",
    boissonsTexte: "As you like, for the whole stay.",
    note: "Anything to add? Allergies, children, diet… (optional)",
    composerBtn: "Plan my meals",
    ajouter: "Add to my request",
    ajoute: "Added to your request",
    modifier: "Edit",
    retirer: "Remove",
    manqueRepas: "Choose at least one meal.",
    manqueJoursPd: "Choose the breakfast days.",
    manqueJoursDej: "Choose the lunch days.",
    manquePlat: "Choose the main dish for each lunch day.",
    resume: (c: CommandeCuisine) =>
      [c.petitDej.actif ? `Breakfast ${c.petitDej.jours.length} d at ${c.petitDej.heure}` : "", c.dejeuner.actif ? `Lunch ${c.dejeuner.jours.length} d at ${c.dejeuner.heure}` : ""].filter(Boolean).join(" · ") + ` · ${c.nb} guests`,
  },
  es: CUISINE_ES,
  de: CUISINE_DE,
  it: CUISINE_IT,
  pt: CUISINE_PT,
};
type Textes = (typeof T)["fr"];

function jourCourt(iso: string, langue: Langue): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(LOCALE[langue], { weekday: "short", day: "numeric", timeZone: "UTC" });
}

function Stepper({ valeur, onChange, max }: { valeur: number; onChange: (n: number) => void; max?: number }) {
  return (
    <span className="inline-flex items-center rounded-full border border-neutral-300 bg-white">
      <button type="button" onClick={() => onChange(Math.max(0, valeur - 1))} className="flex h-9 w-9 items-center justify-center" aria-label="-">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className={cn("w-7 text-center text-sm tabular-nums", valeur > 0 && "font-semibold")}>{valeur}</span>
      <button type="button" onClick={() => onChange(Math.min(max ?? 30, valeur + 1))} disabled={max !== undefined && valeur >= max} className="flex h-9 w-9 items-center justify-center disabled:opacity-30" aria-label="+">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

// Toute la carte des repas suit le même dessin (Kamel, 2026-12-18 : « il faut que ça reste
// cohérent ») : des listes en pleine largeur dans leur carte, un bandeau gris par rubrique, et sur
// chaque ligne l'icône, le nom, puis le compteur ou le rond de choix à droite.
const LISTE = "divide-y divide-neutral-200 border-t border-neutral-200";

function Bandeau({ titre, sous, droite }: { titre: string; sous?: string; droite?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 bg-neutral-50 px-4 py-2">
      <div className="min-w-0">
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-700">{titre}</p>
        {sous ? <p className="mt-0.5 text-xs text-neutral-500">{sous}</p> : null}
      </div>
      {droite}
    </header>
  );
}

const teinteIcone = (actif: boolean) => (actif ? "text-neutral-900" : "text-neutral-400");

// Une ligne « article + quantité », avec sa ligne d'explication si l'article en a une (msemen,
// baghrir, harcha, zaalouk…).
function LigneQuantite({ article, valeur, onChange, langue, max }: { article: ArticleCarte; valeur: number; onChange: (n: number) => void; langue: Langue; max?: number }) {
  const compteur = <Stepper valeur={valeur} onChange={onChange} max={max} />;
  if (!article.detail) {
    return (
      <li className="flex items-center gap-3 px-4 py-2">
        <IconeCarteRepas cle={article.key} className={cn("h-6 w-6 shrink-0", teinteIcone(valeur > 0))} />
        <span className={cn("min-w-0 flex-1 py-1.5 text-sm leading-snug", valeur > 0 && "font-medium")}>{tr(article, langue)}</span>
        {compteur}
      </li>
    );
  }
  // Avec explication : le compteur flotte à droite et le texte l'habille. Sur téléphone la colonne
  // de texte est étroite ; l'explication passe ainsi sous le compteur quand elle est longue, sans
  // jamais le chevaucher, quelle que soit la langue.
  return (
    <li className="relative flow-root py-2.5 pl-13 pr-4">
      <IconeCarteRepas cle={article.key} className={cn("absolute left-4 top-[1.0625rem] h-6 w-6", teinteIcone(valeur > 0))} />
      <span className="float-right ml-3">{compteur}</span>
      <span className={cn("block text-sm leading-snug", valeur > 0 && "font-medium")}>{tr(article, langue)}</span>
      <span className="mt-0.5 block text-xs leading-snug text-neutral-500">{tr(article.detail, langue)}</span>
    </li>
  );
}

function ListeQuantites({ articles, valeurs, onChange, langue, maxTotal }: { articles: ArticleCarte[]; valeurs: Record<string, number>; onChange: (v: Record<string, number>) => void; langue: Langue; maxTotal?: number }) {
  const total = Object.values(valeurs).reduce((s, n) => s + n, 0);
  return (
    <ul className={LISTE}>
      {articles.map((a) => {
        const v = valeurs[a.key] ?? 0;
        return <LigneQuantite key={a.key} article={a} valeur={v} onChange={(n) => onChange({ ...valeurs, [a.key]: n })} langue={langue} max={maxTotal !== undefined ? v + Math.max(0, maxTotal - total) : undefined} />;
      })}
    </ul>
  );
}

const enEuros = (mad: number) => (mad / TAUX_MAD_PAR_EUR).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

// Les quatre formules (Kamel, 2026-12-22). Toucher une formule la donne à tout le groupe ; le
// compteur sert aux groupes mélangés (4 Marocaine, 2 Express).
function ListeFormules({ formules, cafes, supplements, nb, onChange, onSupplements, langue, t, offert }: { offert: boolean; formules: ChoixFormules; cafes: number; supplements: ChoixSupplements; nb: number; onChange: (f: ChoixFormules, cafes: number) => void; onSupplements: (s: ChoixSupplements) => void; langue: Langue; t: Textes }) {
  const chaudes = boissonsChaudes(formules);
  const changer = (f: ChoixFormules) => onChange(f, Math.min(cafes, boissonsChaudes(f)));
  // Déjà choisie : on la retire. Il reste des personnes sans formule : elles prennent celle-ci. Tout
  // le monde en a déjà une : celle-ci remplace.
  function choisir(key: CleFormule) {
    if ((formules[key] ?? 0) > 0) return changer({ ...formules, [key]: 0 });
    const reste = nb - personnesFormules(formules);
    changer(reste > 0 ? { ...formules, [key]: reste } : { [key]: nb });
  }
  return (
    <div className="-mx-4 -mb-4 border-t border-neutral-200 bg-white">
      <ul className="divide-y divide-neutral-200">
        {FORMULES_PETIT_DEJ.map((f) => {
          const n = formules[f.key] ?? 0;
          return (
            <li key={f.key} className={cn("px-4 py-4", n > 0 && "bg-neutral-50")}>
              <button type="button" aria-pressed={n > 0} onClick={() => choisir(f.key)} className="block w-full text-left">
                <span className={cn("relative block overflow-hidden rounded-xl", n > 0 && "ring-2 ring-neutral-900")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- photo locale déjà compressée, sans transformation Vercel */}
                  <img src={f.photo} alt="" loading="lazy" className="block h-44 w-full object-cover" />
                  {n > 0 ? (
                    <span className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-neutral-900 text-white">
                      <Check className="h-4 w-4" />
                    </span>
                  ) : null}
                </span>
                <span className="mt-3 flex items-baseline justify-between gap-3">
                  <span className="text-[1.0625rem] font-semibold tracking-tight">{tr(f, langue)}</span>
                  <span className="shrink-0 whitespace-nowrap text-right tabular-nums">
                    {offert ? (
                      <span className="text-[1.0625rem] font-semibold text-emerald-800">{TXT_PETIT_DEJ_OFFERT[langue].offert}</span>
                    ) : (
                      <>
                        <span className="text-[1.0625rem] font-semibold">{f.mad} MAD</span>
                        <span className="ml-1.5 text-xs text-neutral-500">≈ {enEuros(f.mad)} €</span>
                      </>
                    )}
                  </span>
                </span>
                <span className="mt-1 block text-[0.8125rem] leading-relaxed text-neutral-600">{f.articles.map((a) => tr(a, langue)).join(" · ")}</span>
              </button>
              {n > 0 ? (
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-neutral-600">{t.personnes}</span>
                  <Stepper valeur={n} onChange={(v) => changer({ ...formules, [f.key]: v })} max={30 - personnesFormules(formules) + n} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {chaudes > 0 ? (
        <div className="flex items-center justify-between gap-3 border-t border-neutral-200 px-4 py-3">
          <span className="min-w-0">
            <span className="block text-sm font-medium">{t.cafes}</span>
            <span className="block text-xs text-neutral-500">{t.cafesTexte(chaudes - cafes, cafes)}</span>
          </span>
          <Stepper valeur={cafes} onChange={(v) => onChange(formules, v)} max={chaudes} />
        </div>
      ) : null}
      {personnesFormules(formules) > 0 && !offert ? (
        <section className="border-t border-neutral-200">
          <Bandeau titre={t.supplements} sous={t.supplementsTexte} />
          <ListeQuantites articles={SUPPLEMENTS_PETIT_DEJ} valeurs={supplements} onChange={onSupplements} langue={langue} />
        </section>
      ) : null}
      <p className="border-t border-neutral-200 px-4 py-2.5 text-[0.625rem] leading-snug text-neutral-400">
        {t.photos} {CREDITS_FORMULES}
      </p>
    </div>
  );
}

function Etiquette({ children, sous }: { children: React.ReactNode; sous?: string }) {
  return (
    <div>
      <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{children}</p>
      {sous ? <p className="mt-0.5 text-xs text-neutral-500">{sous}</p> : null}
    </div>
  );
}

function Puces({ options, valeur, onChange, rendu }: { options: string[]; valeur: string | string[]; onChange: (v: string) => void; rendu?: (v: string) => string }) {
  return (
    <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {options.map((o) => {
        const sel = Array.isArray(valeur) ? valeur.includes(o) : valeur === o;
        return (
          <button key={o} type="button" onClick={() => onChange(o)} className={cn("h-9 shrink-0 rounded-full border px-3.5 text-xs capitalize", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
            {rendu ? rendu(o) : o}
          </button>
        );
      })}
    </div>
  );
}

// Bloc « jours + heure » d'un repas, avec sa case pour l'activer ou non.
function BlocRepas({ titre, repas, jours, heures, langue, t, onChange, children }: { titre: string; repas: RepasChoix; jours: string[]; heures: string[]; langue: Langue; t: Textes; onChange: (r: RepasChoix) => void; children?: React.ReactNode }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border", repas.actif ? "border-neutral-900 bg-white" : "border-neutral-200 bg-white/60")}>
      <button type="button" onClick={() => onChange({ ...repas, actif: !repas.actif })} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center border", repas.actif ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-400")}>{repas.actif ? <Check className="h-3.5 w-3.5" /> : null}</span>
        <span className="text-base font-semibold">{titre}</span>
        {repas.actif && repas.jours.length > 0 ? (
          <span className="ml-auto text-xs text-neutral-500">
            {repas.jours.length} j · {repas.heure}
          </span>
        ) : null}
      </button>
      {repas.actif ? (
        <div className="space-y-4 border-t border-neutral-200 px-4 py-4">
          <div>
            <div className="flex items-center justify-between">
              <Etiquette>{t.jours}</Etiquette>
              <button type="button" onClick={() => onChange({ ...repas, jours: [...jours] })} className="text-[0.6875rem] font-medium underline underline-offset-4">
                {t.tousLesJours}
              </button>
            </div>
            <Puces options={jours} valeur={repas.jours} onChange={(j) => onChange({ ...repas, jours: repas.jours.includes(j) ? repas.jours.filter((x) => x !== j) : [...repas.jours, j].sort() })} rendu={(j) => jourCourt(j, langue)} />
          </div>
          <div>
            <Etiquette>{t.heure}</Etiquette>
            <Puces options={heures} valeur={repas.heure} onChange={(h) => onChange({ ...repas, heure: h })} />
          </div>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function CarteCuisiniere({
  jours,
  langue,
  nbDefaut,
  inclus,
  petitDejOffert = false,
  typeVilla,
  commande,
  onChange,
}: {
  jours: string[];
  langue: Langue;
  nbDefaut: number;
  inclus: boolean;
  // Petit-déjeuner offert par Moderna (Villa Azur) : ni formule ni cuisinière à payer ce repas-là.
  petitDejOffert?: boolean;
  typeVilla: TypeVillaCuisine;
  commande: CommandeCuisine | null; // commande ajoutée à la demande
  onChange: (c: CommandeCuisine | null) => void;
}) {
  const t = T[langue];
  const tt = TARIFS_TEXTES[langue];
  const [ouvert, setOuvert] = useState(false);
  const [b, setB] = useState<CommandeCuisine>(() => commande ?? commandeVide(nbDefaut, jours));
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (patch: Partial<CommandeCuisine>) => setB((x) => ({ ...x, ...patch }));
  const nbJoursCuisine = inclus ? 0 : joursFactures(b, petitDejOffert);
  const formulesParJour = montantsFormules(b, petitDejOffert);
  const montants = [...Array<number>(nbJoursCuisine).fill(TARIF_CUISINIERE_JOUR_MAD), ...formulesParJour];
  const nbAccomp = Object.values(b.dejeuner.accompagnements).reduce((s, n) => s + n, 0);

  // Une seule formule prise par tout le groupe : elle suit le nombre de personnes.
  function changerNb(n: number) {
    const nb = Math.max(1, n);
    const prises = FORMULES_PETIT_DEJ.filter((f) => (b.petitDej.formules[f.key] ?? 0) > 0);
    const suit = prises.length === 1 && b.petitDej.formules[prises[0].key] === b.nb;
    const formules = suit ? { [prises[0].key]: nb } : b.petitDej.formules;
    maj({ nb, petitDej: { ...b.petitDej, formules, cafes: Math.min(b.petitDej.cafes, boissonsChaudes(formules)) } });
  }

  function valider() {
    const e = erreurCommande(b, t);
    if (e) return setErreur(e);
    setErreur(null);
    onChange(b);
    setOuvert(false);
  }

  const selectPlat = (valeur: string | null, onSel: (v: string) => void) => (
    <select value={valeur ?? ""} onChange={(e) => onSel(e.target.value)} className={cn("h-10 w-full border bg-white px-2 text-sm", valeur ? "border-neutral-900" : "border-neutral-300")}>
      <option value="">{t.choisirPlat}</option>
      {CARTE_REPAS.platsPrincipaux.map((p) => (
        <option key={p.key} value={p.key}>
          {tr(p, langue)}
        </option>
      ))}
    </select>
  );

  return (
    <section className="mx-5 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <header className="p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-[1.1875rem] font-semibold tracking-tight">{t.titre}</h2>
          {inclus ? <span className="rounded-full bg-emerald-100 px-3 py-1 text-[0.8125rem] font-semibold text-emerald-800">{tt.inclus}</span> : <Prix mad={TARIF_CUISINIERE_JOUR_MAD} unite={petitDejOffert ? TXT_PETIT_DEJ_OFFERT[langue].dejeuner : tt.parJour} droite />}
        </div>
        <ul className="mt-4 space-y-2 text-[0.8125rem] leading-snug">
          <li className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            {tt.repas}
          </li>
          <li className="flex items-start gap-2 font-semibold text-amber-900">
            <ShoppingBasket className="mt-0.5 h-4 w-4 shrink-0" />
            {petitDejOffert ? TXT_PETIT_DEJ_OFFERT[langue].ligne : tt.coursesNonComprises}
          </li>
        </ul>
        <p className="mt-3 rounded-xl bg-neutral-100 px-3 py-2.5 text-[0.75rem] leading-snug text-neutral-700">{TXT_ANNULATION[langue].regle}</p>
        {typeVilla ? <p className="mt-3 border-t border-neutral-100 pt-3 text-xs text-neutral-500">{tr(CARTE_REPAS.capacite[typeVilla], langue)}</p> : null}
      </header>

      {commande && !ouvert ? (
        <div className="flex items-center gap-3 bg-neutral-900 px-5 py-3.5 text-white">
          <Check className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[0.6875rem] font-semibold uppercase tracking-[0.14em]">{t.ajoute}</span>
            <span className="block truncate text-xs text-neutral-300">{t.resume(commande)}</span>
          </span>
          <button type="button" onClick={() => setOuvert(true)} className="text-[0.6875rem] font-medium uppercase tracking-[0.14em] underline underline-offset-4">
            {t.modifier}
          </button>
          <button type="button" onClick={() => onChange(null)} className="text-neutral-400" aria-label={t.retirer}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {!commande && !ouvert ? (
        <button type="button" onClick={() => setOuvert(true)} className="mx-5 mb-5 flex h-12 w-[calc(100%-2.5rem)] items-center justify-center gap-2 rounded-full bg-neutral-900 text-[0.875rem] font-semibold text-white">
          <Plus className="h-4 w-4" />
          {t.composerBtn}
        </button>
      ) : null}

      {ouvert ? (
        <div className="space-y-4 border-t border-neutral-200 bg-neutral-50 px-4 py-5">
          <div className="flex items-center justify-between px-1">
            <Etiquette>{t.personnes}</Etiquette>
            <Stepper valeur={b.nb} onChange={changerNb} />
          </div>

          <BlocRepas titre={t.petitDej} repas={b.petitDej} jours={jours} heures={HEURES_PETIT_DEJ} langue={langue} t={t} onChange={(r) => maj({ petitDej: { ...b.petitDej, ...r } })}>
            <div>
              <Etiquette sous={petitDejOffert ? TXT_PETIT_DEJ_OFFERT[langue].composer : t.composerTexte}>{t.composer}</Etiquette>
              <div className="mt-2">
                <ListeFormules offert={petitDejOffert} formules={b.petitDej.formules} cafes={b.petitDej.cafes} supplements={b.petitDej.supplements} onSupplements={(supplements) => maj({ petitDej: { ...b.petitDej, supplements } })} nb={b.nb} onChange={(formules, cafes) => maj({ petitDej: { ...b.petitDej, formules, cafes } })} langue={langue} t={t} />
              </div>
            </div>
          </BlocRepas>

          <BlocRepas titre={t.dejeuner} repas={b.dejeuner} jours={jours} heures={HEURES_DEJEUNER} langue={langue} t={t} onChange={(r) => maj({ dejeuner: { ...b.dejeuner, ...r } })}>
            <div className="-mx-4 -mb-4 divide-y divide-neutral-200 border-t border-neutral-200 bg-white">
              <section>
                <Bandeau titre={t.plat} sous={t.platTexte} />
                {b.dejeuner.jours.length > 1 ? (
                  <div className="grid grid-cols-2 gap-1.5 border-t border-neutral-200 px-4 py-3">
                    {[false, true].map((parJour) => (
                      <button key={String(parJour)} type="button" onClick={() => maj({ dejeuner: { ...b.dejeuner, parJour } })} className={cn("h-9 border text-xs", b.dejeuner.parJour === parJour ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                        {parJour ? t.platParJour : t.memePlat}
                      </button>
                    ))}
                  </div>
                ) : null}
                {b.dejeuner.parJour && b.dejeuner.jours.length > 1 ? (
                  <div className="space-y-1.5 border-t border-neutral-200 px-4 py-3">
                    {b.dejeuner.jours.map((j) => {
                      const plat = b.dejeuner.platParJour[j] ?? null;
                      return (
                        <div key={j} className="flex items-center gap-2">
                          <span className="w-14 shrink-0 text-xs capitalize text-neutral-600">{jourCourt(j, langue)}</span>
                          {plat ? <IconeCarteRepas cle={plat} className="h-6 w-6 shrink-0 text-neutral-900" /> : <span className="h-6 w-6 shrink-0" />}
                          {selectPlat(plat, (v) => maj({ dejeuner: { ...b.dejeuner, platParJour: { ...b.dejeuner.platParJour, [j]: v } } }))}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <ul className={LISTE}>
                    {CARTE_REPAS.platsPrincipaux.map((p) => {
                      const sel = b.dejeuner.platCommun === p.key;
                      return (
                        <li key={p.key}>
                          <button type="button" onClick={() => maj({ dejeuner: { ...b.dejeuner, platCommun: p.key } })} aria-pressed={sel} className="flex min-h-[3.375rem] w-full items-center gap-3 px-4 py-2 text-left">
                            <IconeCarteRepas cle={p.key} className={cn("h-6 w-6 shrink-0", teinteIcone(sel))} />
                            <span className={cn("min-w-0 flex-1 text-sm leading-snug", sel && "font-medium")}>{tr(p, langue)}</span>
                            <span className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-400")}>{sel ? <Check className="h-3.5 w-3.5" /> : null}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
              <section>
                <Bandeau
                  titre={t.accomp}
                  sous={t.accompTexte(b.nb)}
                  droite={
                    <span className={cn("shrink-0 text-xs tabular-nums", nbAccomp === b.nb ? "text-emerald-700" : "text-neutral-500")}>
                      {nbAccomp}/{b.nb}
                    </span>
                  }
                />
                <ListeQuantites articles={CARTE_REPAS.accompagnements} valeurs={b.dejeuner.accompagnements} onChange={(v) => maj({ dejeuner: { ...b.dejeuner, accompagnements: v } })} langue={langue} maxTotal={b.nb} />
              </section>
            </div>
          </BlocRepas>

          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <Bandeau titre={t.boissons} sous={t.boissonsTexte} />
            <ListeQuantites articles={CARTE_REPAS.boissons} valeurs={b.boissons} onChange={(v) => maj({ boissons: v })} langue={langue} />
          </div>

          {coursesACharge(b) ? (
            <div className="rounded-2xl bg-amber-50 p-4">
              <p className="flex items-center gap-2 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-amber-900">
                <ShoppingBasket className="h-4 w-4" />
                {t.coursesTitre}
              </p>
              <p className="mt-1 text-[0.8125rem] text-amber-900/80">{t.coursesTexte}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(["moi", "coursier"] as Courses[]).map((c) => {
                  const sel = b.courses === c;
                  return (
                    <button key={c} type="button" onClick={() => maj({ courses: c })} className={cn("rounded-xl border px-3 py-2.5 text-left", sel ? "border-neutral-900 bg-white" : "border-amber-200 bg-white/60")}>
                      <span className="flex items-center gap-1.5 text-[0.75rem] font-semibold">
                        <span className={cn("inline-flex h-4 w-4 items-center justify-center rounded-full border", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-400")}>{sel ? <Check className="h-3 w-3" /> : null}</span>
                        {c === "moi" ? t.coursesMoi : t.coursesCoursier}
                      </span>
                      <span className="mt-1 block text-[0.6875rem] leading-snug text-neutral-600">{c === "moi" ? t.coursesMoiTexte : t.coursesCoursierTexte}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <input value={b.note} onChange={(e) => maj({ note: e.target.value })} maxLength={300} placeholder={t.note} className="h-10 w-full border border-neutral-300 bg-white px-3 text-sm placeholder:text-neutral-400" />

          {erreur ? <p className="text-sm text-red-700">{erreur}</p> : null}
          {montants.length > 0 ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-900 bg-white px-4 py-3">
              <span className="min-w-0 text-[0.875rem] font-semibold">
                {tt.total}
                {nbJoursCuisine > 0 ? <span className="block text-[0.75rem] font-normal text-neutral-500">{t.titre} : {nbJoursCuisine} × {TARIF_CUISINIERE_JOUR_MAD} MAD</span> : null}
                {formulesParJour.length > 0 ? <span className="block text-[0.75rem] font-normal text-neutral-500">{t.petitDej} : {formulesParJour.length} × {formulesParJour[0]} MAD</span> : null}
              </span>
              <Prix mad={montants.reduce((x, m) => x + m, 0)} eur={montants.reduce((x, m) => x + eurDepuisMad(m), 0)} droite />
            </div>
          ) : null}
          <button type="button" onClick={valider} className="h-12 w-full rounded-full bg-neutral-900 text-[0.875rem] font-semibold text-white">
            {t.ajouter}
          </button>
        </div>
      ) : null}
    </section>
  );
}
