"use client";

import { Fragment, useState } from "react";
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

export function BottomNav() {
  // Pastille "Messages" : conversations en attente de réponse (WhatsApp, Airbnb, Booking.com).
  const unreadChatCount = useMessagesARepondre();
  const demandesEnAttente = useDemandesEnAttente();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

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
  // du + ». Il n'y a donc plus de bouton flottant : le logo Superhosts a sa case dans la barre, à la
  // même hauteur que les autres icônes, avec son mot dessous. Il ne recouvre plus rien, ne bouge
  // plus, et il est là sur toutes les pages.
  // « Nouvelle réservation » reste aussi dans la grille « Plus » ci-dessous (navItemsPourRole la garde).
  const montrerNouvelleResa = role !== "proprietaire" && role !== "prestataire";
  const surNouvelleResa = pathname === "/reservations/nouvelle";
  // Après « Calendrier », avant « Messages » : le geste de création au milieu des pages du quotidien.
  const rangNouvelleResa = Math.min(2, primaryItems.length);
  const caseNouvelleResa = montrerNouvelleResa ? (
    <li className="min-w-0 flex-1">
      <Link
        href="/reservations/nouvelle"
        title="Nouvelle réservation"
        aria-label="Nouvelle réservation"
        className={cn(
          "flex flex-col items-center gap-1 px-1 py-2 text-[0.6875rem] font-medium leading-none transition-[color,scale] active:scale-95 data-[pending=true]:text-primary",
          surNouvelleResa ? "text-primary" : "text-muted-foreground"
        )}
      >
        <span className="flex h-7 items-center justify-center">
          <Logo size={28} className="rounded-[0.5rem] shadow-[0_2px_8px_rgba(102,0,51,0.35)] dark:ring-1 dark:ring-white/15" />
        </span>
        <span className="w-full truncate text-center">Réserver</span>
      </Link>
    </li>
  ) : null;

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/85 pb-safe backdrop-blur-xl md:hidden print:hidden"
      >
        <ul className="flex items-stretch justify-around">
          {primaryItems.map((item, rang) => {
            const active = isNavItemActive(pathname, searchParams, item.href);
            const Icon = item.icon;
            const badgeCount = item.href === "/chat" ? unreadChatCount : item.href === "/demandes" ? demandesEnAttente : 0;
            return (
              <Fragment key={item.href}>
              {rang === rangNouvelleResa ? caseNouvelleResa : null}
              <li className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center gap-1 px-1 py-2 text-[0.6875rem] font-medium leading-none transition-colors active:bg-muted/60 data-[pending=true]:text-primary",
                    active ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  {/* Pastille derrière l'icône de la page ouverte : on sait où l'on est sans lire. */}
                  <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-primary/15")}>
                    <Icon className="h-5 w-5 shrink-0" />
                    {badgeCount > 0 ? (
                      <span className="absolute right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[0.625rem] font-semibold text-primary-foreground">
                        {badgeCount}
                      </span>
                    ) : null}
                  </span>
                  <span className="w-full truncate text-center">{mobileLabels[item.href] ?? item.label}</span>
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
                className={cn(
                  "flex w-full flex-col items-center gap-1 px-1 py-2 text-[0.6875rem] font-medium leading-none transition-colors",
                  isOverflowActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", isOverflowActive && "bg-primary/15")}>
                  <MoreHorizontal className="h-5 w-5 shrink-0" />
                  {overflowHasUnread ? (
                    <span className="absolute -right-1.5 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[0.625rem] font-semibold text-primary-foreground">
                      {overflowBadge}
                    </span>
                  ) : null}
                </span>
                <span className="w-full truncate text-center">Plus</span>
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
