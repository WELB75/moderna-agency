import {
  LayoutDashboard,
  BellRing,
  Wallet,
  Receipt,
  ClipboardCheck,
  Building2,
  Wrench,
  User,
  Users,
  FileText,
  ShieldCheck,
  ChefHat,
  MessagesSquare,
  CalendarPlus,
  BarChart3,
  CalendarDays,
  History,
  BookOpen,
  Calculator,
  KeyRound,
  Brain,
  Star,
  ConciergeBell,
  NotebookPen,
  Trophy,
  Store,
  Database,
  type LucideIcon,
} from "lucide-react";
import { menuVisible, type RoleAcces } from "@/lib/acces-roles";

// 2026-12-15 (Kamel : « plus minimaliste et épuré ») : deux repères facultatifs pour le menu
// latéral raccourci (voir menuLateralPourRole) — `essentiel` = rang de l'entrée dans la liste
// courte toujours visible (1 = en haut) ; `action` = un geste (bouton sous le logo), pas une page.
export type NavItem = { href: string; label: string; icon: LucideIcon; essentiel?: number; action?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

// Menu regroupé en 3 sections, sur le modèle de SuperHote v2 ("Au quotidien",
// "Communication & opérations", "Croissance & outils") — mêmes pages qu'avant, seulement
// rangées par usage. Boîte de réception/Agent IA restent des onglets de "Messages" (/chat) et
// Planning un onglet de "Personnel".
export const navGroups: NavGroup[] = [
  {
    label: "Au quotidien",
    items: [
      { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard, essentiel: 1 },
      { href: "/calendrier", label: "Calendrier", icon: CalendarDays, essentiel: 2 },
      { href: "/reservations/nouvelle", label: "Nouvelle réservation", icon: CalendarPlus, action: true },
      { href: "/devis", label: "Devis", icon: Calculator, essentiel: 4 },
      { href: "/villas", label: "Hébergements", icon: Building2, essentiel: 5 },
      { href: "/personnel", label: "Ménages et équipe", icon: ChefHat, essentiel: 6 },
      { href: "/caisse", label: "Caisse", icon: Wallet, essentiel: 7 },
      { href: "/extras", label: "Défi extras", icon: Trophy },
      { href: "/extras/catalogue", label: "Catalogue extras", icon: Store },
      { href: "/comptabilite", label: "Comptabilité", icon: Receipt },
    ],
  },
  {
    label: "Communication & opérations",
    items: [
      { href: "/chat", label: "Messages", icon: MessagesSquare, essentiel: 3 },
      { href: "/demandes", label: "Demandes voyageurs", icon: ConciergeBell, essentiel: 9 },
      { href: "/relances", label: "À traiter", icon: BellRing },
      { href: "/memoire-agent", label: "Mémoire de l'agent", icon: Brain },
      { href: "/inventaire", label: "États des lieux", icon: ClipboardCheck },
      { href: "/maintenance", label: "Maintenance", icon: Wrench, essentiel: 8 },
      { href: "/notes", label: "Notes", icon: NotebookPen },
      { href: "/securite", label: "Sécurité", icon: ShieldCheck },
      { href: "/tutos", label: "Tutos", icon: BookOpen },
      { href: "/journal", label: "Journal", icon: History },
      { href: "/documents", label: "Documents", icon: FileText },
    ],
  },
  {
    label: "Croissance & outils",
    items: [
      { href: "/statistiques", label: "Statistiques", icon: BarChart3 },
      { href: "/avis", label: "Avis", icon: Star },
      { href: "/clients", label: "Clients", icon: Users },
      { href: "/data", label: "Data", icon: Database }, // fichier de tous les clients depuis le début (administrateurs)
      { href: "/proprietaires", label: "Propriétaires", icon: User },
      { href: "/acces", label: "Accès", icon: KeyRound }, // qui peut ouvrir le back-office (administrateurs)
    ],
  },
];

// Sous-onglets de l'espace Comptabilité (components/app/compta-onglets.tsx). Les adresses n'ont
// pas changé : les liens et favoris existants restent bons.
export const ONGLETS_COMPTA = [
  { href: "/comptabilite", label: "Séjours" },
  { href: "/caisse", label: "Caisse" },
  { href: "/extras", label: "Caisse extras" },
  { href: "/extras/catalogue", label: "Catalogue extras" },
  { href: "/proprietaires/releves", label: "Relevés propriétaires" },
] as const;

// Liste à plat (grille de raccourcis mobile, recherche du titre de page…).
export const navItems: NavItem[] = navGroups.flatMap((g) => g.items);

// Menu réduit au rôle du compte (2026-12-05, lib/acces-roles.ts) : un prestataire ne voit que le
// terrain, un propriétaire que son espace. Les sections vides disparaissent.
export function navGroupsPourRole(role: RoleAcces): NavGroup[] {
  if (role === "proprietaire") return [{ label: "Mon espace", items: [{ href: "/mon-espace", label: "Mes logements", icon: Building2 }] }];
  // Administrateur : la caisse et les extras sont des onglets de « Comptabilité », qui prend leur
  // place dans le menu. Les autres comptes n'ont pas cet espace et gardent leurs entrées.
  const visible = (i: NavItem) => menuVisible(role, i.href) && !(role === "admin" && i.href !== "/comptabilite" && ONGLETS_COMPTA.some((o) => o.href === i.href));
  return navGroups
    .map((g) => ({ ...g, items: g.items.filter(visible).map((i) => (role === "admin" && i.href === "/comptabilite" ? { ...i, essentiel: 7 } : i)) }))
    .filter((g) => g.items.length > 0);
}

export function navItemsPourRole(role: RoleAcces): NavItem[] {
  return navGroupsPourRole(role).flatMap((g) => g.items);
}

// 2026-12-15 (Kamel : « plus minimaliste et épuré ») : menu latéral raccourci. Les essentiels du
// quotidien restent visibles, le reste se range derrière « Plus » (sections conservées), et
// « Nouvelle réservation » devient un bouton. Un rôle qui n'a que quelques pages (prestataire : 9,
// propriétaire : 1) les garde toutes à plat, sans « Plus ». Aucune page ne disparaît : la barre du
// bas et la grille « Plus » du téléphone lisent toujours navItemsPourRole, action comprise.
export const MENU_A_PLAT_MAX = 9;

export function menuLateralPourRole(role: RoleAcces): { action: NavItem | null; principales: NavItem[]; secondaires: NavGroup[] } {
  const groupes = navGroupsPourRole(role);
  const items = groupes.flatMap((g) => g.items);
  const action = items.find((i) => i.action) ?? null;
  const pages = items.filter((i) => !i.action);
  if (pages.length <= MENU_A_PLAT_MAX) return { action, principales: pages, secondaires: [] };
  const principales = pages.filter((i) => i.essentiel !== undefined).sort((a, b) => (a.essentiel ?? 0) - (b.essentiel ?? 0));
  const secondaires = groupes
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.action && i.essentiel === undefined) }))
    .filter((g) => g.items.length > 0);
  return { action, principales, secondaires };
}

