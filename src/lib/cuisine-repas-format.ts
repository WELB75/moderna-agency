// Cuisine repas par repas (Kamel, 2026-12-19) : Mohamed note, jour par jour, ce que la cuisinière a
// préparé (petit-déjeuner, déjeuner, dîner) et peut changer de cuisinière un jour donné. Fonctions
// PURES (aucun accès base, testées avec node --test) ; la base est dans lib/cuisine-repas.ts.

export type Repas = "petit_dejeuner" | "dejeuner" | "diner";
export const REPAS: Repas[] = ["petit_dejeuner", "dejeuner", "diner"];
export const LIBELLE_REPAS: Record<Repas, string> = { petit_dejeuner: "Petit-déj", dejeuner: "Déjeuner", diner: "Dîner" };

export type RepasLigne = { jour: string; repas: Repas; personnelId: string };

export function estRepas(x: unknown): x is Repas {
  return x === "petit_dejeuner" || x === "dejeuner" || x === "diner";
}

// Jours d'un séjour, de l'arrivée au départ INCLUS (AAAA-MM-JJ). Les composants UTC de checkIn et
// checkOut sont l'heure du Maroc (convention de toute l'app).
export function joursDuSejour(checkIn: Date, checkOut: Date): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(checkIn.getUTCFullYear(), checkIn.getUTCMonth(), checkIn.getUTCDate()));
  const fin = Date.UTC(checkOut.getUTCFullYear(), checkOut.getUTCMonth(), checkOut.getUTCDate());
  while (d.getTime() <= fin && out.length < 120) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

// Repas et jours d'une personne.
export function compterRepas(lignes: RepasLigne[], personnelId: string): { repas: number; jours: number } {
  const siens = lignes.filter((l) => l.personnelId === personnelId);
  return { repas: siens.length, jours: new Set(siens.map((l) => l.jour)).size };
}

// Revenu client et marge Moderna d'un séjour d'après le détail : par JOUR de service, le client paie
// 100 MAD + 100 MAD par repas (1 repas = 200, 2 = 300) et Moderna garde 100 MAD, quel que soit le
// nombre de cuisinières ce jour-là.
// Les trois repas dans la journée (Kamel, 2026-12-20 : « si c'est 3 c'est 500 MAD et 200 pour
// Moderna ») : le client paie 500 MAD, la cuisinière reçoit toujours 100 MAD par repas (300), et
// Moderna garde 200 MAD. Remplace « 3 repas = 400, Moderna 100 » du 19 décembre.
export const MARGE_PAR_JOUR = 100;
export const PRIX_CLIENT_PAR_REPAS = 100;
export const PRIX_CLIENT_TROIS_REPAS = 500;

// Ce que le client paie pour un jour de service, selon le nombre de repas préparés ce jour-là.
// Dîner seul (Kamel, 2026-12-28 : « la plupart ne veulent pas se déplacer pour 100 MAD ») : le client
// paie 300 MAD, la cuisinière reçoit 200, Moderna garde 100. Pas rétroactif.
export const DINER_SEUL_DEPUIS = "2026-12-28";
export const PRIX_CLIENT_DINER_SEUL = 300;
export const estDinerSeul = (jour: string, repasDuJour: Repas[]) => jour >= DINER_SEUL_DEPUIS && repasDuJour.length === 1 && repasDuJour[0] === "diner";

// Parts de 100 MAD dues à une personne : une par repas, deux pour un dîner seul dans la journée.
export function partsCuisiniere(lignes: RepasLigne[], personnelId: string): number {
  return lignes
    .filter((l) => l.personnelId === personnelId)
    .reduce((t, l) => t + (estDinerSeul(l.jour, lignes.filter((x) => x.jour === l.jour).map((x) => x.repas)) ? 2 : 1), 0);
}

export function prixClientDuJour(nbRepas: number): number {
  if (nbRepas <= 0) return 0;
  if (nbRepas >= 3) return PRIX_CLIENT_TROIS_REPAS;
  return MARGE_PAR_JOUR + PRIX_CLIENT_PAR_REPAS * nbRepas;
}

export function revenuClientCuisine(lignes: RepasLigne[]): { clientPaie: number; jours: number } {
  const parJour = new Map<string, Repas[]>();
  for (const l of lignes) parJour.set(l.jour, [...(parJour.get(l.jour) ?? []), l.repas]);
  let clientPaie = 0;
  for (const [jour, repas] of parJour) clientPaie += estDinerSeul(jour, repas) ? PRIX_CLIENT_DINER_SEUL : prixClientDuJour(repas.length);
  return { clientPaie, jours: parJour.size };
}

// Repas équivalents à une ancienne ligne (nbJours x formule), pour semer le planning : jours
// consécutifs à partir du LENDEMAIN de l'arrivée (règle « décompte à partir du lendemain »), calés
// sur la fin du séjour si ça dépasse. `dejaPris` évite d'écraser les repas d'une autre cuisinière.
export function repasEquivalents(
  jours: string[],
  nbJours: number | null,
  avecDejeuner: boolean,
  personnelId: string,
  dejaPris: Set<string>
): RepasLigne[] {
  if (jours.length === 0) return [];
  const n = Math.max(1, Math.min(nbJours ?? Math.max(1, jours.length - 1), jours.length));
  let debut = 1;
  if (debut + n > jours.length) debut = Math.max(0, jours.length - n);
  const out: RepasLigne[] = [];
  for (const jour of jours.slice(debut, debut + n)) {
    for (const repas of avecDejeuner ? (["petit_dejeuner", "dejeuner"] as Repas[]) : (["petit_dejeuner"] as Repas[])) {
      if (dejaPris.has(`${jour}|${repas}`)) continue;
      dejaPris.add(`${jour}|${repas}`);
      out.push({ jour, repas, personnelId });
    }
  }
  return out;
}
