"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { definirEtapeBagages } from "@/lib/actions/demandes-message";

// Consigne : code à demander au voyageur et avancement des bagages.
export function EtapeBagages({ id, etape, code }: { id: string; etape: "pris" | "rendu" | null; code: string }) {
  const [enCours, startTransition] = useTransition();
  const aller = (e: "pris" | "rendu" | null) => startTransition(() => definirEtapeBagages(id, e));
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
      <span>
        Code de retrait <strong className="tabular-nums tracking-widest">{code}</strong>
      </span>
      {etape === null ? (
        <Button type="button" variant="outline" size="sm" disabled={enCours} onClick={() => aller("pris")}>
          Bagages pris en charge
        </Button>
      ) : etape === "pris" ? (
        <>
          <span className="font-medium text-amber-700 dark:text-amber-400">En consigne</span>
          <Button type="button" variant="outline" size="sm" disabled={enCours} onClick={() => aller("rendu")}>
            Bagages remis
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={enCours} onClick={() => aller(null)}>
            Annuler
          </Button>
        </>
      ) : (
        <>
          <span className="font-medium text-emerald-700 dark:text-emerald-400">Remis</span>
          <Button type="button" variant="ghost" size="sm" disabled={enCours} onClick={() => aller("pris")}>
            Annuler
          </Button>
        </>
      )}
    </div>
  );
}