// Les 4 pages visibles en permanence dans la barre du bas sur téléphone ; le reste passe dans le
// menu. Kamel, 2026-12-04 : « à la place d'Hébergements tu mets Devis, comme ça on peut faire un
// devis rapide ». La barre y ajoute trois cases à elle (bottom-nav.tsx) : le logo « Nouvelle
// réservation » au centre, la carte de l'équipe, et le menu.
export const mobilePrimaryHrefs = ["/dashboard", "/calendrier", "/chat", "/devis"];

// Libellés raccourcis pour la barre du bas (« Tableau de bord » et « Devis rapide » y étaient coupés).
export const mobileLabels: Record<string, string> = { "/dashboard": "Accueil", "/devis": "Devis" };

export function isNavItemActive(pathname: string, searchParams: URLSearchParams, href: string): boolean {
  const [itemPath, itemQuery] = href.split("?");
  if (itemQuery) {
    if (pathname !== itemPath) return false;
    const wanted = new URLSearchParams(itemQuery);
    return [...wanted.entries()].every(([key, value]) => searchParams.get(key) === value);
  }
  // Pour un administrateur, les onglets de l'espace Comptabilité allument son entrée de menu (les
  // autres comptes ne la voient pas). Les relevés n'allument donc plus « Propriétaires ».
  const sous = (p: string) => pathname === p || pathname.startsWith(p + "/");
  if (itemPath === "/comptabilite" && ONGLETS_COMPTA.some((o) => sous(o.href))) return true;
  if (itemPath === "/proprietaires" && sous("/proprietaires/releves")) return false;
  if (!sous(itemPath)) return false;
  // Une entrée plus précise (/extras/catalogue sous /extras) prend la main sur la plus générale.
  return !navItems.some((i) => i.href !== itemPath && i.href.startsWith(itemPath + "/") && (pathname === i.href || pathname.startsWith(i.href + "/")));
}

// Titre affiché dans l'en-tête (façon SuperHote : "Calendrier", "Réservations"…) à partir de
// l'URL courante — la plus longue correspondance gagne (/reservations/nouvelle avant /reservations).
export function pageTitleFor(pathname: string): string | null {
  const match = navItems
    .filter((item) => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (match) return match.label;
  if (pathname.startsWith("/reservations")) return "Réservations";
  if (pathname.startsWith("/contrats")) return "Contrats";
  if (pathname.startsWith("/gendarmerie")) return "Fiche police";
  if (pathname.startsWith("/interventions")) return "Interventions";
  if (pathname.startsWith("/appartements")) return "Appartements";
  if (pathname.startsWith("/a-faire")) return "À faire";
  if (pathname.startsWith("/mon-espace")) return "Mes logements";
  return null;
}
