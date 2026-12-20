"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "@/components/app/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { cn } from "@/lib/utils";
import { useDemandesEnAttente, useMessagesARepondre } from "@/lib/use-messages-a-repondre";
import { navItemsPourRole, isNavItemActive, mobileLabels, mobilePrimaryHrefs } from "@/components/app/nav-items";
import { useRoleAcces } from "@/components/app/role-provider";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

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
const caseClass = "relative flex h-12 w-full items-center justify-center rounded-full outline-none transition-[background-color,color,scale] active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/60 data-[pending=true]:bg-foreground/10 data-[pending=true]:text-foreground";
const caseActive = "bg-foreground/[0.12] text-foreground";
const caseInactive = "text-muted-foreground";
const pastilleClass = "absolute right-1/2 top-1.5 flex h-4 min-w-4 translate-x-[1.375rem] items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold leading-none text-primary-foreground ring-2 ring-background";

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
  const primaryItems = mobilePrimaryHrefs
    .map((href) => navItems.find((item) => item.href === href))
    .filter((item): item is (typeof navItems)[number] => Boolean(item));
  const overflowItems = navItems.filter((item) => !mobilePrimaryHrefs.includes(item.href));
  // « Nouvelle réservation » a sa propre case dans la barre : « Plus » ne s'allume pas pour elle.
  const isOverflowActive = overflowItems.some((item) => item.href !== "/reservations/nouvelle" && isNavItemActive(pathname, searchParams, item.href));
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
  // Après « Calendrier », avant « Messages » : le geste de création au milieu des pages du quotidien.
  const rangNouvelleResa = Math.min(2, primaryItems.length);
  const caseNouvelleResa = montrerNouvelleResa ? (
    <li className="min-w-0 flex-1">
      <Link href="/reservations/nouvelle" title="Nouvelle réservation" aria-label="Nouvelle réservation" aria-current={surNouvelleResa ? "page" : undefined} className={cn(caseClass, surNouvelleResa ? caseActive : caseInactive)}>
        <Logo size={30} className="rounded-[0.5625rem] shadow-[0_2px_8px_rgba(102,0,51,0.35)] dark:ring-1 dark:ring-white/15" />
      </Link>
    </li>
  ) : null;

  return (
    <>
      {/* 2026-12-20 au soir, Kamel (capture d'Instagram à l'appui) : « je veux une barre flottante
          pour les menus en bas, comme Instagram ». La bande pleine largeur collée au bord devient
          une capsule détachée des bords, translucide, avec une ombre ; les icônes seules, celle de
          la page ouverte dans une capsule pleine. Le <nav> lui-même ne capte aucun toucher : la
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
        <ul className="pointer-events-auto flex w-full max-w-md items-center gap-0.5 rounded-full border border-black/[0.06] bg-background/85 p-1.5 shadow-[0_10px_30px_-6px_rgba(15,10,13,0.28),0_2px_6px_rgba(15,10,13,0.08)] backdrop-blur-xl dark:border-white/10 dark:bg-[#231d21]/85 dark:shadow-[0_10px_30px_-6px_rgba(0,0,0,0.7)]">
          {primaryItems.map((item, rang) => {
            const active = isNavItemActive(pathname, searchParams, item.href);
            const Icon = item.icon;
            const badgeCount = item.href === "/chat" ? unreadChatCount : item.href === "/demandes" ? demandesEnAttente : 0;
            const nom = mobileLabels[item.href] ?? item.label;
            return (
              <Fragment key={item.href}>
                {rang === rangNouvelleResa ? caseNouvelleResa : null}
                <li className="min-w-0 flex-1">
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
            <li className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setOpen(true)}
                title="Plus"
                aria-label={overflowHasUnread ? `Plus, ${overflowBadge} en attente` : "Plus"}
                aria-haspopup="dialog"
                className={cn(caseClass, isOverflowActive ? caseActive : caseInactive)}
              >
                <MoreHorizontal className="h-[1.375rem] w-[1.375rem] shrink-0" strokeWidth={isOverflowActive ? 2.25 : 1.9} aria-hidden />
                {overflowHasUnread ? <span className={pastilleClass}>{overflowBadge}</span> : null}
              </button>
            </li>
          )}
        </ul>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="md:hidden">
          <SheetHeader>
            <SheetTitle>Plus</SheetTitle>
          </SheetHeader>
          {/* 2026-12-04 : une grille d'icônes sur trois colonnes au lieu d'une longue liste à
              faire défiler — tout le menu tient sur un écran de téléphone. */}
          <ul className="grid grid-cols-3 gap-2 px-4 pb-safe-or-6">
            {overflowItems.map((item) => {
              const active = isNavItemActive(pathname, searchParams, item.href);
              const Icon = item.icon;
              const badgeCount = item.href === "/chat" ? unreadChatCount : item.href === "/demandes" ? demandesEnAttente : 0;
              return (
                <li key={item.href} className="min-w-0">
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "relative flex h-full min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 py-2.5 text-center text-xs font-medium leading-tight transition-colors data-[pending=true]:bg-primary/10 data-[pending=true]:text-primary",
                      active ? "bg-primary/10 text-primary" : "bg-muted/50 text-foreground active:bg-muted"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="line-clamp-2">{item.label}</span>
                    {badgeCount > 0 ? (
                      <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] font-semibold text-primary-foreground">
                        {badgeCount}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
