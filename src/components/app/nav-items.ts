import {
  LayoutDashboard,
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
  type LucideIcon,
} from "lucide-react";
import { menuVisible, type RoleAcces } from "@/lib/acces-roles";

export type NavItem = { href: string; label: string; icon: LucideIcon };
export type NavGroup = { label: string; items: NavItem[] };

// Menu regroupé en 3 sections, sur le modèle de SuperHote v2 ("Au quotidien",
// "Communication & opérations", "Croissance & outils") — mêmes pages qu'avant, seulement
// rangées par usage. Boîte de réception/Agent IA restent des onglets de "Messages" (/chat) et
// Planning un onglet de "Personnel".
export const navGroups: NavGroup[] = [
  {
    label: "Au quotidien",
    items: [
      { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/calendrier", label: "Calendrier", icon: CalendarDays },
      { href: "/reservations/nouvelle", label: "Nouvelle réservation", icon: CalendarPlus },
      { href: "/devis", label: "Devis rapide", icon: Calculator },
      { href: "/villas", label: "Hébergements", icon: Building2 },
      { href: "/personnel", label: "Ménages et équipe", icon: ChefHat },
      { href: "/caisse", label: "Caisse", icon: Wallet },
      { href: "/extras", label: "Défi extras", icon: Trophy },
      { href: "/extras/catalogue", label: "Catalogue extras", icon: Store },
      { href: "/comptabilite", label: "Comptabilité", icon: Receipt },
    ],
  },
  {
    label: "Communication & opérations",
    items: [
      { href: "/chat", label: "Messages", icon: MessagesSquare },
      { href: "/demandes", label: "Demandes voyageurs", icon: ConciergeBell },
      { href: "/memoire-agent", label: "Mémoire de l'agent", icon: Brain },
      { href: "/inventaire", label: "États des lieux", icon: ClipboardCheck },
      { href: "/maintenance", label: "Maintenance", icon: Wrench },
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
      { href: "/proprietaires", label: "Propriétaires", icon: User },
      { href: "/acces", label: "Accès", icon: KeyRound }, // qui peut ouvrir le back-office (administrateurs)
    ],
  },
];

// Liste à plat (grille de raccourcis mobile, recherche du titre de page…).
export const navItems: NavItem[] = navGroups.flatMap((g) => g.items);

// Menu réduit au rôle du compte (2026-12-05, lib/acces-roles.ts) : un prestataire ne voit que le
// terrain, un propriétaire que son espace. Les sections vides disparaissent.
export function navGroupsPourRole(role: RoleAcces): NavGroup[] {
  if (role === "proprietaire") return [{ label: "Mon espace", items: [{ href: "/mon-espace", label: "Mes logements", icon: Building2 }] }];
  return navGroups.map((g) => ({ ...g, items: g.items.filter((i) => menuVisible(role, i.href)) })).filter((g) => g.items.length > 0);
}

export function navItemsPourRole(role: RoleAcces): NavItem[] {
  return navGroupsPourRole(role).flatMap((g) => g.items);
}

// Les 4 entrées visibles en permanence dans la barre du bas sur téléphone ; le reste passe
// dans "Plus". Kamel, 2026-12-04 : « à la place d'Hébergements tu mets Devis, comme ça on peut
// faire un devis rapide » (Hébergements reste dans « Plus »). Messages reste au centre : le
// bouton flottant « + » (nouvelle réservation) est posé juste au-dessus (voir bottom-nav.tsx).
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
  if (!(pathname === itemPath || pathname.startsWith(itemPath + "/"))) return false;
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
