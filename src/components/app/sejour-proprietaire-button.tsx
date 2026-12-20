"use client";

import { useState, useTransition } from "react";
import { KeyRound, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { definirSejourProprietaire } from "@/lib/actions/reservations";
import { actionRapideClass, actionRapideIconeClass, pastilleOutilClass } from "@/components/app/dashboard-ui";

// « C'est le propriétaire » (Kamel, 2026-12-09, devant une réservation en direct qui était en fait
// le séjour du propriétaire : « ça c'est pas une résa, c'est le propriétaire »). Jusqu'ici le type
// d'une réservation ne se choisissait qu'à sa création. Ce bouton le change après coup, dans les
// deux sens, avec une confirmation (un clic par erreur ferait disparaître un vrai client des
// documents à suivre).
export function SejourProprietaireButton({ reservationId, estProprietaire, variant = "pastille" }: { reservationId: string; estProprietaire: boolean; variant?: "pastille" | "action" }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function confirmer() {
    startTransition(async () => {
      try {
        await definirSejourProprietaire(reservationId, !estProprietaire);
        toast.success(estProprietaire ? "Remise en réservation en direct." : "Séjour du propriétaire enregistré.");
        setOpen(false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {variant === "action" ? (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={actionRapideClass}
            title={estProprietaire ? "Ce n'est pas le propriétaire : remettre en réservation en direct" : "C'est le propriétaire du logement"}
          >
            <span className={actionRapideIconeClass}>{estProprietaire ? <Undo2 /> : <KeyRound />}</span>
            <span className="max-w-full truncate">{estProprietaire ? "Pas proprio" : "Proprio"}</span>
          </button>
        ) : (
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} className={pastilleOutilClass}>
            {estProprietaire ? <Undo2 className="h-3 w-3" /> : <KeyRound className="h-3 w-3" />}
            {estProprietaire ? "Ce n'est pas le propriétaire" : "C'est le propriétaire"}
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-72 max-w-[calc(100vw-2rem)] space-y-2" align="start" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <p className="text-sm font-medium">{estProprietaire ? "Remettre en réservation en direct ?" : "Séjour du propriétaire ?"}</p>
        <p className="text-xs text-muted-foreground">
          {estProprietaire
            ? "La réservation redevient celle d'un client : fiche police, contrat et numéro WhatsApp seront de nouveau demandés."
            : "Plus de fiche police, de contrat, de caution ni de numéro WhatsApp à réclamer. Les dates restent bloquées et le ménage reste à prévoir."}
        </p>
        <Button type="button" size="sm" className="w-full max-md:h-10" disabled={isPending} onClick={confirmer}>
          {isPending ? "Enregistrement..." : "Confirmer"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
