"use client";

import { UserButton } from "@clerk/nextjs";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { TailleTexteToggle } from "@/components/app/taille-texte-toggle";
import { GlobalSearchOverlay } from "@/components/app/global-search-overlay";
import { NotificationsCloche } from "@/components/app/notifications-cloche";
import type { NotificationApp } from "@/lib/notifications";

// En-tête façon SuperHote v2 : barre de recherche globale (⌘K) à gauche, actions à droite
// (chaque page garde son propre titre juste en dessous). Sur téléphone : logo + recherche + compte (le menu latéral, qui
// porte la carte du compte sur ordinateur, y est masqué).
// `notifications` absent : compte sans notifications (prestataire, propriétaire), pas de cloche.
export function AppHeader({ notifications }: { notifications?: { items: NotificationApp[]; nonLues: number; clePublique: string | null } | null }) {
  return (
    <header
      className="sticky top-0 z-40 flex min-h-14 items-center gap-3 border-b border-border bg-background px-4 pt-safe md:bg-background/95 md:px-6 md:backdrop-blur md:supports-[backdrop-filter]:bg-background/80 print:hidden"
    >
      <div className="flex shrink-0 items-center gap-2 md:hidden">
        <Logo size={28} />
      </div>
      {/* La recherche prend toute la largeur disponible entre le logo et les actions (Fouad,
          2026-10-30) — avant : limitée à ~24rem à gauche, le reste de l'en-tête restait vide. */}
      <div className="flex min-w-0 flex-1">
        <GlobalSearchOverlay />
      </div>
      <div className="flex shrink-0 items-center gap-0.5 md:gap-2">
        {notifications ? <NotificationsCloche items={notifications.items} nonLues={notifications.nonLues} clePublique={notifications.clePublique} /> : null}
        <TailleTexteToggle />
        <ThemeToggle />
        <div className="md:hidden">
          <UserButton appearance={{ elements: { avatarBox: "h-8 w-8" } }} />
        </div>
      </div>
    </header>
  );
}
