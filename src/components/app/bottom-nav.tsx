"use client";

import { useEffect, useState } from "react";
import Link from "@/components/app/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MoreHorizontal, Plus } from "lucide-react";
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
  const isOverflowActive = overflowItems.some((item) => isNavItemActive(pathname, searchParams, item.href));
  const overflowBadge = (unreadChatCount > 0 && overflowItems.some((item) => item.href === "/chat") ? unreadChatCount : 0) + (overflowItems.some((item) => item.href === "/demandes") ? demandesEnAttente : 0);
  const overflowHasUnread = overflowBadge > 0;

  // Bouton flottant « + » : nouvelle réservation en un geste, centré au-dessus de l'icône Messages
  // (Kamel, 2026-12-04).
  // 2026-12-15 (Kamel : « plus minimaliste et épuré ») : seulement sur l'accueil et le calendrier —
  // ailleurs il recouvrait le contenu (chiffres de la Caisse, listes…).
  // « Nouvelle réservation » reste dans la grille « Plus » ci-dessous (navItemsPourRole la garde).
  const surAccueilOuCalendrier = ["/dashboard", "/calendrier"].some((p) => pathname === p || pathname.startsWith(p + "/"));
  const montrerNouvelleResa = role !== "proprietaire" && role !== "prestataire" && surAccueilOuCalendrier;

  // 2026-12-18 (Kamel, devant une carte ouverte : « que ça se chevauche pas ») : le « + » passait
  // par-dessus les boutons de la carte qu'on était en train de lire. Il s'efface dès qu'on descend
  // dans la page et revient quand on remonte (ou en haut de page) : présent pour créer une
  // réservation, absent pendant qu'on travaille sur une carte.
  const [plusEfface, setPlusEfface] = useState(false);
  useEffect(() => {
    if (!montrerNouvelleResa) return;
    let dernier = window.scrollY;
    const suivre = () => {
      const y = window.scrollY;
      if (y < 64) setPlusEfface(false);
      else if (y > dernier + 6) setPlusEfface(true);
      else if (y < dernier - 24) setPlusEfface(false);
      dernier = y;
    };
    window.addEventListener("scroll", suivre, { passive: true });
    return () => window.removeEventListener("scroll", suivre);
  }, [montrerNouvelleResa]);

  return (
    <>
      {montrerNouvelleResa ? (
        <Link
          href="/reservations/nouvelle"
          aria-label="Nouvelle réservation"
          title="Nouvelle réservation"
          tabIndex={plusEfface ? -1 : undefined}
          aria-hidden={plusEfface || undefined}
          className={cn(
            "fixed bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] left-1/2 z-50 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_18px_rgba(102,0,51,0.35)] ring-4 ring-background transition-[transform,opacity] duration-200 active:scale-95 md:hidden print:hidden",
            plusEfface && "pointer-events-none translate-y-6 scale-75 opacity-0"
          )}
        >
          <Plus className="h-6 w-6" strokeWidth={2.25} />
        </Link>
      ) : null}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background pb-safe md:hidden print:hidden"
      >
        <ul className="flex items-stretch justify-around">
          {primaryItems.map((item) => {
            const active = isNavItemActive(pathname, searchParams, item.href);
            const Icon = item.icon;
            const badgeCount = item.href === "/chat" ? unreadChatCount : item.href === "/demandes" ? demandesEnAttente : 0;
            return (
              <li key={item.href} className="min-w-0 flex-1">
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
            );
          })}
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
