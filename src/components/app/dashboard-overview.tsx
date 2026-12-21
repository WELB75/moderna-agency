import Link from "@/components/app/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { BedDouble, LogIn, LogOut, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Bandeau de tête de l'accueil : salutation + "Votre journée" (arrivées, départs, voyageurs sur
// place). Le bloc "Performance du mois" / "Ce qui a besoin de vous" est passé dans la page
// Statistiques (Kamel, 2026-10-15). Le détail opérationnel (cartes de check-in/check-out par
// domaine) reste juste en dessous.
//
// 2026-10-21 : les trois compteurs ne passent à droite de la salutation qu'à partir de `lg`
// (avant : `md` avec une largeur fixe de 34rem, qui écrasait "Bonjour Kamel" en colonne d'un mot
// par ligne dès que la fenêtre faisait moins de ~1100px). En dessous, ils prennent toute la
// largeur sous la salutation.
//
// 2026-10-30 (Fouad) : plus d'emoji 👋 à côté du prénom, et sur téléphone les trois tuiles
// empilent icône + chiffre au-dessus du libellé complet (« Arrivées », « Départs », « Sur
// place ») — avant, le libellé était à côté de l'icône et finissait tronqué en « Arri… / Dé… /
// Sur… » dès 400px de large.
//
// 2026-12-09 (Kamel : « je note quelques incohérences ») : les compteurs comptaient tous les
// logements de l'agence (4 arrivées, 7 sur place) alors que la liste juste dessous ne montre que
// le domaine de l'onglet ouvert (1 arrivée, 1 sur place). Ils sont désormais calculés par la page
// à partir des mêmes réservations que l'agenda et « Sur place maintenant », un jeu par onglet :
// ce composant ne lit plus la base.
// Majuscule sur la première lettre seulement : « Vendredi 4 décembre 2026 », pas « Vendredi 4
// Décembre 2026 » (la classe `capitalize` mettait une majuscule à chaque mot).
function premiereMajuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// 2026-12-04 (Kamel, passe design) : les trois compteurs ne sont plus trois cartes séparées mais
// un seul bandeau à trois cases, séparées par un filet — un seul objet à lire, le chiffre en
// grand, le libellé dessous, la même forme sur téléphone et sur ordinateur (avant : icône + chiffre
// empilés sur téléphone, côte à côte sur PC, soit deux dessins à entretenir).
export function JourneeTitre({ now }: { now: Date }) {
  return (
    // 2026-12-04 (Kamel) : plus de « Bonjour Kamel », puis plus de prénom du tout (« retire le
    // prénom, ça ne sert à rien ») — pour toute l'équipe. La date est le titre.
    // 2026-12-21 (Kamel : « Lundi 21 décembre c'est trop gros, retire 2026, comme ça tu mets sur
    // la même ligne "Cette semaine" ») : plus d'année, un corps plus petit ; la navigation de
    // semaine vient à sa suite sur la même ligne (page.tsx).
    <h1 className="min-w-0 text-base font-semibold leading-tight tracking-tight md:text-lg">{premiereMajuscule(format(now, "EEEE d MMMM", { locale: fr }))}</h1>
  );
}

export function JourneeCompteurs({ arrivees, departs, surPlace }: { arrivees: number; departs: number; surPlace: number }) {
  return (
    <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-card">
      <DayStat icon={LogIn} label="Arrivées" count={arrivees} tone="emerald" />
      <DayStat icon={LogOut} label="Départs" count={departs} tone="rose" />
      <DayStat icon={BedDouble} label="Sur place" count={surPlace} tone="primary" />
    </div>
  );
}

const TONES = {
  emerald: "text-emerald-600 dark:text-emerald-400",
  rose: "text-muted-foreground",
  primary: "text-primary",
} as const;

function DayStat({ icon: Icon, label, count, tone }: { icon: LucideIcon; label: string; count: number; tone: keyof typeof TONES }) {
  return (
    <Link href="/calendrier?vue=jour" className="group/stat flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2 transition-colors hover:bg-muted/50 sm:px-3.5">
      {/* Un zéro s'efface (gris) : l'œil va d'abord aux cases où il se passe quelque chose. */}
      <span className={cn("text-xl font-semibold leading-none tabular-nums tracking-tight", count === 0 && "text-muted-foreground/50")}>{count}</span>
      {/* 2026-12-17 : en texte « Grand », le libellé passe sous le chiffre au lieu d'être coupé (« Arrivé… »). */}
      <span className="flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
        <Icon className={cn("h-3.5 w-3.5 shrink-0", TONES[tone])} aria-hidden />
        <span>{label}</span>
      </span>
    </Link>
  );
}
