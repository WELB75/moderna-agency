"use client";

import { useEffect, useState } from "react";
import Link from "@/components/app/link";
import { usePathname, useSearchParams } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { ChevronDown, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDemandesEnAttente, useMessagesARepondre } from "@/lib/use-messages-a-repondre";
import { menuLateralPourRole, isNavItemActive, type NavItem } from "@/components/app/nav-items";
import { useRoleAcces } from "@/components/app/role-provider";
import { Logo, Wordmark } from "@/components/app/logo";

const COLLAPSED_KEY = "moderna:sidebar-collapsed";
// 2026-12-15 (Kamel : « plus minimaliste et épuré ») : « Plus » déplié ou non, retenu à part.
const PLUS_KEY = "moderna:sidebar-plus-ouvert";

// Menu latéral façon SuperHote v2 : sections titrées en petites capitales ("Au quotidien",
// "Communication & opérations", "Croissance & outils"), ligne active teintée de la couleur
// d'accent, bouton pour replier le menu en simple colonne d'icônes, et carte du compte connecté
// tout en bas. Couleurs : celles de Superhosts (bordeaux), pas celles de SuperHote.
// 2026-12-15 (Kamel : « plus minimaliste et épuré ») : la liste ne défile plus — essentiels à
// plat, le reste (sections conservées) derrière « Plus », « Nouvelle réservation » en bouton sous
// le logo. Même règle dans la colonne d'icônes. Répartition : menuLateralPourRole (nav-items.ts).
export function SidebarNav() {
  // Pastille "Messages" : conversations en attente de réponse (WhatsApp, Airbnb, Booking.com).
  const unreadChatCount = useMessagesARepondre();
  const demandesEnAttente = useDemandesEnAttente();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const [collapsed, setCollapsed] = useState(false);
  const { action, principales, secondaires } = menuLateralPourRole(useRoleAcces());
  // « Plus » : fermé par défaut, préférence lue dans l'effet ci-dessous (pas d'écart d'hydratation).
  // Il s'ouvre de lui-même sur une page rangée dedans, sauf si on vient de le refermer sur celle-ci.
  const [plusOuvert, setPlusOuvert] = useState(false);
  const [plusFermeSur, setPlusFermeSur] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(COLLAPSED_KEY);
      if (stored !== null) {
        setCollapsed(stored === "1");
      } else if (window.innerWidth < 1024) {
        // Pas de préférence enregistrée et largeur tablette (iPad portrait/paysage, 768-1023px) :
        // le menu déplié mange trop de place utile, on replie par défaut.
        setCollapsed(true);
      }
      if (window.localStorage.getItem(PLUS_KEY) === "1") setPlusOuvert(true);
    } catch {
      // stockage indisponible (navigation privée) : menu déplié par défaut
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // sans importance : la préférence ne sera simplement pas retenue
      }
      return next;
    });
  }

  const badgePour = (href: string) => (href === "/chat" ? unreadChatCount : href === "/demandes" ? demandesEnAttente : 0);
  const secondaireActif = secondaires.some((g) => g.items.some((i) => isNavItemActive(pathname, searchParams, i.href)));
  const plusDeplie = plusOuvert || (secondaireActif && plusFermeSur !== pathname);
  // Non-lus cachés derrière un « Plus » fermé : rappelés sur la ligne « Plus » elle-même.
  const badgeSecondaire = secondaires.reduce((s, g) => s + g.items.reduce((t, i) => t + badgePour(i.href), 0), 0);
  const actionActive = action ? isNavItemActive(pathname, searchParams, action.href) : false;

  function basculerPlus() {
    const next = !plusDeplie;
    setPlusOuvert(next);
    setPlusFermeSur(next ? null : pathname);
    try {
      window.localStorage.setItem(PLUS_KEY, next ? "1" : "0");
    } catch {
      // sans importance : la préférence ne sera simplement pas retenue
    }
  }

  // Une ligne du menu : mêmes styles qu'avant (ligne active, état « en cours », pastille).
  function lien(item: NavItem) {
    const active = isNavItemActive(pathname, searchParams, item.href);
    const Icon = item.icon;
    const badgeCount = badgePour(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        title={collapsed ? item.label : undefined}
        className={cn(
          "relative flex items-center gap-2.5 rounded-md py-1.5 text-[0.85rem] transition-colors data-[pending=true]:bg-primary/10 data-[pending=true]:text-primary",
          collapsed ? "justify-center px-0" : "px-2.5",
          active
            ? "bg-primary/10 font-medium text-primary"
            : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
        )}
      >
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        {!collapsed ? <span className="truncate">{item.label}</span> : null}
        {badgeCount > 0 ? (
          <span
            className={cn(
              "flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground",
              collapsed ? "absolute -right-0.5 -top-1 h-4 min-w-4 text-[0.625rem]" : "ml-auto"
            )}
          >
            {badgeCount}
          </span>
        ) : null}
      </Link>
    );
  }

  const displayName = user?.fullName || user?.firstName || user?.primaryEmailAddress?.emailAddress || "Mon compte";

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex print:hidden",
        collapsed ? "w-16" : "w-64"
      )}
    >
      <div className={cn("flex h-14 items-center gap-2 px-3", collapsed ? "justify-center" : "justify-between")}>
        {!collapsed ? (
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
            <Logo size={28} />
            <Wordmark className="truncate text-[1.0625rem]" />
          </Link>
        ) : null}
        <button
          type="button"
          onClick={toggleCollapsed}
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          aria-label={collapsed ? "Déplier le menu" : "Replier le menu"}
          title={collapsed ? "Déplier le menu" : "Replier le menu"}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      {/* « Nouvelle réservation » est un geste, pas une page : bouton discret sous le logo
          (un simple « + » dans la colonne d'icônes), seulement si le rôle y a droit. */}
      {action ? (
        <div className="px-2 pb-1">
          <Link
            href={action.href}
            title={collapsed ? action.label : undefined}
            aria-label={action.label}
            className={cn(
              "flex h-8 items-center justify-center gap-1.5 rounded-md border text-[0.85rem] font-medium transition-colors data-[pending=true]:border-primary/30 data-[pending=true]:bg-primary/10 data-[pending=true]:text-primary",
              actionActive
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-sidebar-border bg-background text-sidebar-foreground hover:bg-sidebar-accent"
            )}
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {!collapsed ? <span className="truncate">{action.label}</span> : null}
          </Link>
        </div>
      ) : null}

      <nav className="flex-1 space-y-5 overflow-y-auto px-2 pb-4 pt-2">
        <div className="space-y-0.5">
          {principales.map(lien)}
          {secondaires.length > 0 ? (
            <button
              type="button"
              onClick={basculerPlus}
              aria-expanded={plusDeplie}
              title={collapsed ? (plusDeplie ? "Masquer le reste du menu" : "Afficher le reste du menu") : undefined}
              className={cn(
                "relative flex w-full items-center gap-2.5 rounded-md py-1.5 text-left text-[0.85rem] transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
                collapsed ? "justify-center px-0" : "px-2.5",
                secondaireActif && !plusDeplie ? "font-medium text-primary" : "text-sidebar-foreground/75"
              )}
            >
              <MoreHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              {!collapsed ? <span className="truncate">Plus</span> : <span className="sr-only">Plus</span>}
              {!plusDeplie && badgeSecondaire > 0 ? (
                <span
                  className={cn(
                    "flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground",
                    collapsed ? "absolute -right-0.5 -top-1 h-4 min-w-4 text-[0.625rem]" : "ml-auto"
                  )}
                >
                  {badgeSecondaire}
                </span>
              ) : null}
              {!collapsed ? (
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                    !plusDeplie && badgeSecondaire > 0 ? "" : "ml-auto",
                    plusDeplie && "rotate-180"
                  )}
                />
              ) : null}
            </button>
          ) : null}
        </div>
        {plusDeplie
          ? secondaires.map((group) => (
              <div key={group.label} className="space-y-0.5">
                {collapsed ? (
                  <div className="mx-auto mb-1.5 h-px w-6 bg-sidebar-border" />
                ) : (
                  <p className="px-2.5 pb-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground/80">
                    {group.label}
                  </p>
                )}
                {group.items.map(lien)}
              </div>
            ))
          : null}
      </nav>

      <div className="border-t border-sidebar-border p-2">
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-lg border border-sidebar-border bg-background p-2",
            collapsed && "justify-center border-transparent bg-transparent p-1"
          )}
        >
          <UserButton appearance={{ elements: { avatarBox: "h-8 w-8" } }} />
          {!collapsed ? (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-medium">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">Espace Superhosts</p>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
