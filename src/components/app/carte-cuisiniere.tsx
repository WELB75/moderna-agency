"use client";

import { useState } from "react";
import { Check, ChevronDown, Minus, Plus, ShoppingBasket, X } from "lucide-react";
import { CARTE_REPAS, TARIF_CUISINIERE_JOUR_MAD, type ArticleCarte } from "@/lib/services-catalogue";
import { cn } from "@/lib/utils";

// La cuisinière, dans l'espace voyageur (Kamel, 2026-12-05) :
// - pas de prix quand elle est incluse dans le loyer (ex. Villa 16), sinon 300 MAD / jour pour tout
//   le groupe, quel que soit le choix ;
// - le voyageur choisit petit-déjeuner, déjeuner ou les deux, puis ses jours ;
// - il compose : quantités au petit-déjeuner (3 msemen, 2 baghrir, 5 jus d'orange…), UN seul plat
//   principal, un accompagnement par personne, boissons libres ;
// - les courses sont à sa charge, bien en évidence : il les fait lui-même, ou notre coursier s'en
//   charge et il règle les courses + la livraison.
// Le résultat est une commande (CommandeCuisine) que la carte transforme en une demande par jour,
// la composition écrite dans la note pour l'équipe.

export type Repas = "petit-dejeuner" | "dejeuner" | "les-deux";
export type Courses = "moi" | "coursier";
export type CommandeCuisine = {
  repas: Repas;
  jours: string[];
  nb: number;
  courses: Courses;
  petitDej: Record<string, number>;
  plat: string | null;
  accompagnements: Record<string, number>;
  boissons: Record<string, number>;
  note: string;
};

export function commandeVide(nb: number, jours: string[]): CommandeCuisine {
  return { repas: "les-deux", jours: jours.length === 1 ? [jours[0]] : [], nb, courses: "coursier", petitDej: {}, plat: null, accompagnements: {}, boissons: {}, note: "" };
}

export function commandePrete(c: CommandeCuisine): boolean {
  if (c.jours.length === 0) return false;
  const aDejeuner = c.repas !== "petit-dejeuner";
  return !aDejeuner || Boolean(c.plat);
}

export function cleServiceCuisine(repas: Repas): string {
  return repas === "petit-dejeuner" ? "cuisiniere-petit-dejeuner" : repas === "dejeuner" ? "cuisiniere-dejeuner" : "cuisiniere-complet";
}

// Texte de la commande pour l'équipe (toujours en français, c'est elle qui le lit).
export function texteCommande(c: CommandeCuisine): string {
  const nom = (liste: ArticleCarte[], key: string) => liste.find((a) => a.key === key)?.fr ?? key;
  const quantites = (liste: ArticleCarte[], q: Record<string, number>) =>
    Object.entries(q)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `${n} ${nom(liste, k)}`)
      .join(", ");
  const parts: string[] = [];
  parts.push(`Courses : ${c.courses === "moi" ? "faites par les voyageurs" : "par notre coursier (courses + livraison à leur charge)"}`);
  if (c.repas !== "dejeuner") {
    const pd = quantites(CARTE_REPAS.petitDejeuner, c.petitDej);
    parts.push(`Petit-déjeuner : ${pd || "au choix de la cuisinière"}`);
  }
  if (c.repas !== "petit-dejeuner") {
    const acc = quantites(CARTE_REPAS.accompagnements, c.accompagnements);
    parts.push(`Déjeuner : ${c.plat ? nom(CARTE_REPAS.platsPrincipaux, c.plat) : "plat à confirmer"}${acc ? ` · accompagnements ${acc}` : ""}`);
  }
  const b = quantites(CARTE_REPAS.boissons, c.boissons);
  if (b) parts.push(`Boissons : ${b}`);
  if (c.note.trim()) parts.push(`Précision : ${c.note.trim()}`);
  return parts.join(" | ");
}

