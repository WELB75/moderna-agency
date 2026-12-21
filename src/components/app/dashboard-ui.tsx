import { Building2, ChevronDown, Home, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Petits éléments partagés par les blocs de l'accueil (2026-10-21, refonte "épurée") : une seule
// façon de dessiner une ligne de résumé repliable (icône dans une pastille, titre, compteurs,
// chevron) et un seul style de sous-titre de section, pour que Caution/fiche police, Tâches du
// jour, Villas libres et les jours de l'agenda se ressemblent au lieu d'avoir chacun leur
// typographie et leurs marges.

// Pastille d'icône à gauche d'une ligne de résumé (32px, fond doux, teinte selon l'état).
export function RowIcon({
  icon: Icon,
  tone = "neutre",
  className,
}: {
  icon: LucideIcon;
  tone?: "neutre" | "ok" | "attente" | "urgent" | "primary";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
        tone === "ok" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
        tone === "attente" && "bg-amber-500/10 text-amber-600 dark:text-amber-400",
        tone === "urgent" && "bg-red-500/10 text-red-600 dark:text-red-400",
        tone === "primary" && "bg-primary/10 text-primary",
        tone === "neutre" && "bg-muted text-muted-foreground",
        className
      )}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

// Classes d'une ligne <summary> : hauteur confortable au doigt (min 56px), pas de marqueur natif.
export const summaryRowClass =
  "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2.5 marker:content-none select-none [&::-webkit-details-marker]:hidden";

// Chevron qui pivote quand le <details> parent (class "group") est ouvert.
export function RowChevron({ className }: { className?: string }) {
  return (
    <ChevronDown
      className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180", className)}
      aria-hidden
    />
  );
}

// Titre de ligne + sous-texte, alignés sur deux lignes (ou une seule si pas de sous-texte).
export function RowTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold leading-tight">{children}</span>
      {sub ? <span className="mt-0.5 block text-xs leading-tight text-muted-foreground">{sub}</span> : null}
    </span>
  );
}

// Petite pastille d'outil dans le détail d'une carte (Note, Numéro, Fiche du logement, Lien
// services) : une seule forme, avec un libellé — plus d'icônes seules à deviner (2026-12-09).
export const pastilleOutilClass =
  "inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-6 sm:px-2 sm:text-[0.6875rem]";

// Villa ou appartement : UN code pour tout l'accueil (2026-12-20, Kamel : « il faut bien distinguer
// entre appart et villa, cale aussi une légende pour qu'ils comprennent, mais là il n'y a pas assez
// de contraste »). Jusque-là seul un liseré de 3 px le disait (bordeaux = villa, turquoise =
// appartement), et la légende avait été retirée le 4 décembre. Désormais une pastille pleine avec
// une icône — maison bordeaux pour une villa, immeuble turquoise pour un appartement — reprise
// dans « À régler avant l'arrivée », « Espace voyageur » et « Sur place ». Le liseré reste.
// 2026-12-21, Kamel : la légende « Villa / Appartement » sous le premier titre est retirée (« on
// perd beaucoup de place en accumulant tout ça ») ; l'icône maison / immeuble parle d'elle-même et
// son nom reste au survol.
export type TypeLogement = "villa" | "appartement";
// 2026-12-20 au soir, Kamel : « change les couleurs des villas et apparts, j'aime pas, je veux de la
// couleur pastel ». Bordeaux plein et turquoise plein remplacés par deux pastels opposés (rose
// poudré = villa, bleu ciel = appartement), les mêmes en thème clair et sombre ; l'icône et le
// chiffre restent foncés pour être lus d'un coup d'œil.
export const TYPE_LOGEMENT = {
  villa: { nom: "Villa", Icone: Home, pastille: "bg-rose-200 text-rose-950", lisere: "border-l-rose-300" },
  appartement: { nom: "Appartement", Icone: Building2, pastille: "bg-sky-200 text-sky-950", lisere: "border-l-sky-300" },
} as const;
export const LISERE_TYPE = { villa: TYPE_LOGEMENT.villa.lisere, appartement: TYPE_LOGEMENT.appartement.lisere, inconnu: "border-l-border" } as const;

export function PastilleType({ type, className }: { type: TypeLogement | null | undefined; className?: string }) {
  if (!type) return <span className={cn("h-6 w-6 shrink-0", className)} aria-hidden />;
  const t = TYPE_LOGEMENT[type];
  return (
    <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg [text-shadow:none]", t.pastille, className)} title={t.nom}>
      <t.Icone className="h-3.5 w-3.5" aria-label={t.nom} />
    </span>
  );
}

// Nombre d'un titre de section, dans un cercle au contour fin (2026-12-21, Kamel : « le chiffre
// 17, mets-le dans un cercle par exemple (contour) »). Le même pour les trois sections ; sur la
// photo d'« Espace voyageur », le contour et le chiffre passent en blanc.
export const compteurSectionClass = "inline-flex h-[1.375rem] min-w-[1.375rem] shrink-0 items-center justify-center rounded-full border border-foreground/30 px-1.5 text-xs font-semibold tabular-nums leading-none";

