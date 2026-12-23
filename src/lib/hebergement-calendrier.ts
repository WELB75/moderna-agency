// Calendrier public de l'espace hébergements : prix direct de chaque nuit et nuits déjà prises,
// pour colorer le calendrier du voyageur (vert = moins cher, rouge = plus cher) et ne lui laisser
// choisir que des séjours possibles. Fichier sans dépendance serveur : importable côté client.
//
// Règle des nuits (Kamel, 2026-12-23) : 2 nuits minimum partout, sauf la nuit isolée, coincée
// entre deux réservations, qui reste réservable seule.

export const NUITS_MIN = 2;
export const HORIZON_JOURS = 365;

const JOUR_MS = 86_400_000;

export type CalendrierLogement = {
  id: string;
  prix: (number | null)[]; // prix direct de chaque nuit, en euros, à partir de `debut`
  pris: number[]; // index des nuits indisponibles
};

export type CalendrierPublic = { debut: string; jours: number; logements: CalendrierLogement[] };

export function ajouterJours(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);
}

export function indexJour(debut: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / JOUR_MS);
}

// Une nuit isolée : libre, alors que la veille et le lendemain sont pris.
export function nuitIsolee(pris: ReadonlySet<number>, i: number): boolean {
  return !pris.has(i) && pris.has(i - 1) && pris.has(i + 1);
}

// Séjour de l'arrivée (incluse) au départ (exclu) : toutes les nuits libres, et au moins 2 nuits,
// ou une seule si c'est une nuit isolée.
export function sejourPossible(pris: ReadonlySet<number>, arrivee: number, depart: number, jours: number): boolean {
  const nuits = depart - arrivee;
  if (arrivee < 0 || nuits < 1 || depart > jours) return false;
  for (let i = arrivee; i < depart; i++) if (pris.has(i)) return false;
  return nuits >= NUITS_MIN || nuitIsolee(pris, arrivee);
}

// Peut-on arriver ce jour-là ? Il faut au moins un séjour possible qui commence ce jour.
export function arriveePossible(pris: ReadonlySet<number>, i: number, jours: number): boolean {
  return sejourPossible(pris, i, i + NUITS_MIN, jours) || sejourPossible(pris, i, i + 1, jours);
}

export type Seuils = { bas: number; haut: number } | null;

// Seuils de couleur d'une série de prix (un mois affiché) : le tiers le moins cher en vert, le
// cinquième le plus cher en rouge. Si tous les prix se valent (moins de 10 % d'écart), pas de
// couleur : rien n'est vraiment « moins cher ».
export function seuilsPrix(prix: number[]): Seuils {
  const tries = prix.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (tries.length < 4) return null;
  const min = tries[0];
  const max = tries[tries.length - 1];
  if (max < min * 1.1) return null;
  const centile = (q: number) => tries[Math.min(tries.length - 1, Math.floor(q * (tries.length - 1)))];
  return { bas: centile(0.3), haut: Math.max(centile(0.8), Math.ceil(min * 1.1)) };
}

export type Niveau = "bas" | "moyen" | "haut";

export function niveauPrix(prix: number | null, seuils: Seuils): Niveau {
  if (prix == null || !seuils) return "moyen";
  if (prix <= seuils.bas) return "bas";
  if (prix >= seuils.haut) return "haut";
  return "moyen";
}

export type JourVue = {
  prix: number | null; // prix de la nuit (le moins cher parmi les logements libres)
  libre: boolean; // la nuit est libre dans au moins un logement
  arrivee: boolean; // on peut arriver ce jour-là
};

// Vue « tous logements » du calendrier : un jour est libre dès qu'un logement l'est, et son prix
// est celui du logement libre le moins cher.
export function vueCalendrier(logements: CalendrierLogement[], jours: number): { vue: JourVue[]; pris: ReadonlySet<number>[] } {
  const pris = logements.map((l) => new Set(l.pris));
  const vue: JourVue[] = [];
  for (let i = 0; i < jours; i++) {
    let prix: number | null = null;
    let libre = false;
    let arrivee = false;
    logements.forEach((l, k) => {
      if (pris[k].has(i)) return;
      libre = true;
      const p = l.prix[i];
      if (p != null && (prix == null || p < prix)) prix = p;
      if (!arrivee && arriveePossible(pris[k], i, jours)) arrivee = true;
    });
    vue.push({ prix, libre, arrivee });
  }
  return { vue, pris };
}

// Un départ est valable s'il reste au moins un logement où tout le séjour est possible.
export function departPossible(pris: ReadonlySet<number>[], arrivee: number, depart: number, jours: number): boolean {
  return pris.some((p) => sejourPossible(p, arrivee, depart, jours));
}

// Estimation du séjour (somme des nuits) dans le logement le moins cher où il est possible.
export function estimationSejour(logements: CalendrierLogement[], pris: ReadonlySet<number>[], arrivee: number, depart: number, jours: number): number | null {
  let meilleur: number | null = null;
  logements.forEach((l, k) => {
    if (!sejourPossible(pris[k], arrivee, depart, jours)) return;
    let total = 0;
    for (let i = arrivee; i < depart; i++) {
      const p = l.prix[i];
      if (p == null) return;
      total += p;
    }
    if (meilleur == null || total < meilleur) meilleur = total;
  });
  return meilleur;
}

// Prix « dès X € la nuit » d'un logement : sa nuit libre la moins chère sur les prochains jours.
export function prixPlancher(l: CalendrierLogement, horizon = 120): number | null {
  const pris = new Set(l.pris);
  let min: number | null = null;
  for (let i = 0; i < Math.min(horizon, l.prix.length); i++) {
    const p = l.prix[i];
    if (p == null || pris.has(i)) continue;
    if (min == null || p < min) min = p;
  }
  return min;
}
