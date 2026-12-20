"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { LigneEcheance, type LigneEcheanceProps } from "@/components/app/ligne-echeance";
import { definirEcheanceMasquee } from "@/lib/actions/echeances-masquees";
import { cn } from "@/lib/utils";

// Bloc « À régler avant l'arrivée » : sur PC les N premières lignes puis « Voir plus · N autres
// arrivées » (le bloc doit rester de la hauteur des tuiles Arrivées / Départs / Sur place, pas
// quatre rangées de cartes — Fouad, 2026-10-31) ; avec la fenêtre de 20 jours (Fouad, 2026-11-01)
// la liste cachée peut dépasser 10 lignes, donc le libellé du bouton donne juste le nombre, sans
// énumérer les villas ; sur téléphone toutes les bulles dans la bande qui défile au doigt, les
// retards en tête donc visibles sans balayer.
//
// 2026-12-20, Kamel : « donne-nous la possibilité de supprimer ceux qu'on souhaite avant l'arrivée,
// par exemple villa Gaspard ne sert à rien là ». Un bouton « Retirer » à droite du titre passe la
// liste en mode retrait, façon écran d'accueil du téléphone : chaque arrivée porte une croix, un
// toucher la retire de la liste pour toute l'équipe (la réservation n'est pas touchée). Celles
// déjà retirées réapparaissent en grisé dans ce mode, un toucher les remet. Hors de ce mode, rien
// de plus à l'écran : un toucher ouvre la réservation, comme avant.

// Kamel, 2026-12-09 : « mets-en que 3 principaux, ensuite on descend pour les autres ».
const VISIBLES_PC = 3;

export type LigneListe = LigneEcheanceProps & { masquee: boolean };

export function ListeEcheances({ lignes }: { lignes: LigneListe[] }) {
  const [tout, setTout] = useState(false);
  const [retrait, setRetrait] = useState(false);
  const [, startTransition] = useTransition();
  // Retirer / remettre : la ligne bouge tout de suite, l'enregistrement suit.
  const [etat, basculer] = useOptimistic(lignes, (courant, action: { id: string; masquee: boolean }) =>
    courant.map((l) => (l.reservationId === action.id ? { ...l, masquee: action.masquee } : l))
  );

  const visibles = etat.filter((l) => !l.masquee);
  const retirees = etat.filter((l) => l.masquee);
  // En mode retrait : d'abord celles de la liste, puis celles déjà retirées (à remettre).
  const affichees = retrait ? [...visibles, ...retirees] : visibles;
  const cachees = retrait ? [] : visibles.slice(VISIBLES_PC);

  function changer(l: LigneListe) {
    const masquee = !l.masquee;
    startTransition(async () => {
      basculer({ id: l.reservationId, masquee });
      try {
        await definirEcheanceMasquee(l.reservationId, masquee);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur, la liste n'a pas été modifiée.");
      }
    });
  }

  // Plus rien à surveiller et rien de retiré : le bloc disparaît, comme avant.
  if (visibles.length === 0 && retirees.length === 0) return null;
  // Tout est retiré : une ligne discrète suffit, pour pouvoir remettre une arrivée.
  if (visibles.length === 0 && !retrait) {
    return (
      <section aria-label="Prochaines échéances">
        <button type="button" onClick={() => setRetrait(true)} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          À régler avant l&apos;arrivée : {retirees.length} {retirees.length === 1 ? "arrivée retirée" : "arrivées retirées"} de la liste · Voir
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Prochaines échéances" className="space-y-2">
      {/* Même gabarit que « Sur place maintenant » et les jours de l'agenda (15 px gras, nombre en
          gris, calé à gauche) ; le bouton du mode retrait à droite, sur la même ligne. */}
      <div className="flex min-h-6 items-center gap-2">
        <h2 className="text-[0.9375rem] font-semibold">À régler avant l&apos;arrivée</h2>
        <span className="text-sm tabular-nums text-muted-foreground">· {visibles.length}</span>
        <button
          type="button"
          onClick={() => setRetrait((r) => !r)}
          aria-pressed={retrait}
          className={cn(
            "ml-auto inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium transition-colors",
            retrait ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {retrait ? "Terminé" : "Retirer"}
        </button>
      </div>
      {retrait ? (
        <p className="text-xs text-muted-foreground">
          Touchez une arrivée pour la retirer de la liste : la réservation ne change pas.
          {retirees.length > 0 ? " En grisé, celles déjà retirées : un toucher les remet." : ""}
        </p>
      ) : null}
      <div
        className={cn(
          "-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:block sm:overflow-hidden sm:rounded-2xl sm:border sm:bg-card sm:px-0 sm:pb-0",
          // Mode retrait sur téléphone : la croix dépasse du coin de la bulle, il lui faut un peu d'air.
          retrait && "max-sm:pt-2"
        )}
      >
        {affichees.map((l, i) => (
          <LigneEcheance
            key={l.reservationId}
            {...l}
            masqueePc={!retrait && !tout && i >= VISIBLES_PC}
            retrait={retrait ? (l.masquee ? "remettre" : "retirer") : null}
            onRetrait={() => changer(l)}
          />
        ))}
        {cachees.length > 0 && (
          <button
            type="button"
            onClick={() => setTout((t) => !t)}
            className="hidden w-full items-center justify-center gap-1 border-t py-2 text-xs text-muted-foreground transition-colors hover:text-foreground sm:flex"
          >
            {tout ? "Réduire" : `Voir plus · ${cachees.length} ${cachees.length === 1 ? "autre arrivée" : "autres arrivées"}`}
            <ChevronDown className={tout ? "h-3.5 w-3.5 rotate-180" : "h-3.5 w-3.5"} aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}
