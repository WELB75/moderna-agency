"use client";

import { UserButton } from "@clerk/nextjs";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { TailleTexteToggle } from "@/components/app/taille-texte-toggle";
import { GlobalSearchOverlay } from "@/components/app/global-search-overlay";
import { NotificationsCloche } from "@/components/app/notifications-cloche";
import { EVENEMENT_MENU } from "@/components/app/menu-tiroir";
import type { NotificationApp } from "@/lib/notifications";

// En-tête : le logo à gauche sur téléphone (le menu latéral, qui le porte sur ordinateur, y est
// masqué), les actions à droite — recherche, notifications, taille du texte, thème, compte. Chaque
// page garde son propre titre juste en dessous.
// 2026-12-21, Kamel : « mets que l'icône loupe pour la recherche, et quand on clique dessus on a
// une animation fluide pour taper le nom, la villa ou autre ; les icônes du haut aussi,
// retouche-les ». La barre de recherche qui occupait tout l'en-tête (Fouad, 2026-10-30) devient une
// loupe parmi les autres icônes ; au toucher, le champ se déploie depuis la loupe sur toute la
// largeur de l'en-tête (GlobalSearchOverlay). ⌘K l'ouvre toujours.
// `notifications` absent : compte sans notifications (prestataire, propriétaire), pas de cloche.
export function AppHeader({ notifications }: { notifications?: { items: NotificationApp[]; nonLues: number; clePublique: string | null } | null }) {
  return (
    <header
      className="sticky top-0 z-40 flex min-h-14 items-center gap-3 border-b border-border bg-background px-4 pt-safe md:bg-background/95 md:px-6 md:backdrop-blur md:supports-[backdrop-filter]:bg-background/80 print:hidden"
    >
      {/* Sur téléphone, le logo ouvre le menu complet (le même tiroir que le glissement vers la droite). */}
      <button type="button" onClick={() => window.dispatchEvent(new Event(EVENEMENT_MENU))} aria-label="Ouvrir le menu" title="Menu" className="-ml-1 flex shrink-0 items-center rounded-xl p-1 transition-transform active:scale-95 md:hidden">
        <Logo size={28} />
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
        <GlobalSearchOverlay />
        {notifications ? <NotificationsCloche items={notifications.items} nonLues={notifications.nonLues} clePublique={notifications.clePublique} /> : null}
        <TailleTexteToggle />
        <ThemeToggle />
        <div className="ml-1.5 flex items-center md:hidden">
          <UserButton appearance={{ elements: { avatarBox: "h-8 w-8" } }} />
        </div>
      </div>
    </header>
  );
}
