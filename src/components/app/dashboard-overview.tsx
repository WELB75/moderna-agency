import Link from "next/link";
import { and, gte, lt, ne } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";
import { addDays, endOfDay, format, isSameDay, startOfDay } from "date-fns";
import { fr } from "date-fns/locale";
import { BedDouble, LogIn, LogOut, type LucideIcon } from "lucide-react";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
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
export async function DashboardOverview({ now }: { now: Date }) {
  const db = getDb();
  const user = await currentUser().catch(() => null);
  const prenom = user?.firstName ?? null;
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  const resa = await db
    .select({ id: reservations.id, checkIn: reservations.checkIn, checkOut: reservations.checkOut })
    .from(reservations)
    .where(
      and(
        ne(reservations.status, "annulee"),
        lt(reservations.checkIn, addDays(todayEnd, 1)),
        gte(reservations.checkOut, todayStart)
      )
    );

  const arrivees = resa.filter((r) => isSameDay(new Date(r.checkIn), now));
  const departs = resa.filter((r) => isSameDay(new Date(r.checkOut), now));
  const surPlace = resa.filter((r) => new Date(r.checkIn) < todayStart && new Date(r.checkOut) > todayEnd);

  return <JourneeBandeau prenom={prenom} now={now} arrivees={arrivees.length} departs={departs.length} surPlace={surPlace.length} />;
}

// Majuscule sur la première lettre seulement : « Vendredi 4 décembre 2026 », pas « Vendredi 4
// Décembre 2026 » (la classe `capitalize` mettait une majuscule à chaque mot).
function premiereMajuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// 2026-12-04 (Kamel, passe design) : les trois compteurs ne sont plus trois cartes séparées mais
// un seul bandeau à trois cases, séparées par un filet — un seul objet à lire, le chiffre en
// grand, le libellé dessous, la même forme sur téléphone et sur ordinateur (avant : icône + chiffre
// empilés sur téléphone, côte à côte sur PC, soit deux dessins à entretenir).
export function JourneeBandeau({ prenom, now, arrivees, departs, surPlace }: { prenom: string | null; now: Date; arrivees: number; departs: number; surPlace: number }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
      {/* 2026-12-04 (Kamel) : plus de « Bonjour Kamel » en grand. La date devient le titre, en haut
          à gauche ; le prénom, discret, en haut à droite. */}
      <div className="flex min-w-0 items-baseline justify-between gap-3 lg:shrink-0 lg:flex-col lg:items-start lg:justify-start lg:gap-1">
        <h1 className="min-w-0 text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">
          {premiereMajuscule(format(now, "EEEE d MMMM", { locale: fr }))}
          <span className="ml-1.5 font-normal text-muted-foreground">{format(now, "yyyy")}</span>
        </h1>
        {prenom ? <p className="shrink-0 text-sm text-muted-foreground">{prenom}</p> : null}
      </div>

      <section className="min-w-0 lg:w-full lg:max-w-[28rem]" aria-label="Votre journée">
        <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card">
          <DayStat icon={LogIn} label="Arrivées" count={arrivees} tone="emerald" />
          <DayStat icon={LogOut} label="Départs" count={departs} tone="rose" />
          <DayStat icon={BedDouble} label="Sur place" count={surPlace} tone="primary" />
        </div>
      </section>
    </div>
  );
}

const TONES = {
  emerald: "text-emerald-600 dark:text-emerald-400",
  rose: "text-red-600 dark:text-red-400",
  primary: "text-primary",
} as const;

function DayStat({ icon: Icon, label, count, tone }: { icon: LucideIcon; label: string; count: number; tone: keyof typeof TONES }) {
  return (
    <Link href="/calendrier?vue=jour" className="group/stat flex min-w-0 flex-col gap-1 px-3.5 py-3 transition-colors hover:bg-muted/50 sm:px-4">
      {/* Un zéro s'efface (gris) : l'œil va d'abord aux cases où il se passe quelque chose. */}
      <span className={cn("text-[1.75rem] font-semibold leading-none tabular-nums tracking-tight", count === 0 && "text-muted-foreground/50")}>{count}</span>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-[13px]">
        <Icon className={cn("h-3.5 w-3.5 shrink-0", TONES[tone])} aria-hidden />
        <span className="truncate">{label}</span>
      </span>
    </Link>
  );
}
