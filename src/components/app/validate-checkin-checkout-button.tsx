"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { CircleCheck, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { validateReservationEvent, unvalidateReservationEvent } from "@/lib/actions/reservations";
import { formatUtcDayMonthTime } from "@/lib/now";
import { cn } from "@/lib/utils";

export function ValidateCheckinCheckoutButton({
  reservationId,
  kind,
  valideAt,
  validePar,
  grand = false,
}: {
  reservationId: string;
  kind: "in" | "out";
  valideAt: Date | null;
  validePar: string | null;
  // Action principale au pied de la fiche d'un séjour : plus haute, libellé centré.
  grand?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const label = kind === "in" ? "Check-in effectué" : "Check-out effectué";

  function handleValidate() {
    startTransition(async () => {
      try {
        await validateReservationEvent(reservationId, kind);
        toast.success(label);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function handleUndo() {
    startTransition(async () => {
      try {
        await unvalidateReservationEvent(reservationId, kind);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  if (valideAt) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <Badge
          className="min-w-0 max-w-full shrink gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          variant="outline"
          title={`${label}${validePar ? ` · ${validePar}` : ""} · ${formatUtcDayMonthTime(valideAt)}`}
        >
          <CircleCheck className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {label}
            {validePar ? ` · ${validePar}` : ""} · {formatUtcDayMonthTime(valideAt)}
          </span>
        </Badge>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          disabled={isPending}
          onClick={(e) => {
            e.stopPropagation();
            handleUndo();
          }}
          title="Annuler la validation"
        >
          <Undo2 className="h-3 w-3 text-muted-foreground" />
        </Button>
      </div>
    );
  }

  return (
    // Même gabarit (largeur pleine, arrondi, padding) que les boutons noirs "prominent" en bas
    // de carte (voir ArrivalMessageButton etc.) — juste en vert plutôt qu'en noir — pour que
    // "Valider le check-in/out" soit au même niveau visuel. Kamel, 2026-08-17 : "les boutons
    // [vert] doivent etre au meme niveau et dans le meme style que les boutons noir".
    <Button
      type="button"
      // bg-none! : la variante « default » porte .btn-brand (dégradé bordeaux déclaré hors @layer dans
      // globals.css, donc plus fort que n'importe quel utilitaire) — sans ça le bouton s'affichait
      // rose délavé au lieu de vert (Kamel, 2026-12-04 : « pas clair »).
      className={cn(
        "w-full bg-emerald-600 bg-none! text-white shadow-none hover:bg-emerald-700 hover:shadow-none! dark:bg-emerald-600 dark:hover:bg-emerald-700",
        grand ? "h-12 justify-center rounded-2xl text-[0.9375rem] font-semibold transition-transform active:scale-[0.98]" : "h-10 justify-start rounded-xl"
      )}
      disabled={isPending}
      onClick={(e) => {
        e.stopPropagation();
        handleValidate();
      }}
    >
      <CircleCheck className={grand ? "h-4 w-4" : "h-3.5 w-3.5"} />
      Valider {kind === "in" ? "le check-in" : "le check-out"}
    </Button>
  );
}
