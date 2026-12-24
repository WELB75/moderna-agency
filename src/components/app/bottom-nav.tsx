"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/components/app/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Map as Carte, Menu } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { cn } from "@/lib/utils";
import { useDemandesEnAttente, useMessagesARepondre } from "@/lib/use-messages-a-repondre";
import { navItemsPourRole, isNavItemActive, mobileLabels, mobilePrimaryHrefs } from "@/components/app/nav-items";
import { useRoleAcces } from "@/components/app/role-provider";
import { menuVisible } from "@/lib/acces-roles";
import { MenuTiroir } from "@/components/app/menu-tiroir";
import { DockEditeur, type CaseDock } from "@/components/app/dock-editeur";
import { DOCK_CLE, nettoyerDock } from "@/lib/dock-regles";

// Vrai tant que le clavier du téléphone est sorti. La barre est fixée en bas de la page, et sur
// iPhone le clavier ne redimensionne pas la page : pendant la saisie, une barre fixée en bas se
// retrouve cachée derrière le clavier ou, dès qu'on fait défiler, flottante au milieu de la zone
// visible (Kamel, 2026-12-20 : « parfois quand je scrolle elle reste figée au milieu de mon
// écran »). On la retire donc le temps de la saisie, comme le font les apps.
// Deux conditions ensemble, pour ne jamais la perdre : un champ de saisie a la main ET la zone
// visible est nettement plus basse que d'habitude. Un champ resté sélectionné clavier fermé, ou
// une zone visible restée rétrécie sans champ sélectionné, ne cachent pas la barre.
function useClavierOuvert(): boolean {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !window.matchMedia("(pointer: coarse)").matches) return;
    let hauteurRepos = vv.height;
    const SANS_CLAVIER = ["checkbox", "radio", "button", "submit", "reset", "range", "file", "color", "image"];
    function champSaisie(): boolean {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement)) return false;
      if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
      return el instanceof HTMLInputElement && !SANS_CLAVIER.includes(el.type);
    }
    function evaluer() {
      if (!vv) return;
      // Hors zoom, la plus grande hauteur vue est celle sans clavier.
      if (vv.scale <= 1.01 && vv.height > hauteurRepos) hauteurRepos = vv.height;
      setOuvert(champSaisie() && vv.height < hauteurRepos - 120);
    }
    // Le clavier met un instant à sortir ou à rentrer après le changement de champ.
    let minuterie: number | undefined;
    function plusTard() {
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(evaluer, 150);
    }
    vv.addEventListener("resize", evaluer);
    document.addEventListener("focusin", plusTard);
    document.addEventListener("focusout", plusTard);
    return () => {
      window.clearTimeout(minuterie);
      vv.removeEventListener("resize", evaluer);
      document.removeEventListener("focusin", plusTard);
      document.removeEventListener("focusout", plusTard);
    };
  }, []);
  return ouvert;
}

// Case de la barre : une icône dans une capsule, sans mot dessous (le nom est lu par les lecteurs
// d'écran et s'affiche au survol). La page ouverte a sa capsule pleine.
const caseClass = "relative flex h-11 w-full items-center justify-center rounded-full outline-none transition-[background-color,color,scale] active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/60 data-[pending=true]:bg-foreground/10 data-[pending=true]:text-foreground";
// Largeur d'une case : 44 px, ou moins sur un écran très étroit pour que les sept cases tiennent
// toujours dans la largeur (rien ne dépasse).
const caseLargeur = "w-[min(2.75rem,calc((100vw-3rem)/7))] shrink-0";
const caseActive = "bg-foreground/[0.12] text-foreground";
const caseInactive = "text-foreground/70";
const pastilleClass = "absolute right-1/2 top-1.5 flex h-4 min-w-4 translate-x-[1.375rem] items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold leading-none text-primary-foreground ring-2 ring-background";

// Choix de la barre, gardé sur cet appareil (localStorage). Lu avec useSyncExternalStore : le
// serveur et le premier affichage montrent la barre par défaut, sans saut ni erreur d'hydratation.
const EVENEMENT_DOCK = "sh-dock-change";
function abonnerDock(rappel: () => void) {
  window.addEventListener("storage", rappel);
  window.addEventListener(EVENEMENT_DOCK, rappel);
  return () => {
    window.removeEventListener("storage", rappel);
    window.removeEventListener(EVENEMENT_DOCK, rappel);
  };
}
function lireDock(): string | null {
  try {
    return window.localStorage.getItem(DOCK_CLE);
  } catch {
    return null;
  }
}
function ecrireDock(valeur: string | null) {
  try {
    if (valeur === null) window.localStorage.removeItem(DOCK_CLE);
    else window.localStorage.setItem(DOCK_CLE, valeur);
  } catch {
    // stockage refusé (navigation privée) : le choix ne sera pas gardé
  }
  window.dispatchEvent(new Event(EVENEMENT_DOCK));
}

