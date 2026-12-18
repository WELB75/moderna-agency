"use client";

import { Children, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

// Liste dont seules les premières lignes sont montrées, puis « Voir plus · N autres … » — même
// principe et même bouton que « À régler avant l'arrivée » (liste-echeances.tsx), sur téléphone
// comme sur PC. Les lignes sont rendues côté serveur et passées en enfants.
export function ListeRepliable({ children, visibles = 3, singulier, pluriel, className }: { children: ReactNode; visibles?: number; singulier: string; pluriel: string; className?: string }) {
  const [tout, setTout] = useState(false);
  const lignes = Children.toArray(children);
  const cachees = lignes.length - visibles;
  return (
    <div className={className}>
      <div className="divide-y">{tout ? lignes : lignes.slice(0, visibles)}</div>
      {cachees > 0 && (
        <button
          type="button"
          onClick={() => setTout((t) => !t)}
          aria-expanded={tout}
          className="flex w-full items-center justify-center gap-1 border-t py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground sm:py-2"
        >
          {tout ? "Réduire" : `Voir plus · ${cachees} ${cachees === 1 ? singulier : pluriel}`}
          <ChevronDown className={tout ? "h-3.5 w-3.5 rotate-180" : "h-3.5 w-3.5"} aria-hidden />
        </button>
      )}
    </div>
  );
}
