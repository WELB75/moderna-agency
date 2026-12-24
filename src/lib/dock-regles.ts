// Barre du bas personnalisable (appui long sur la barre) : règles pures, testées dans
// dock-regles.test.ts. Chaque personne choisit les pages de SA barre, sur son appareil.

export const DOCK_MAX = 5; // cases personnalisables : le logo Superhosts (au centre) et « Menu » restent fixes
export const DOCK_CLE = "sh-dock";

// Lit le choix enregistré. Tout ce qui n'est plus disponible (page retirée, rôle sans accès) ou
// en double disparaît ; un choix absent ou illisible redonne la barre par défaut.
export function nettoyerDock(brut: string | null | undefined, disponibles: string[], parDefaut: string[]): string[] {
  const defaut = parDefaut.filter((h) => disponibles.includes(h)).slice(0, DOCK_MAX);
  if (!brut) return defaut;
  let lu: unknown;
  try {
    lu = JSON.parse(brut);
  } catch {
    return defaut;
  }
  if (!Array.isArray(lu)) return defaut;
  const vus = new Set<string>();
  const choisis = lu.filter((h): h is string => typeof h === "string" && disponibles.includes(h) && !vus.has(h) && !!vus.add(h)).slice(0, DOCK_MAX);
  return choisis;
}

export function ajouterAuDock(dock: string[], href: string): string[] {
  if (dock.includes(href) || dock.length >= DOCK_MAX) return dock;
  return [...dock, href];
}

export function retirerDuDock(dock: string[], href: string): string[] {
  return dock.filter((h) => h !== href);
}

export function deplacerDansDock(dock: string[], href: string, sens: -1 | 1): string[] {
  const i = dock.indexOf(href);
  const j = i + sens;
  if (i < 0 || j < 0 || j >= dock.length) return dock;
  const copie = [...dock];
  [copie[i], copie[j]] = [copie[j], copie[i]];
  return copie;
}
