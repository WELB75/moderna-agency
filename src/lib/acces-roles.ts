// Rôles et permissions du back-office (2026-12-05, sur le modèle des trois profils SuperHote —
// prestataire, manager, propriétaire — en plus de l'administrateur). Fichier sans import ni accès
// base : utilisé par src/proxy.ts (contrôle de chaque requête), par le menu (entrées masquées) et
// par la page Accès ; testé avec node --test.
//
// - admin : tout, y compris la page Accès (Kamel, Fouad, Imad + comptes passés admin).
// - manager : tout le back-office sauf les pages sensibles (Accès, Journal, Statistiques,
//   Comptabilité, Propriétaires, Mémoire de l'agent, Data : administrateurs seulement, Kamel 2026-12-12).
//   Le périmètre villas / appartements d'un compte est géré à part (lib/perimetre-logements.ts). « membre » (ancien rôle par défaut) est
//   conservé en base et traité exactement comme manager.
// - prestataire : le terrain uniquement — tableau de bord, à faire, calendrier, hébergements
//   (codes d'accès pour le ménage), ménages et équipe, états des lieux, maintenance,
//   interventions, notes, sécurité, tutos. Ni caisse, ni comptabilité, ni statistiques, ni
//   messages, ni clients, ni propriétaires, ni journal, ni documents.
// - proprietaire : seulement son espace (/mon-espace), qui mène aux liens propriétaire de ses
//   logements (/p/[token], /cal/[token]) — rien d'autre du back-office.

export type RoleAcces = "admin" | "manager" | "membre" | "prestataire" | "proprietaire";

export const ROLES: { code: Exclude<RoleAcces, "membre">; label: string; description: string }[] = [
  { code: "admin", label: "Administrateur", description: "Tout le back-office, et la gestion des accès." },
  { code: "manager", label: "Manager", description: "Le back-office, sans les pages sensibles (Accès, Journal, Statistiques, Comptabilité, Propriétaires, Mémoire de l'agent, Data, Caisse société)." },
  { code: "prestataire", label: "Prestataire", description: "Le terrain : tableau de bord, calendrier, ménages, états des lieux, maintenance, sécurité, tutos. Pas de finances ni de messages." },
  { code: "proprietaire", label: "Propriétaire", description: "Son espace propriétaire uniquement : calendrier, bilans et interventions de ses logements." },
];

export function normaliserRole(role: string | null | undefined): RoleAcces {
  if (role === "admin" || role === "manager" || role === "prestataire" || role === "proprietaire") return role;
  return "membre";
}

export function libelleRole(role: RoleAcces): string {
  if (role === "membre") return "Manager";
  return ROLES.find((r) => r.code === role)?.label ?? role;
}

export function estAdmin(role: RoleAcces): boolean {
  return role === "admin";
}

export function estEquipeComplete(role: RoleAcces): boolean {
  return role === "admin" || role === "manager" || role === "membre";
}

const CHEMINS_PRESTATAIRE = [
  "/dashboard",
  "/a-faire",
  "/calendrier",
  "/villas",
  "/appartements",
  "/personnel",
  "/inventaire",
  "/maintenance",
  "/interventions",
  "/notes",
  "/securite",
  "/tutos",
  "/mon-espace",
];

const CHEMINS_PROPRIETAIRE = ["/mon-espace"];

// Pages réservées aux administrateurs (Kamel, Fouad, Imad) : « le journal, les statistiques, tout
// ce qui est sensible, c'est que pour les admins » (Kamel, 2026-12-12).
// 2026-12-18 : « /data » (fichier de tous les clients, avec export) rejoint la liste.
export const CHEMINS_ADMIN_SEULEMENT = ["/acces", "/journal", "/statistiques", "/comptabilite", "/proprietaires", "/memoire-agent", "/data"];

// Toujours accessibles à un compte autorisé, quel que soit son rôle (page d'attente, déconnexion…).
const CHEMINS_COMMUNS = ["/acces-refuse", "/sign-in", "/sign-up"];

function sousChemin(pathname: string, prefixe: string): boolean {
  return pathname === prefixe || pathname.startsWith(prefixe + "/");
}

// Le compte connecté a-t-il le droit d'ouvrir cette adresse du back-office ? Les routes API
// (/api/...) suivent le rôle : ouvertes à l'équipe et aux prestataires (les pages qu'ils voient
// en ont besoin — recherche, photos), fermées aux propriétaires.
export function cheminAutorise(role: RoleAcces, pathname: string): boolean {
  if (CHEMINS_COMMUNS.some((p) => sousChemin(pathname, p))) return true;
  if (role === "admin") return true;
  if (pathname === "/" ) return true;
  if (CHEMINS_ADMIN_SEULEMENT.some((p) => sousChemin(pathname, p))) return false;
  if (estEquipeComplete(role)) return true;
  if (role === "prestataire") return pathname.startsWith("/api/") || CHEMINS_PRESTATAIRE.some((p) => sousChemin(pathname, p));
  if (role === "proprietaire") return CHEMINS_PROPRIETAIRE.some((p) => sousChemin(pathname, p));
  return false;
}

// Page d'arrivée après connexion (et après une adresse refusée) selon le rôle.
export function accueilDuRole(role: RoleAcces): string {
  if (role === "proprietaire") return "/mon-espace";
  return "/dashboard";
}

// Entrées de menu visibles : filtre appliqué à navGroups (components/app/nav-items.ts).
export function menuVisible(role: RoleAcces, href: string): boolean {
  const chemin = href.split("?")[0];
  return cheminAutorise(role, chemin);
}
