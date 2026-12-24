"use client";

import Link from "@/components/app/link";
import { ChevronRight, Eye, EyeOff } from "lucide-react";
import { ligneBlocClass } from "@/components/app/dashboard-ui";
import { cn } from "@/lib/utils";

// Le voyageur a-t-il ouvert son espace séjour ? (Kamel, 2026-12-24 : « savoir qui a bien accès »,
// devant une voyageuse qui demandait le code WiFi alors qu'il était dans son espace.) Même rendu
// que FichePoliceStatusChip / ContratStatusChip : vert = ouvert, ambre = jamais ouvert, donc lien
// à renvoyer. Ouvre le détail (heure, ville, appareil) en bas de la fiche réservation.
export function EspaceVoyageurStatusChip({
  reservationId,
  ouvertLe,
  variant = "chip",
}: {
  // "ligne" : ligne d'un bloc groupé de la fiche d'un séjour (libellé à gauche, état à droite).
  variant?: "chip" | "ligne";
  reservationId: string;
  // « 24 déc. à 12:06 » (première ouverture par le voyageur), null : jamais ouvert.
  ouvertLe: string | null;
}) {
  const ouvert = ouvertLe !== null;
  const Icone = ouvert ? Eye : EyeOff;
  const etat = ouvert ? `Ouvert le ${ouvertLe}` : "Jamais ouvert";
  const href = `/reservations/${reservationId}#ouverture-liens`;
  if (variant === "ligne") {
    return (
      <Link href={href} className={ligneBlocClass}>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", ouvert ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400")}>
          <Icone className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">Espace voyageur</span>
        <span className={cn("shrink-0 text-[0.8125rem]", ouvert ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400")}>{etat}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
      </Link>
    );
  }
  return (
    <Link
      href={href}
      className={cn(
        "flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
        ouvert
          ? "border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 dark:border-emerald-500/20"
          : "border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10 dark:border-amber-500/20"
      )}
    >
      <Icone className={cn("h-3.5 w-3.5 shrink-0", ouvert ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")} />
      <span className="min-w-0 truncate">
        <span className="text-muted-foreground">Espace voyageur · </span>
        <span className="font-medium text-foreground">{etat}</span>
      </span>
    </Link>
  );
}