// Sections de l'accueil. 2026-12-20 au soir, Kamel : « quand je parle de background je parle
// d'image, limite même une image avec une légère animation, tout en rendant le texte visible »,
// puis, après avoir vu les trois sections en photo : « garde que l'Espace voyageur comme ça, le
// reste mets des fonds unis ». Donc :
// - « Espace voyageur » seul est posé sur une photo (piscine et transats) qui dérive très lentement
//   (zoom de 10 % en 40 s, arrêté si l'appareil demande moins d'animations), sous un voile teinté
//   assez dense pour que les lignes se lisent partout. Ce panneau est toujours en tons sombres,
//   texte clair, quel que soit le thème de la page : la classe « dark » sur la section suffit, tous
//   les éléments dedans prennent leurs couleurs du thème sombre. La photo est un fichier déjà
//   réduit de public/fonds (aucune transformation d'image Vercel) ;
// - « À régler avant l'arrivée » et « Sur place maintenant » sont des panneaux unis (panneauUniClass),
//   même gabarit : l'icône dans un rond, le titre et le nombre à l'intérieur, les lignes dessous.
//   Plus de dégradé (le bordeaux de « Sur place » : « c'est pas top du tout »).
export const FONDS_SECTION = {
  voyageur: {
    image: "/fonds/espace-voyageur.webp",
    position: "50% 62%",
    voile: "linear-gradient(180deg, rgba(4,38,44,0.50) 0%, rgba(5,32,38,0.74) 4rem, rgba(6,26,32,0.80) 100%)",
  },
} as const;

export const panneauImageClass = "dark relative isolate overflow-hidden rounded-2xl text-foreground ring-1 ring-black/10 [--muted-foreground:#cfc7cb] [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]";
// Pastille de l'icône du titre, sur la photo.
export const panneauImageIconeClass = "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-white";

// Panneau uni : fond plein de la couleur des cartes, un cadre, rien d'autre.
export const panneauUniClass = "overflow-hidden rounded-2xl border bg-card";
export const panneauUniIconeClass = "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-foreground";

export function FondSection({ fond }: { fond: keyof typeof FONDS_SECTION }) {
  const f = FONDS_SECTION[fond];
  return (
    <div aria-hidden className="fond-section">
      <div className="fond-section-image" style={{ backgroundImage: `url(${f.image})`, backgroundPosition: f.position }} />
      <div className="fond-section-voile" style={{ backgroundImage: f.voile }} />
    </div>
  );
}

// Action rapide de la fiche d'un séjour (2026-12-20, Kamel : « pas de cohérence » devant les
// pastilles Note / Numéro / Fiche du logement / Lien services / Ouvrir sur Airbnb, de formes et de
// couleurs différentes) : une seule forme, façon fiche de contact du téléphone — l'icône dans un
// rond, un mot dessous, toutes de la même largeur sur une rangée.
export const actionRapideClass =
  "group/action flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 text-[0.6875rem] font-medium leading-tight text-foreground outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/60";
export const actionRapideIconeClass =
  "flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground shadow-[0_1px_2px_rgba(15,26,23,0.06)] ring-1 ring-border transition-colors group-hover/action:bg-muted [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem]";

// Ligne d'un bloc groupé de la fiche (documents) : icône dans un rond teinté, libellé à gauche,
// état à droite, chevron. Les lignes d'un même bloc sont séparées par un filet (divide-y).
export const ligneBlocClass =
  "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-muted/50 active:bg-muted disabled:opacity-60";

// Sous-titre de section (dans le corps d'une carte) : petites capitales grises.
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground", className)}>{children}</p>
  );
}

// Point coloré + libellé, pour les compteurs d'état dans les lignes de résumé.
export function StatusDot({
  tone,
  children,
  className,
}: {
  tone: "ok" | "attente" | "urgent" | "neutre";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          tone === "ok" && "bg-emerald-500",
          tone === "attente" && "bg-amber-500",
          tone === "urgent" && "bg-red-500",
          tone === "neutre" && "bg-muted-foreground/40"
        )}
      />
      <span className={cn(tone === "urgent" && "font-medium text-red-600 dark:text-red-400")}>{children}</span>
    </span>
  );
}

// Bandeau de chiffres commun (2026-12-04, Kamel : « règle tout ») : une seule forme pour les
// compteurs de tête de page — Sécurité, États des lieux, Documents avaient chacun leurs tuiles
// (icône dans un carré, libellé en petites capitales, libellé tronqué « Arrivées aujo… »).
// Chiffre en grand, libellé dessous sur deux lignes au besoin, un zéro grisé. Cases séparées par
// un filet (grille à 1 px d'écart sur fond de bordure), deux par ligne sur téléphone.
export type ChiffreBandeau = { label: string; valeur: string | number; ton?: "attente" | "urgent" | "ok" };

export function BandeauChiffres({ items, className }: { items: ChiffreBandeau[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border", items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-4", className)}>
      {items.map((i) => {
        const zero = i.valeur === 0 || i.valeur === "0";
        return (
          <div key={i.label} className="min-w-0 bg-card px-3.5 py-3 sm:px-4">
            <dd
              className={cn(
                "text-xl font-semibold leading-tight tabular-nums sm:text-2xl",
                zero && !i.ton && "text-muted-foreground/50",
                i.ton === "attente" && "text-amber-600 dark:text-amber-400",
                i.ton === "urgent" && "text-red-600 dark:text-red-400",
                i.ton === "ok" && "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {i.valeur}
            </dd>
            <dt className="mt-0.5 text-xs leading-snug text-muted-foreground sm:text-[0.8125rem]">{i.label}</dt>
          </div>
        );
      })}
    </dl>
  );
}
