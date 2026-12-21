"use client";

import { useTransition } from "react";
import { Repeat, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { marquerProlongation, retirerProlongation } from "@/lib/actions/prolongations-marquees";
import { cn } from "@/lib/utils";

// « C'est une prolongation » (Fouad, 2026-12-21 : « un petit bouton spécial qui sort quand c'est une
// prolongation, afin qu'on n'ait pas le compteur et cetera »). Un toucher suffit, sans fenêtre de
// confirmation : le marqueur se retire aussi facilement (« Ce n'est pas une prolongation »).
//
// - "tuile" : dans la tuile d'une arrivée qui ressemble à une prolongation (même logement, même
//   voyageur, arrivée le jour de son départ) — le bouton sort tout seul ;
// - "bandeau" : le même, en haut de la fiche du séjour ;
// - "outil" : parmi les outils discrets du bas de la fiche, pour marquer à la main une prolongation
//   que l'app n'a pas reconnue, ou retirer le marqueur.
export function ProlongationButton({ reservationId, estProlongation, variant }: { reservationId: string; estProlongation: boolean; variant: "tuile" | "bandeau" | "outil" }) {
  const [isPending, startTransition] = useTransition();

  function basculer(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    startTransition(async () => {
      try {
        if (estProlongation) {
          await retirerProlongation(reservationId);
          toast.success("Redevenue une arrivée normale : documents et compte à rebours reviennent.");
        } else {
          const { message } = await marquerProlongation(reservationId);
          toast.success(message, { duration: 8000 });
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const stop = (e: React.PointerEvent) => e.stopPropagation();

  if (variant === "tuile") {
    return (
      <button
        type="button"
        onPointerDown={stop}
        onClick={basculer}
        disabled={isPending}
        className="inline-flex min-w-0 max-w-full items-center gap-1 self-start rounded-full bg-primary px-2 py-1 text-[0.6875rem] font-semibold leading-none text-primary-foreground transition-transform active:scale-95 disabled:opacity-60"
      >
        <Repeat className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{isPending ? "..." : "C'est une prolongation"}</span>
      </button>
    );
  }

  if (variant === "bandeau") {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-2xl border border-primary/25 bg-primary/[0.06] px-4 py-3">
        <Repeat className="h-5 w-5 shrink-0 text-primary" aria-hidden />
        <p className="min-w-[12rem] flex-1 text-sm leading-snug">
          <span className="font-semibold">Même voyageur, déjà dans ce logement.</span>{" "}
          <span className="text-muted-foreground">Si c&apos;est une prolongation : ni fiche police, ni contrat, ni second ménage.</span>
        </p>
        <Button type="button" size="sm" className="shrink-0 max-md:h-10 max-sm:w-full" disabled={isPending} onPointerDown={stop} onClick={basculer}>
          <Repeat className="h-4 w-4" />
          {isPending ? "..." : "C'est une prolongation"}
        </Button>
      </div>
    );
  }

  return (
    <Button type="button" variant="ghost" size="sm" className={cn("h-8 text-xs text-muted-foreground sm:h-6")} disabled={isPending} onPointerDown={stop} onClick={basculer}>
      {estProlongation ? <Undo2 className="h-3 w-3" /> : <Repeat className="h-3 w-3" />}
      {estProlongation ? "Pas une prolongation" : "Prolongation"}
    </Button>
  );
}
