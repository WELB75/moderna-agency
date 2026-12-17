import Link from "@/components/app/link";
import { CalendarDays, GanttChartSquare, List } from "lucide-react";
import { getTarification } from "@/lib/pricelabs/sync";
import { TarificationView } from "@/components/app/tarification-view";
import { perimetreDuCompte, typeVisible } from "@/lib/vue-villas";
import { CalendrierJour, type OngletJour } from "@/components/app/calendrier-jour";
import { CalendrierListe, type FiltreListe } from "@/components/app/calendrier-liste";
import { nowInMorocco } from "@/lib/now";
import { cn } from "@/lib/utils";

type Vue = "jour" | "planning" | "liste";

const VUES: { key: Vue; label: string; icon: typeof CalendarDays }[] = [
  { key: "planning", label: "Planning", icon: GanttChartSquare },
  { key: "jour", label: "Jour", icon: CalendarDays },
  { key: "liste", label: "Liste", icon: List },
];

const ONGLETS_JOUR: OngletJour[] = ["tout", "departs", "arrivees", "sur-place"];
const FILTRES_LISTE: FiltreListe[] = ["a-venir", "en-cours", "passees", "impayees", "cautions"];

// "2026-10-09" → Date à minuit, dans la même convention que le reste de l'app (heure marocaine
// stockée telle quelle en UTC, voir lib/now.ts). Date invalide → null (on retombe sur aujourd'hui).
function parseDateParam(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return Number.isNaN(date.getTime()) ? null : date;
}

// Calendrier à plusieurs vues, sur le modèle de SuperHote v2 :
// - Vue jour : départs/arrivées/ménages du jour, bandeau des 7 jours (nouveau).
// - Vue planning : la grille villas × jours avec prix PriceLabs et réservations (l'ancienne page
//   Calendrier, inchangée).
// - Vue liste : tableau des réservations avec filtres (à venir, en cours, impayées, cautions…).
export default async function CalendrierPage({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; date?: string; onglet?: string; filtre?: string }>;
}) {
  const params = await searchParams;
  const vue: Vue = VUES.some((v) => v.key === params.vue) ? (params.vue as Vue) : "planning";
  const now = nowInMorocco();
  const perimetre = await perimetreDuCompte();
  const seulementVillas = perimetre === "villas";

  return (
    <div className="space-y-3">
      {/* 2026-12-04 : « Planning / Jour / Liste » (les trois tiennent sur un téléphone sans défiler,
          « Vue liste » était hors écran) et phrase d'explication masquée sur téléphone : la grille
          doit arriver le plus haut possible. */}
      {/* 2026-12-17 (Kamel : « on perd trop d'espace ») : titre et vues sur une seule ligne, sans la
          phrase d'explication, sur ordinateur comme sur téléphone. */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold leading-tight tracking-tight md:text-2xl">Calendrier</h1>
        <nav className="flex gap-0.5 rounded-lg bg-muted p-0.5" aria-label="Vues du calendrier">
          {VUES.map((v) => {
            const Icon = v.icon;
            return (
              <Link
                key={v.key}
                href={`/calendrier?vue=${v.key}`}
                className={cn(
                  "inline-flex h-8 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[0.8125rem] font-semibold transition-colors sm:px-3",
                  vue === v.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5 max-[400px]:hidden" />
                {v.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {vue === "jour" ? (
        <CalendrierJour
          now={now}
          date={parseDateParam(params.date) ?? now}
          onglet={ONGLETS_JOUR.includes(params.onglet as OngletJour) ? (params.onglet as OngletJour) : "tout"}
        />
      ) : vue === "liste" ? (
        <CalendrierListe
          now={now}
          filtre={FILTRES_LISTE.includes(params.filtre as FiltreListe) ? (params.filtre as FiltreListe) : "a-venir"}
        />
      ) : (
        // Rendu initial avec le cache déjà en base (pas d'appel PriceLabs bloquant au chargement
        // de la page) — le bouton "Actualiser les prix" côté client force une resynchro.
        <TarificationView initialVillas={(await getTarification()).filter((v) => typeVisible(perimetre, v.type))} villasSeulement={seulementVillas} />
      )}
    </div>
  );
}
