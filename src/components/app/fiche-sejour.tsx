"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// Fiche d'un séjour (2026-12-20, Kamel : « quand on ouvre l'onglet client j'aimerais que tout soit
// beaucoup plus clair, change complètement le design […] comme les plus grands, de la cohérence et
// du dynamisme »).
//
// Avant, chaque carte de l'accueil se dépliait sur place (<details>) : le détail d'un séjour
// poussait toute la page, se retrouvait coincé dans la largeur de sa ligne, et deux cartes côte à
// côte ne pouvaient pas s'ouvrir proprement. Désormais la carte est une tuile, et un toucher ouvre
// la fiche dans un panneau à part, comme dans une app de téléphone :
// - téléphone : une feuille qui monte du bas de l'écran, poignée en haut, qu'on referme en la
//   tirant vers le bas, en touchant à côté, avec la croix ou avec le bouton « retour » ;
// - ordinateur : un volet qui glisse depuis la droite, la page reste visible derrière.
//
// Le détail est toujours préparé par le serveur ; il n'entre dans la page qu'à l'ouverture (comme
// l'ancienne carte repliable, pour que l'accueil reste léger à faire défiler). Les animations
// vivent dans globals.css (.fiche-sejour-*), coupées si l'appareil demande moins de mouvement.
export function FicheSejour({
  titre,
  tuile,
  tuileClassName,
  entete,
  pied,
  children,
}: {
  // Nom lu par les lecteurs d'écran (« Villa Gaspard, Sandrine Choukroun »).
  titre: string;
  // Contenu de la tuile toujours affichée dans la page.
  tuile: React.ReactNode;
  tuileClassName?: string;
  // En-tête fixe de la fiche (logement, voyageur) ; la croix est ajoutée ici.
  entete: React.ReactNode;
  // Pied fixe : l'action principale du moment (« Valider le check-in »). Absent : pas de pied.
  pied?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  // Une entrée d'historique est posée à l'ouverture : le bouton « retour » du téléphone referme la
  // fiche au lieu de quitter l'accueil.
  const entreeHistorique = useRef(false);
  const feuille = useRef<HTMLDivElement>(null);
  const glisse = useRef<{ y: number; t: number; dy: number } | null>(null);

  const ouvrir = useCallback(() => {
    setOuvert(true);
    try {
      window.history.pushState({ ficheSejour: true }, "");
      entreeHistorique.current = true;
    } catch {
      entreeHistorique.current = false;
    }
  }, []);

  const fermer = useCallback(() => {
    setOuvert(false);
    if (entreeHistorique.current) {
      entreeHistorique.current = false;
      window.history.back();
    }
  }, []);

  useEffect(() => {
    function retour() {
      if (!entreeHistorique.current) return;
      entreeHistorique.current = false;
      setOuvert(false);
    }
    window.addEventListener("popstate", retour);
    return () => window.removeEventListener("popstate", retour);
  }, []);

  // Tirer la feuille vers le bas pour la refermer (téléphone seulement, depuis la poignée ou
  // l'en-tête, jamais depuis un bouton).
  function debutGlisse(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" || window.matchMedia("(min-width: 768px)").matches) return;
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    glisse.current = { y: e.clientY, t: e.timeStamp, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (feuille.current) feuille.current.style.transition = "none";
  }
  function mouvementGlisse(e: React.PointerEvent<HTMLDivElement>) {
    const g = glisse.current;
    if (!g || !feuille.current) return;
    g.dy = Math.max(0, e.clientY - g.y);
    feuille.current.style.transform = `translateY(${g.dy}px)`;
  }
  function finGlisse(e: React.PointerEvent<HTMLDivElement>) {
    const g = glisse.current;
    const el = feuille.current;
    glisse.current = null;
    if (!g || !el) return;
    const vitesse = g.dy / Math.max(1, e.timeStamp - g.t);
    if (g.dy > 120 || (g.dy > 40 && vitesse > 0.6)) {
      // La fermeture repart de là où le doigt a lâché la feuille (voir fiche-sejour-descend).
      el.style.setProperty("--fiche-depart", `${g.dy}px`);
      el.style.transition = "";
      el.style.transform = "";
      fermer();
    } else {
      el.style.transition = "transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)";
      el.style.transform = "";
    }
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-label={`Ouvrir la fiche : ${titre}`}
        onClick={(e) => {
          // Un bouton ou un lien posé dans la tuile (WhatsApp…) garde son propre geste.
          const controle = (e.target as HTMLElement).closest("a, button, input, select, [role='button']");
          if (controle && controle !== e.currentTarget) return;
          ouvrir();
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            ouvrir();
          }
        }}
        className={cn("fiche-sejour-tuile cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/60", tuileClassName)}
      >
        {tuile}
      </div>

      <DialogPrimitive.Root
        open={ouvert}
        onOpenChange={(o) => {
          if (!o) fermer();
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fiche-sejour-voile fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px]" />
          <DialogPrimitive.Content
            ref={feuille}
            aria-describedby={undefined}
            // Le focus reste sur la feuille : pas de clavier ni d'infobulle qui s'ouvre tout seul.
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              feuille.current?.focus();
            }}
            tabIndex={-1}
            className={cn(
              "fiche-sejour fixed z-50 flex flex-col overflow-hidden bg-background text-foreground shadow-2xl outline-none",
              // Téléphone : feuille qui monte du bas, coins hauts arrondis.
              "inset-x-0 bottom-0 max-h-[94dvh] rounded-t-[1.75rem] border-t border-border",
              // Ordinateur : volet à droite, sur toute la hauteur.
              "md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[min(40rem,94vw)] md:rounded-none md:rounded-l-[1.5rem] md:border-l md:border-t-0"
            )}
          >
            <DialogPrimitive.Title className="sr-only">{titre}</DialogPrimitive.Title>

            {/* En-tête fixe : poignée (téléphone), logement et voyageur, croix. */}
            <div
              onPointerDown={debutGlisse}
              onPointerMove={mouvementGlisse}
              onPointerUp={finGlisse}
              onPointerCancel={finGlisse}
              className="relative shrink-0 touch-none border-b border-border bg-background/95 px-4 pb-3 pt-2.5 backdrop-blur md:touch-auto md:px-5 md:pt-4"
            >
              <span className="mx-auto mb-2.5 block h-1 w-9 rounded-full bg-foreground/15 md:hidden" aria-hidden />
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">{entete}</div>
                <DialogPrimitive.Close
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95"
                  aria-label="Fermer la fiche"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>
            </div>

            {/* Corps défilant. */}
            <div className="fiche-sejour-corps min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/40">{children}</div>

            {pied ? <div className="shrink-0 border-t border-border bg-background/95 px-4 pb-safe-or-4 pt-3 backdrop-blur md:px-5">{pied}</div> : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
