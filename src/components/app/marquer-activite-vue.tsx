"use client";

import { useTransition } from "react";
import { Check } from "lucide-react";
import { marquerActiviteVue } from "@/lib/actions/activite-voyageur-equipe";

export function MarquerActiviteVue({ reservationId, label = "Marquer comme vu" }: { reservationId: string | null; label?: string }) {
  const [enCours, start] = useTransition();
  return (
    <button
      type="button"
      disabled={enCours}
      onClick={() => start(async () => void (await marquerActiviteVue(reservationId)))}
      className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
    >
      <Check className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
