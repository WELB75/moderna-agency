"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ChevronDown, ConciergeBell, PlaneLanding, TriangleAlert } from "lucide-react";
import Link from "@/components/app/link";
import { toast } from "sonner";
import { LigneEcheance, type LigneEcheanceProps } from "@/components/app/ligne-echeance";
import { definirEcheanceMasquee } from "@/lib/actions/echeances-masquees";
import { cn } from "@/lib/utils";
import { compteurSectionClass, panneauUniClass, panneauUniIconeClass } from "@/components/app/dashboard-ui";

// Bloc « Avant l'arrivée » : les N premières lignes puis « Voir plus · N autres
// arrivées » (le bloc doit rester de la hauteur des tuiles Arrivées / Départs / Sur place, pas
// quatre rangées de cartes — Fouad, 2026-10-31) ; avec la fenêtre de 20 jours (Fouad, 2026-11-01)
// la liste cachée peut dépasser 10 lignes, donc le libellé du bouton donne juste le nombre, sans
// énumérer les villas. Les retards sont en tête, donc visibles sans déplier.
//
// 2026-12-20, Kamel : « c'est pas cohérent car ça dépasse, j'aime quand tout est propre et que rien
// ne dépasse ». Sur téléphone, la bande de bulles à faire défiler de côté (la dernière toujours
// coupée par le bord de l'écran) est remplacée par le même bloc que sur ordinateur : un cadre, des
// lignes, « Voir plus ». C'est aussi le gabarit d'« Espace voyageur », juste dessous.
//
// Même jour : « donne-nous la possibilité de supprimer ceux qu'on souhaite avant l'arrivée, par
// exemple villa Gaspard ne sert à rien là ». Un bouton « Retirer » à droite du titre passe la liste
// en mode retrait : chaque arrivée porte une croix, un toucher la retire de la liste pour toute
// l'équipe (la réservation n'est pas touchée). Celles déjà retirées réapparaissent en grisé dans
// ce mode, un toucher les remet. Hors de ce mode, un toucher ouvre la réservation, comme avant.

// Kamel, 2026-12-09 : « mets-en que 3 principaux, ensuite on descend pour les autres ».
// Kamel, 2026-12-27 : deux lignes, puis « Voir plus » (gagner de la place).
const VISIBLES = 2;

// enRetard : limite J-1 dépassée au chargement de la page (compté dans le titre).
export type LigneListe = LigneEcheanceProps & { masquee: boolean; enRetard?: boolean };

// Les propriétés de la ligne, sans celles qui ne servent qu'à la liste.
function ligneProps(l: LigneListe): LigneEcheanceProps {
  const { masquee, enRetard, ...reste } = l;
  void masquee;
  void enRetard;
  return reste;
}

