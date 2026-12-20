"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  // Adresse de la page à l'ouverture : sert à savoir si l'entrée posée est encore la nôtre.
  const adresse = useRef("");
  const router = useRouter();
  const declencheur = useRef<HTMLButtonElement>(null);
  const feuille = useRef<HTMLDivElement>(null);
  const glisse = useRef<{ y: number; t: number; dy: number } | null>(null);

  const ouvrir = useCallback(() => {
    setOuvert(true);
    try {
      window.history.pushState({ ficheSejour: true }, "");
      entreeHistorique.current = true;
      adresse.current = window.location.pathname + window.location.search;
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

  // La tuile peut disparaître fiche ouverte (check-in validé : l'arrivée passe dans « Sur place » ;
  // réservation supprimée ou déplacée). L'entrée d'historique posée à l'ouverture est alors
  // retirée, sinon le « retour » suivant ne ferait rien de visible. Pas si on a changé de page :
  // là, l'entrée n'est plus la nôtre.
  useEffect(
    () => () => {
      if (entreeHistorique.current && window.location.pathname + window.location.search === adresse.current) {
        entreeHistorique.current = false;
        window.history.back();
      }
    },
    []
  );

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
      {/* Un vrai bouton couvre toute la tuile ; le contenu est posé par-dessus et laisse passer le
          toucher, sauf ses propres boutons et liens (WhatsApp…) qui gardent leur geste. Pas de
          bouton dans un bouton, et le contenu reste lu tel quel par les lecteurs d'écran. */}
      <div className={cn("fiche-sejour-tuile relative cursor-pointer select-none", tuileClassName)}>
        <button
          ref={declencheur}
          type="button"
          aria-haspopup="dialog"
          aria-label={`Ouvrir la fiche : ${titre}`}
          onClick={ouvrir}
          className="absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
        <div className="pointer-events-none relative h-full [&_a]:pointer-events-auto [&_button]:pointer-events-auto">{tuile}</div>
      </div>

      <DialogPrimitive.Root
        open={ouvert}
        onOpenChange={(o) => {
          if (!o) fermer();
        }}
      >
        <DialogPrimitive.Portal>
          {/* Flou du fond seulement sur ordinateur : sur téléphone il fait saccader la montée de la feuille. */}
          <DialogPrimitive.Overlay className="fiche-sejour-voile fixed inset-0 z-50 bg-black/55 md:bg-black/45 md:backdrop-blur-[3px]" />
          <DialogPrimitive.Content
            ref={feuille}
            aria-describedby={undefined}
            // Le focus reste sur la feuille : pas de clavier ni d'infobulle qui s'ouvre tout seul.
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              feuille.current?.focus();
            }}
            // À la fermeture, le focus revient sur la tuile d'où l'on vient.
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              declencheur.current?.focus({ preventScroll: true });
            }}
            // Un lien interne suivi depuis la fiche (Logement, contrat, maintenance…) remplace
            // l'entrée d'historique de la fiche au lieu d'en empiler une : un seul « retour »
            // ramène à l'accueil.
            onClickCapture={(e) => {
              const lien = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href^='/']");
              if (!lien || lien.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || !entreeHistorique.current) return;
              e.preventDefault();
              entreeHistorique.current = false;
              router.replace(lien.getAttribute("href")!);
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
              className="relative shrink-0 touch-none border-b border-border bg-background px-4 pb-3 pt-2.5 md:touch-auto md:px-5 md:pt-4"
            >
              <span className="mx-auto mb-2.5 block h-1 w-9 rounded-full bg-foreground/15 md:hidden" aria-hidden />
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">{entete}</div>
                <DialogPrimitive.Close
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95"
                  aria-label="Fermer la fiche"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>
            </div>

            {/* Corps défilant. */}
            <div className="fiche-sejour-corps min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/40">{children}</div>

            {pied ? <div className="shrink-0 border-t border-border bg-background px-4 pb-safe-or-4 pt-3 md:px-5">{pied}</div> : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