const DUREE_APPUI_LONG_MS = 500;

export function BottomNav() {
  // Pastille "Messages" : conversations en attente de réponse (WhatsApp, Airbnb, Booking.com).
  const unreadChatCount = useMessagesARepondre();
  const demandesEnAttente = useDemandesEnAttente();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const clavierOuvert = useClavierOuvert();

  const role = useRoleAcces();
  const navItems = navItemsPourRole(role);
  // Carte du personnel : l'onglet « Carte » de « Ménages et équipe », en plein écran.
  const HREF_CARTE = "/personnel?onglet=carte";
  const montrerCarte = menuVisible(role, HREF_CARTE);
  // Pages que chaque personne peut mettre dans sa barre (hors « Nouvelle réservation », qui est le logo).
  const candidats: CaseDock[] = [
    ...navItems.filter((i) => !i.action).map((i) => ({ href: i.href, nom: mobileLabels[i.href] ?? i.label, icone: i.icon })),
    ...(montrerCarte ? [{ href: HREF_CARTE, nom: "Carte de l'équipe", icone: Carte }] : []),
  ];
  const dispoHrefs = candidats.map((c) => c.href);
  const brutDock = useSyncExternalStore(abonnerDock, lireDock, () => null);
  const dock = nettoyerDock(brutDock, dispoHrefs, [...mobilePrimaryHrefs, ...(montrerCarte ? [HREF_CARTE] : [])]);
  const primaryItems = dock.map((href) => candidats.find((c) => c.href === href)).filter((c): c is CaseDock => Boolean(c));
  const overflowItems = navItems.filter((item) => !dock.includes(item.href));
  const [editeur, setEditeur] = useState(false);
  // Appui long (500 ms) sur la barre : ouvre « Personnaliser la barre » et annule le clic qui suit.
  const minuteurAppui = useRef<number | undefined>(undefined);
  const departAppui = useRef<{ x: number; y: number } | null>(null);
  const appuiLongFait = useRef(false);
  const annulerAppui = useCallback(() => {
    window.clearTimeout(minuteurAppui.current);
    departAppui.current = null;
  }, []);
  function commencerAppui(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    appuiLongFait.current = false;
    departAppui.current = { x: e.clientX, y: e.clientY };
    window.clearTimeout(minuteurAppui.current);
    minuteurAppui.current = window.setTimeout(() => {
      appuiLongFait.current = true;
      departAppui.current = null;
      if (typeof navigator.vibrate === "function") navigator.vibrate(15);
      setEditeur(true);
    }, DUREE_APPUI_LONG_MS);
  }
  function bougerAppui(e: React.PointerEvent) {
    const d = departAppui.current;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) annulerAppui();
  }
  useEffect(() => () => window.clearTimeout(minuteurAppui.current), []);
  // « Nouvelle réservation » et la carte de l'équipe ont leur propre case dans la barre : « Menu » ne s'allume pas pour elles.
  const isOverflowActive = overflowItems.some((item) => item.href !== "/reservations/nouvelle" && isNavItemActive(pathname, searchParams, item.href)) && !(pathname === "/personnel" && searchParams.get("onglet") === "carte" && !dock.includes(HREF_CARTE));
  const overflowBadge = (unreadChatCount > 0 && overflowItems.some((item) => item.href === "/chat") ? unreadChatCount : 0) + (overflowItems.some((item) => item.href === "/demandes") ? demandesEnAttente : 0);
  const overflowHasUnread = overflowBadge > 0;

  // « Nouvelle réservation » en un geste (Kamel, 2026-12-04). D'abord un gros « + » flottant
  // au-dessus de la barre ; il recouvrait le contenu, il a fallu le limiter à l'accueil et au
  // calendrier (2026-12-15), puis le faire disparaître au défilement (2026-12-18). 2026-12-20,
  // Kamel : « le + j'aime pas, il prend trop de place, il faut utiliser le logo Superhosts au lieu
  // du + ». Le logo Superhosts a donc sa case dans la barre, à la même hauteur que les autres
  // icônes. Il ne recouvre plus rien, ne bouge plus, et il est là sur toutes les pages.
  // « Nouvelle réservation » reste aussi dans la grille « Plus » ci-dessous (navItemsPourRole la garde).
  const montrerNouvelleResa = role !== "proprietaire" && role !== "prestataire";
  const surNouvelleResa = pathname === "/reservations/nouvelle";
  // 2026-12-21, Kamel : « l'icône réservation, faut qu'elle soit au centre, donc on va ajouter
  // l'icône carte pour avoir la carte des femmes de ménage et cuisinières ». Sept cases : Accueil,
  // Calendrier, Messages, [Nouvelle réservation], Devis, Carte, Menu — trois de chaque côté du logo.
  const rangNouvelleResa = Math.min(3, primaryItems.length);
  const caseNouvelleResa = montrerNouvelleResa ? (
    <li className={caseLargeur}>
      <Link href="/reservations/nouvelle" title="Nouvelle réservation" aria-label="Nouvelle réservation" aria-current={surNouvelleResa ? "page" : undefined} className={cn(caseClass, surNouvelleResa ? caseActive : caseInactive)}>
        <Logo size={28} className="rounded-[0.5625rem] shadow-[0_2px_8px_rgba(102,0,51,0.35)] dark:ring-1 dark:ring-white/15" />
      </Link>
    </li>
  ) : null;

  return (
    <>
      {/* 2026-12-20 au soir, Kamel (capture d'Instagram à l'appui) : « je veux une barre flottante
          pour les menus en bas, comme Instagram ». La bande pleine largeur collée au bord devient
          une capsule détachée des bords, translucide, avec une ombre ; les icônes seules, celle de
          la page ouverte dans une capsule pleine. 2026-12-21 : « trop large [...] faut qu'elle soit
          translucide comme sur Instagram » — des cases de largeur fixe (la capsule fait la largeur
          de ses icônes, plus celle de l'écran) et un fond à moitié transparent sur flou fort. Le <nav> lui-même ne capte aucun toucher : la
          page reste utilisable à gauche et à droite de la capsule.
          Elle se retire pendant la saisie au clavier (useClavierOuvert). */}
      <nav
        aria-label="Menu principal"
        className={cn(
          "pb-barre pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 transition-[translate,opacity] duration-200 md:hidden print:hidden",
          clavierOuvert && "translate-y-[160%] opacity-0"
        )}
        inert={clavierOuvert}
      >
        <ul
          onPointerDown={commencerAppui}
          onPointerMove={bougerAppui}
          onPointerUp={annulerAppui}
          onPointerCancel={annulerAppui}
          onPointerLeave={annulerAppui}
          onContextMenu={(e) => e.preventDefault()}
          onClickCapture={(e) => {
            if (appuiLongFait.current) {
              e.preventDefault();
              e.stopPropagation();
              appuiLongFait.current = false;
            }
          }}
          className="pointer-events-auto flex touch-manipulation select-none items-center gap-0.5 [-webkit-touch-callout:none] rounded-full border border-black/[0.07] bg-white/60 p-1.5 shadow-[0_10px_30px_-6px_rgba(15,10,13,0.28),0_2px_6px_rgba(15,10,13,0.08)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/[0.12] dark:bg-[#2a2327]/60 dark:shadow-[0_10px_30px_-6px_rgba(0,0,0,0.7)]">
          {primaryItems.map((item, rang) => {
            const active = isNavItemActive(pathname, searchParams, item.href);
            const Icon = item.icone;
            const badgeCount = item.href === "/chat" ? unreadChatCount : item.href === "/demandes" ? demandesEnAttente : 0;
            const nom = item.nom;
            return (
              <Fragment key={item.href}>
                {rang === rangNouvelleResa ? caseNouvelleResa : null}
                <li className={caseLargeur}>
                  <Link href={item.href} title={nom} aria-label={badgeCount > 0 ? `${nom}, ${badgeCount} en attente` : nom} aria-current={active ? "page" : undefined} className={cn(caseClass, active ? caseActive : caseInactive)}>
                    <Icon className="h-[1.375rem] w-[1.375rem] shrink-0" strokeWidth={active ? 2.25 : 1.9} aria-hidden />
                    {badgeCount > 0 ? <span className={pastilleClass}>{badgeCount}</span> : null}
                  </Link>
                </li>
              </Fragment>
            );
          })}
          {primaryItems.length <= rangNouvelleResa ? caseNouvelleResa : null}
          {overflowItems.length > 0 && (
            <li className={caseLargeur}>
              <button
                type="button"
                onClick={() => setOpen(true)}
                title="Menu"
                aria-label={overflowHasUnread ? `Menu, ${overflowBadge} en attente` : "Menu"}
                aria-expanded={open}
                aria-haspopup="dialog"
                className={cn(caseClass, isOverflowActive ? caseActive : caseInactive)}
              >
                <Menu className="h-[1.375rem] w-[1.375rem] shrink-0" strokeWidth={isOverflowActive ? 2.25 : 1.9} aria-hidden />
                {overflowHasUnread ? <span className={pastilleClass}>{overflowBadge}</span> : null}
              </button>
            </li>
          )}
        </ul>
      </nav>

      {/* « Plus » n'ouvre plus une grille d'icônes : le menu complet sort en tiroir de la gauche
          (au bouton, ou en glissant le doigt vers la droite sur la page). */}
      <DockEditeur ouvert={editeur} onFermer={() => setEditeur(false)} dock={dock} candidats={candidats} onChanger={(d) => ecrireDock(JSON.stringify(d))} onReinitialiser={() => ecrireDock(null)} />
      <MenuTiroir role={role} ouvert={open} onOuvert={setOpen} pastilles={{ "/chat": unreadChatCount, "/demandes": demandesEnAttente }} />
    </>
  );
}
