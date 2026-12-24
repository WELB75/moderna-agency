"use client";

import { useEffect } from "react";
import { ArrowDown, ArrowUp, Minus, Plus, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ajouterAuDock, deplacerDansDock, DOCK_MAX, retirerDuDock } from "@/lib/dock-regles";

export type CaseDock = { href: string; nom: string; icone: LucideIcon };

// Feuille « Personnaliser la barre » : s'ouvre par un appui long sur la barre du bas.
export function DockEditeur({ ouvert, onFermer, dock, candidats, onChanger, onReinitialiser }: { ouvert: boolean; onFermer: () => void; dock: string[]; candidats: CaseDock[]; onChanger: (d: string[]) => void; onReinitialiser: () => void }) {
  useEffect(() => {
    if (!ouvert) return;
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [ouvert, onFermer]);
  if (!ouvert) return null;

  const parHref = new Map(candidats.map((c) => [c.href, c]));
  const choisis = dock.map((h) => parHref.get(h)).filter((c): c is CaseDock => Boolean(c));
  const autres = candidats.filter((c) => !dock.includes(c.href));
  const plein = dock.length >= DOCK_MAX;
  const bouton = "inline-flex size-10 items-center justify-center rounded-full border border-border bg-background active:bg-muted disabled:opacity-30";

  return (
    <div className="fixed inset-0 z-[70] flex items-end bg-black/40 md:hidden" onClick={onFermer}>
      <div role="dialog" aria-modal="true" aria-label="Personnaliser la barre" onClick={(e) => e.stopPropagation()} className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Personnaliser la barre</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Choisissez jusqu&apos;à {DOCK_MAX} pages. Le logo et « Menu » restent toujours là.</p>
          </div>
          <button type="button" aria-label="Fermer" onClick={onFermer} className={bouton}><X className="size-4" /></button>
        </div>

        <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dans la barre ({choisis.length}/{DOCK_MAX})</p>
        {choisis.length === 0 ? <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">Aucune page : ajoutez-en ci-dessous.</p> : null}
        <ul className="space-y-2">
          {choisis.map((c, i) => (
            <li key={c.href} className="flex items-center gap-3 rounded-2xl border border-border p-2 pl-3">
              <c.icone className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.nom}</span>
              <button type="button" aria-label={`Monter ${c.nom}`} disabled={i === 0} onClick={() => onChanger(deplacerDansDock(dock, c.href, -1))} className={bouton}><ArrowUp className="size-4" /></button>
              <button type="button" aria-label={`Descendre ${c.nom}`} disabled={i === choisis.length - 1} onClick={() => onChanger(deplacerDansDock(dock, c.href, 1))} className={bouton}><ArrowDown className="size-4" /></button>
              <button type="button" aria-label={`Retirer ${c.nom}`} onClick={() => onChanger(retirerDuDock(dock, c.href))} className={bouton}><Minus className="size-4" /></button>
            </li>
          ))}
        </ul>

        {autres.length > 0 ? (
          <>
            <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ajouter à la barre</p>
            <ul className="grid grid-cols-1 gap-2">
              {autres.map((c) => (
                <li key={c.href}>
                  <button type="button" disabled={plein} onClick={() => onChanger(ajouterAuDock(dock, c.href))} className="flex w-full items-center gap-3 rounded-2xl border border-border p-2 pl-3 text-left active:bg-muted disabled:opacity-40">
                    <c.icone className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.nom}</span>
                    <span className={bouton}><Plus className="size-4" /></span>
                  </button>
                </li>
              ))}
            </ul>
            {plein ? <p className="mt-2 text-xs text-muted-foreground">Barre pleine : retirez une page pour en ajouter une autre.</p> : null}
          </>
        ) : null}

        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onReinitialiser} className="h-12 flex-1 rounded-2xl border border-border text-sm font-semibold active:bg-muted">Réinitialiser</button>
          <button type="button" onClick={onFermer} className="h-12 flex-[2] rounded-2xl bg-primary text-base font-semibold text-primary-foreground">Terminé</button>
        </div>
      </div>
    </div>
  );
}