const T = {
  fr: {
    titre: "La cuisinière",
    inclus: "Incluse dans votre séjour",
    inclusTexte: "La cuisinière est comprise : vous ne payez que les courses.",
    prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / jour`,
    prixTexte: "pour tout le groupe, petit-déjeuner, déjeuner ou les deux.",
    coursesTitre: "Les courses sont à votre charge",
    coursesTexte: "Deux possibilités, à vous de choisir :",
    coursesMoi: "Je fais mes courses",
    coursesMoiTexte: "Vous achetez les ingrédients, la cuisinière cuisine.",
    coursesCoursier: "Notre coursier s'en charge",
    coursesCoursierTexte: "Il fait les courses pour vous : vous réglez les courses et ses frais de livraison.",
    quoi: "Quels repas ?",
    repas: { "petit-dejeuner": "Petit-déjeuner", dejeuner: "Déjeuner", "les-deux": "Les deux" } as Record<Repas, string>,
    jours: "Quels jours ?",
    tousLesJours: "Tout le séjour",
    personnes: "Personnes",
    composer: "Composez votre petit-déjeuner",
    composerTexte: "Indiquez les quantités par jour, par exemple 3 msemen, 2 baghrir, 2 thés à la menthe, 5 jus d'orange.",
    plat: "Plat principal",
    platTexte: "Un seul plat par jour, servi avec une entrée.",
    accomp: "Accompagnements",
    accompTexte: (nb: number) => `Un par personne : ${nb} à choisir.`,
    boissons: "Boissons",
    boissonsTexte: "À votre convenance.",
    note: "Une précision ? Allergies, enfants, horaires… (facultatif)",
    composerBtn: "Composer mes repas",
    ajouter: "Ajouter à ma demande",
    ajoute: "Ajouté à votre demande",
    modifier: "Modifier",
    retirer: "Retirer",
    manquePlat: "Choisissez votre plat principal.",
    manqueJours: "Choisissez au moins un jour.",
    capacite: "Capacité des villas",
    resume: (c: CommandeCuisine) => `${T.fr.repas[c.repas]} · ${c.jours.length} jour${c.jours.length > 1 ? "s" : ""} · ${c.nb} pers.`,
  },
  en: {
    titre: "The cook",
    inclus: "Included in your stay",
    inclusTexte: "The cook is included: you only pay for the groceries.",
    prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / day`,
    prixTexte: "for the whole group, breakfast, lunch or both.",
    coursesTitre: "Groceries are at your expense",
    coursesTexte: "Two options, your choice:",
    coursesMoi: "I do the shopping",
    coursesMoiTexte: "You buy the ingredients, the cook cooks.",
    coursesCoursier: "Our courier does it",
    coursesCoursierTexte: "He shops for you: you pay for the groceries and his delivery fee.",
    quoi: "Which meals?",
    repas: { "petit-dejeuner": "Breakfast", dejeuner: "Lunch", "les-deux": "Both" } as Record<Repas, string>,
    jours: "Which days?",
    tousLesJours: "Whole stay",
    personnes: "Guests",
    composer: "Compose your breakfast",
    composerTexte: "Quantities per day, for example 3 msemen, 2 baghrir, 2 mint teas, 5 orange juices.",
    plat: "Main dish",
    platTexte: "One dish per day, served with a starter.",
    accomp: "Sides",
    accompTexte: (nb: number) => `One per guest: ${nb} to choose.`,
    boissons: "Drinks",
    boissonsTexte: "As you like.",
    note: "Anything to add? Allergies, children, timing… (optional)",
    composerBtn: "Plan my meals",
    ajouter: "Add to my request",
    ajoute: "Added to your request",
    modifier: "Edit",
    retirer: "Remove",
    manquePlat: "Choose your main dish.",
    manqueJours: "Choose at least one day.",
    capacite: "Villa capacity",
    resume: (c: CommandeCuisine) => `${T.en.repas[c.repas]} · ${c.jours.length} day${c.jours.length > 1 ? "s" : ""} · ${c.nb} guests`,
  },
};

function jourCourt(iso: string, langue: "fr" | "en"): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(langue === "fr" ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });
}

