"use client";

import { useEffect, useState } from "react";
import { Banknote } from "lucide-react";
import { cn } from "@/lib/utils";

// Événement émis par le bloc « Extras sur place » / « Options facturées » après chaque
// enregistrement : la pastille du résumé suit sans recharger la page (la carte reste dépliée).
export const EVENEMENT_A_ENCAISSER = "superhosts:a-encaisser";
export type DetailAEncaisser = { reservationId: string; texte: string | null };

export function annoncerAEncaisser(detail: DetailAEncaisser) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<DetailAEncaisser>(EVENEMENT_A_ENCAISSER, { detail }));
}

// Pastille « À encaisser 7 950 MAD » dans le résumé d'une carte de réservation (Kamel,
// 2026-12-04 : « voir au premier coup d'œil ce qu'on doit récupérer comme argent », à côté du
// compte à rebours avant le départ). Rien à encaisser : rien d'affiché.
export function AEncaisserChip({ reservationId, initial, className }: { reservationId: string; initial: string | null; className?: string }) {
  const [texte, setTexte] = useState(initial);
  useEffect(() => {
    const suivre = (e: Event) => {
      const d = (e as CustomEvent<DetailAEncaisser>).detail;
      if (d?.reservationId === reservationId) setTexte(d.texte);
    };
    window.addEventListener(EVENEMENT_A_ENCAISSER, suivre);
    return () => window.removeEventListener(EVENEMENT_A_ENCAISSER, suivre);
  }, [reservationId]);
  if (!texte) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-800 dark:text-amber-300",
        className
      )}
      title="Reste à encaisser auprès du client"
    >
      <Banknote className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="font-medium">À encaisser</span>
      {texte}
    </span>
  );
}
