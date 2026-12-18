"use client";

import { useTransition } from "react";
import { Check } from "lucide-react";
import { marquerActiviteVue } from "@/lib/actions/activite-voyageur-equipe";
import { cn } from "@/lib/utils";

// `discret` : juste la coche, sans cadre ni texte (une par voyageur dans le bloc « Espace
// voyageur » du tableau de bord) ; le libellé reste lu par les lecteurs d'écran et en infobulle.
export function MarquerActiviteVue({ reservationId, label = "Marquer comme vu", discret = false, className }: { reservationId: string | null; label?: string; discret?: boolean; className?: string }) {
  const [enCours, start] = useTransition();
  return (
    <button
      type="button"
      disabled={enCours}
      onClick={() => start(async () => void (await marquerActiviteVue(reservationId)))}
      title={discret ? label : undefined}
      aria-label={discret ? label : undefined}
      className={cn(
        discret
          ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
          : "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50",
        className
      )}
    >
      <Check className={discret ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
      {discret ? null : label}
    </button>
  );
}