function Stepper({ valeur, onChange, max }: { valeur: number; onChange: (n: number) => void; max?: number }) {
  return (
    <span className="inline-flex items-center border border-neutral-300 bg-white">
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

function ListeQuantites({ articles, valeurs, onChange, langue, maxTotal }: { articles: ArticleCarte[]; valeurs: Record<string, number>; onChange: (v: Record<string, number>) => void; langue: "fr" | "en"; maxTotal?: number }) {
  const total = Object.values(valeurs).reduce((s, n) => s + n, 0);
  return (
    <ul className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
      {articles.map((a) => {
        const v = valeurs[a.key] ?? 0;
        return (
          <li key={a.key} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className={cn("text-sm", v > 0 && "font-medium")}>{a[langue]}</span>
            <Stepper valeur={v} onChange={(n) => onChange({ ...valeurs, [a.key]: n })} max={maxTotal !== undefined ? v + Math.max(0, maxTotal - total) : undefined} />
          </li>
        );
      })}
    </ul>
  );
}

function Etiquette({ children, sous }: { children: React.ReactNode; sous?: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{children}</p>
      {sous ? <p className="mt-0.5 text-xs text-neutral-500">{sous}</p> : null}
    </div>
  );
}

export function CarteCuisiniere({
  jours,
  langue,
  nbDefaut,
  inclus,
  commande,
  onChange,
}: {
  jours: string[];
  langue: "fr" | "en";
  nbDefaut: number;
  inclus: boolean;
  commande: CommandeCuisine | null; // commande ajoutée à la demande
  onChange: (c: CommandeCuisine | null) => void;
}) {
  const t = T[langue];
  const [ouvert, setOuvert] = useState(false);
  const [brouillon, setBrouillon] = useState<CommandeCuisine>(() => commande ?? commandeVide(nbDefaut, jours));
  const [erreur, setErreur] = useState<string | null>(null);
  const [capaciteOuverte, setCapaciteOuverte] = useState(false);
  const maj = (patch: Partial<CommandeCuisine>) => setBrouillon((b) => ({ ...b, ...patch }));
  const aPetitDej = brouillon.repas !== "dejeuner";
  const aDejeuner = brouillon.repas !== "petit-dejeuner";
  const nbAccomp = Object.values(brouillon.accompagnements).reduce((s, n) => s + n, 0);

  function valider() {
    if (brouillon.jours.length === 0) return setErreur(t.manqueJours);
    if (aDejeuner && !brouillon.plat) return setErreur(t.manquePlat);
    setErreur(null);
    onChange(brouillon);
    setOuvert(false);
  }

  return (
    <section className="mx-6 border border-neutral-900">
      <header className="px-5 pb-4 pt-5">
        <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-neutral-500">{t.titre}</p>
        {inclus ? (
          <>
            <p className="mt-1 text-xl font-semibold tracking-tight leading-tight text-emerald-800">{t.inclus}</p>
            <p className="mt-1 text-[13px] text-neutral-600">{t.inclusTexte}</p>
          </>
        ) : (
          <>
            <p className="mt-1 text-xl font-semibold tracking-tight leading-tight">{t.prix}</p>
            <p className="mt-1 text-[13px] text-neutral-600">{t.prixTexte}</p>
          </>
        )}
      </header>

      {/* Courses : bien en évidence */}
      <div className="border-t border-neutral-900 bg-amber-50 px-5 py-4">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-900">
          <ShoppingBasket className="h-4 w-4" />
          {t.coursesTitre}
        </p>
        <p className="mt-1 text-[13px] text-amber-900/80">{t.coursesTexte}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["moi", "coursier"] as Courses[]).map((c) => {
            const sel = brouillon.courses === c;
            return (
              <button key={c} type="button" onClick={() => maj({ courses: c })} className={cn("border px-3 py-2.5 text-left", sel ? "border-neutral-900 bg-white" : "border-amber-200 bg-white/60")}>
                <span className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <span className={cn("inline-flex h-4 w-4 items-center justify-center rounded-full border", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-400")}>{sel ? <Check className="h-3 w-3" /> : null}</span>
                  {c === "moi" ? t.coursesMoi : t.coursesCoursier}
                </span>
                <span className="mt-1 block text-[11px] leading-snug text-neutral-600">{c === "moi" ? t.coursesMoiTexte : t.coursesCoursierTexte}</span>
              </button>
            );
          })}
        </div>
      </div>

      {commande && !ouvert ? (
        <div className="flex items-center gap-3 border-t border-neutral-900 bg-neutral-900 px-5 py-3.5 text-white">
          <Check className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em]">{t.ajoute}</span>
            <span className="block truncate text-xs text-neutral-300">{t.resume(commande)}</span>
          </span>
          <button type="button" onClick={() => setOuvert(true)} className="text-[11px] font-medium uppercase tracking-[0.14em] underline underline-offset-4">
            {t.modifier}
          </button>
          <button type="button" onClick={() => onChange(null)} className="text-neutral-400" aria-label={t.retirer}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {!commande && !ouvert ? (
        <button type="button" onClick={() => setOuvert(true)} className="flex w-full items-center justify-center gap-2 border-t border-neutral-900 px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.16em]">
          <Plus className="h-4 w-4" />
          {t.composerBtn}
        </button>
      ) : null}

      {ouvert ? (
        <div className="space-y-5 border-t border-neutral-900 bg-neutral-50 px-5 py-5">
          <div>
            <Etiquette>{t.quoi}</Etiquette>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(["petit-dejeuner", "dejeuner", "les-deux"] as Repas[]).map((r) => (
                <button key={r} type="button" onClick={() => maj({ repas: r })} className={cn("h-10 border text-xs font-medium", brouillon.repas === r ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                  {t.repas[r]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Etiquette>{t.jours}</Etiquette>
              <button type="button" onClick={() => maj({ jours: [...jours] })} className="text-[11px] font-medium underline underline-offset-4">
                {t.tousLesJours}
              </button>
            </div>
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {jours.map((j) => {
                const sel = brouillon.jours.includes(j);
                return (
                  <button key={j} type="button" onClick={() => maj({ jours: sel ? brouillon.jours.filter((x) => x !== j) : [...brouillon.jours, j].sort() })} className={cn("h-9 shrink-0 border px-3 text-xs capitalize", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                    {jourCourt(j, langue)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <Etiquette>{t.personnes}</Etiquette>
            <Stepper valeur={brouillon.nb} onChange={(n) => maj({ nb: Math.max(1, n) })} />
          </div>

          {aPetitDej ? (
            <div>
              <Etiquette sous={t.composerTexte}>{t.composer}</Etiquette>
              <div className="mt-2">
                <ListeQuantites articles={CARTE_REPAS.petitDejeuner} valeurs={brouillon.petitDej} onChange={(v) => maj({ petitDej: v })} langue={langue} />
              </div>
            </div>
          ) : null}

          {aDejeuner ? (
            <>
              <div>
                <Etiquette sous={t.platTexte}>{t.plat}</Etiquette>
                <ul className="mt-2 divide-y divide-neutral-200 border border-neutral-200 bg-white">
                  {CARTE_REPAS.platsPrincipaux.map((p) => {
                    const sel = brouillon.plat === p.key;
                    return (
                      <li key={p.key}>
                        <button type="button" onClick={() => maj({ plat: p.key })} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
                          <span className={cn("inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-400")}>{sel ? <Check className="h-3 w-3" /> : null}</span>
                          <span className={cn("text-sm", sel && "font-medium")}>{p[langue]}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div>
                <div className="flex items-end justify-between">
                  <Etiquette sous={t.accompTexte(brouillon.nb)}>{t.accomp}</Etiquette>
                  <span className={cn("text-xs tabular-nums", nbAccomp === brouillon.nb ? "text-emerald-700" : "text-neutral-500")}>
                    {nbAccomp}/{brouillon.nb}
                  </span>
                </div>
                <div className="mt-2">
                  <ListeQuantites articles={CARTE_REPAS.accompagnements} valeurs={brouillon.accompagnements} onChange={(v) => maj({ accompagnements: v })} langue={langue} maxTotal={brouillon.nb} />
                </div>
              </div>
            </>
          ) : null}

          <div>
            <Etiquette sous={t.boissonsTexte}>{t.boissons}</Etiquette>
            <div className="mt-2">
              <ListeQuantites articles={CARTE_REPAS.boissons} valeurs={brouillon.boissons} onChange={(v) => maj({ boissons: v })} langue={langue} />
            </div>
          </div>

          <input value={brouillon.note} onChange={(e) => maj({ note: e.target.value })} maxLength={300} placeholder={t.note} className="h-10 w-full border border-neutral-300 bg-white px-3 text-sm placeholder:text-neutral-400" />

          {erreur ? <p className="text-sm text-red-700">{erreur}</p> : null}
          <button type="button" onClick={valider} className="h-11 w-full bg-neutral-900 text-[11px] font-semibold uppercase tracking-[0.16em] text-white">
            {t.ajouter}
          </button>
        </div>
      ) : null}

      <button type="button" onClick={() => setCapaciteOuverte((o) => !o)} className="flex w-full items-center justify-between border-t border-neutral-200 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
        {t.capacite}
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", capaciteOuverte && "rotate-180")} />
      </button>
      {capaciteOuverte ? (
        <ul className="space-y-1 px-5 pb-4 text-xs text-neutral-600">
          {CARTE_REPAS.capacite[langue].map((n) => (
            <li key={n}>· {n}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