export function ListeEcheances({ lignes, extrasScore }: { lignes: LigneListe[]; extrasScore?: { avec: number; total: number } }) {
  const [tout, setTout] = useState(false);
  const [retrait, setRetrait] = useState(false);
  const [, startTransition] = useTransition();
  // Retirer / remettre : la ligne bouge tout de suite, l'enregistrement suit.
  const [etat, basculer] = useOptimistic(lignes, (courant, action: { id: string; masquee: boolean }) =>
    courant.map((l) => (l.reservationId === action.id ? { ...l, masquee: action.masquee } : l))
  );

  const visibles = etat.filter((l) => !l.masquee);
  const retirees = etat.filter((l) => l.masquee);
  const nbRetards = visibles.filter((l) => l.enRetard).length;
  // En mode retrait : d'abord celles de la liste, puis celles déjà retirées (à remettre).
  const affichees = retrait ? [...visibles, ...retirees] : visibles;
  const cachees = retrait ? [] : visibles.slice(VISIBLES);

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
          Avant l&apos;arrivée : {retirees.length} {retirees.length === 1 ? "arrivée retirée" : "arrivées retirées"} de la liste · Voir
        </button>
      </section>
    );
  }

  return (
    // 2026-12-20 au soir (Kamel : « garde que l'Espace voyageur comme ça, le reste mets des fonds
    // unis ») : un panneau uni, titre à l'intérieur, comme « Sur place maintenant ».
    <section aria-label="Prochaines échéances" className={panneauUniClass}>
      {/* Même gabarit que « Sur place maintenant » : l'icône dans un rond, le titre 15 px gras, le
          nombre ; le bouton du mode retrait à droite, sur la même ligne. */}
      <div className="flex min-h-8 items-center gap-x-2 pb-1.5 pl-4 pr-2 pt-2.5">
        <span className={panneauUniIconeClass}>
          <PlaneLanding className="h-3.5 w-3.5" aria-hidden />
        </span>
        {/* 2026-12-21, Fouad : « À régler avant l'arrivée » était coupé sur téléphone : titre raccourci. */}
        <h2 className="min-w-0 truncate text-[0.9375rem] font-semibold">Avant l&apos;arrivée</h2>
        <span className={compteurSectionClass}>{visibles.length}</span>
        {/* Les retards se comptent dès le titre, en rouge plein (Kamel, 2026-12-21 : « faut vraiment
            mettre l'urgence en valeur »). */}
        {nbRetards > 0 ? (
          <span className="inline-flex h-[1.375rem] shrink-0 items-center gap-1 rounded-full bg-red-600 px-2 text-xs font-semibold leading-none text-white sm:bg-red-500/10 sm:font-medium sm:text-red-600 sm:dark:text-red-400">
            <TriangleAlert className="h-3 w-3" aria-hidden />
            {nbRetards}
            <span className="max-sm:sr-only">en retard</span>
          </span>
        ) : null}
        {/* Défi extras : combien d'arrivées à venir ont déjà un extra. Sur téléphone, dessous. */}
        {extrasScore && extrasScore.total > 0 ? (
          <Link href="/extras" className="hidden h-[1.375rem] shrink-0 items-center gap-1 rounded-full border px-2 text-xs font-medium tabular-nums text-muted-foreground transition-colors hover:text-foreground sm:inline-flex" title="Arrivées à venir avec au moins un extra (voir le défi extras)">
            <ConciergeBell className={cn("h-3 w-3", extrasScore.avec > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")} aria-hidden />
            Extras {extrasScore.avec}/{extrasScore.total}
          </Link>
        ) : null}
        <button
          type="button"
          onClick={() => setRetrait((r) => !r)}
          aria-pressed={retrait}
          className={cn(
            "ml-auto inline-flex h-8 items-center rounded-full px-3 text-xs font-medium transition-colors",
            retrait ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {retrait ? "Terminé" : "Retirer"}
        </button>
      </div>
      {extrasScore && extrasScore.total > 0 && !retrait ? (
        <Link href="/extras" className="flex items-center gap-1.5 px-4 pb-2 text-xs tabular-nums text-muted-foreground sm:hidden">
          <ConciergeBell className={cn("h-3.5 w-3.5", extrasScore.avec > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")} aria-hidden />
          Extras : {extrasScore.avec} arrivée{extrasScore.avec > 1 ? "s" : ""} sur {extrasScore.total}
        </Link>
      ) : null}
      {retrait ? (
        <p className="px-4 pb-2 text-xs text-muted-foreground">
          Touchez une arrivée pour la retirer de la liste.
          {retirees.length > 0 ? " En grisé : déjà retirée, un toucher la remet." : ""}
        </p>
      ) : null}
      <div className="border-t">
        {affichees.map((l, i) => (
          <LigneEcheance
            key={l.reservationId}
            {...ligneProps(l)}
            masquee={!retrait && !tout && i >= VISIBLES}
            retrait={retrait ? (l.masquee ? "remettre" : "retirer") : null}
            onRetrait={() => changer(l)}
          />
        ))}
        {cachees.length > 0 && (
          <button
            type="button"
            onClick={() => setTout((t) => !t)}
            className="flex w-full items-center justify-center gap-1 py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground sm:py-2"
          >
            {tout ? "Réduire" : `Voir plus · ${cachees.length} ${cachees.length === 1 ? "autre arrivée" : "autres arrivées"}`}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", tout && "rotate-180")} aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}
