"use client";

import { useState } from "react";
import Link from "@/components/app/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MoreHorizontal, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessagesARepondre } from "@/lib/use-messages-a-repondre";
import { navItems, isNavItemActive, mobileLabels, mobilePrimaryHrefs } from "@/components/app/nav-items";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function BottomNav() {
  // Pastille "Messages" : conversations en attente de réponse (WhatsApp, Airbnb, Booking.com).
  const unreadChatCount = useMessagesARepondre();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

  const primaryItems = mobilePrimaryHrefs
    .map((href) => navItems.find((item) => item.href === href))
    .filter((item): item is (typeof navItems)[number] => Boolean(item));
  const overflowItems = navItems.filter((item) => !mobilePrimaryHrefs.includes(item.href));
  const isOverflowActive = overflowItems.some((item) => isNavItemActive(pathname, searchParams, item.href));
  const overflowHasUnread = unreadChatCount > 0 && overflowItems.some((item) => item.href === "/chat");

  // Bouton flottant « + » : nouvelle réservation en un geste, centré au-dessus de l'icône Messages
  // (Kamel, 2026-12-04). Masqué là où il gênerait : sur la page de création elle-même, et dans
  // les Messages, où il recouvrirait le champ de réponse posé juste au-dessus de la barre.
  const montrerNouvelleResa = !pathname.startsWith("/reservations/nouvelle") && !pathname.startsWith("/chat");

  return (
    <>
      {montrerNouvelleResa ? (
        <Link
          href="/reservations/nouvelle"
          aria-label="Nouvelle réservation"
          title="Nouvelle réservation"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] left-1/2 z-50 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_18px_rgba(102,0,51,0.35)] ring-4 ring-background transition-transform active:scale-95 md:hidden print:hidden"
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
            const badgeCount = item.href === "/chat" ? unreadChatCount : 0;
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center gap-1 px-1 py-2 text-[10.5px] font-medium leading-none transition-colors active:bg-muted/60 data-[pending=true]:text-primary",
                    active ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  {/* Pastille derrière l'icône de la page ouverte : on sait où l'on est sans lire. */}
                  <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-primary/15")}>
                    <Icon className="h-5 w-5 shrink-0" />
                    {badgeCount > 0 ? (
                      <span className="absolute right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-semibold text-primary-foreground">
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
                  "flex w-full flex-col items-center gap-1 px-1 py-2 text-[10.5px] font-medium leading-none transition-colors",
                  isOverflowActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", isOverflowActive && "bg-primary/15")}>
                  <MoreHorizontal className="h-5 w-5 shrink-0" />
                  {overflowHasUnread ? (
                    <span className="absolute -right-1.5 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-semibold text-primary-foreground">
                      {unreadChatCount}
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
          <ul
            className="space-y-1 px-4 pb-safe-or-6"
          >
            {overflowItems.map((item) => {
              const active = isNavItemActive(pathname, searchParams, item.href);
              const Icon = item.icon;
              const badgeCount = item.href === "/chat" ? unreadChatCount : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-3 text-base font-medium transition-colors data-[pending=true]:bg-primary/10 data-[pending=true]:text-primary",
                      active ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted active:bg-muted"
                    )}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    {item.label}
                    {badgeCount > 0 ? (
                      <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground">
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
