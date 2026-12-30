import { addMonths, differenceInCalendarDays, endOfMonth, max as maxDate, min as minDate, startOfMonth, startOfYear } from "date-fns";
import { estDirham, MAD_PAR_EUR_FIXE } from "@/lib/devises";

// Nombre de nuits d'une réservation qui tombent dans le mois donné (year/monthIndex 0-11) —
// une réservation à cheval sur deux mois contribue ses nuits à chacun des deux, prorata du
// nombre de nuits réellement passées dans le mois (pas juste comptée en entier sur le mois du
// check-in).
export function nuiteesDansLeMois(checkIn: Date, checkOut: Date, year: number, monthIndex: number): number {
  const debutMois = startOfMonth(new Date(year, monthIndex, 1));
  const finMoisExclusive = startOfMonth(addMonths(debutMois, 1));
  const debut = maxDate([checkIn, debutMois]);
  const fin = minDate([checkOut, finMoisExclusive]);
  return Math.max(0, differenceInCalendarDays(fin, debut));
}

// Répartit un montant total (loyer ou encaissé) au prorata des nuits passées dans chaque mois —
// une réservation de 10 nuits à 1000€ dont 3 nuits tombent en janvier attribue 300€ à janvier.
export function montantProrata(montantTotal: number, checkIn: Date, checkOut: Date, year: number, monthIndex: number): number {
  const totalNuits = differenceInCalendarDays(checkOut, checkIn);
  if (totalNuits <= 0) return 0;
  const nuitsDansLeMois = nuiteesDansLeMois(checkIn, checkOut, year, monthIndex);
  return montantTotal * (nuitsDansLeMois / totalNuits);
}

// Un seul chiffre en euros dans le tableau Statistiques (Kamel, 2026-08-31 : "on va rester en
// euros [...] c'est pas beau" en réaction au mélange EUR/MAD dans les cellules). Taux du jour
// (voir lib/devises.ts) passé par l'appelant, taux de secours sinon — pas de la comptabilité précise.
export function versEuros(montant: number, devise: string, madParEur: number = MAD_PAR_EUR_FIXE): number {
  return estDirham(devise) ? montant / madParEur : montant;
}

export const MOIS_LABELS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];

export function anneeStart(year: number): Date {
  return startOfYear(new Date(year, 0, 1));
}

export function anneeEnd(year: number): Date {
  return endOfMonth(new Date(year, 11, 1));
}

// Onglets Villas / Appartements / Total de la page Statistiques — Fouad, 2026-11-02 : "on a que
// les villas... un onglet villa, un onglet appartement et un onglet total". Le filtre passe par
// l'URL (?type=) pour que les KPI (composant serveur), les graphiques et le tableau suivent tous
// le même périmètre, et que l'année choisie se conserve en changeant d'onglet.
export type TypeStats = "villa" | "appartement" | "total";

export function parseTypeStats(valeur: string | undefined): TypeStats {
  return valeur === "villa" || valeur === "appartement" ? valeur : "total";
}

export function logementDansPerimetre(type: "villa" | "appartement", perimetre: TypeStats): boolean {
  return perimetre === "total" || type === perimetre;
}

// `mois` : 0 (janvier) à 11, écrit 1 à 12 dans l'adresse.
export function lienStatistiques(params: { annee?: number; mois?: number; type: TypeStats }): string {
  const search = new URLSearchParams();
  if (params.annee !== undefined) search.set("annee", String(params.annee));
  if (params.mois !== undefined) search.set("mois", String(params.mois + 1));
  if (params.type !== "total") search.set("type", params.type);
  const qs = search.toString();
  return qs ? `/statistiques?${qs}` : "/statistiques";
}
