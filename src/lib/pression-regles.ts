// Pression sur les responsables (Kamel, 2026-12-29 : « envoyer des notifs à Mohamed et à Imane pour
// les responsabiliser… écrire leurs noms ou faire un système de pression »). Choix arrêtés avec lui :
// Mohamed répond des villas, Imane des appartements ; alerte tout de suite, relance toutes les
// 30 min tant que ce n'est pas fait, retard affiché à toute l'équipe au bout de 2 h ; de 9 h à 21 h (Maroc).
// Ce fichier : les règles, sans accès base (testé avec node --test). L'envoi est dans pression.ts.

export type Responsable = "mohamed" | "imane";

export const NOM_RESPONSABLE: Record<Responsable, string> = { mohamed: "Mohamed", imane: "Imane" };

export type TachePression = {
  cle: string;
  responsable: Responsable;
  // « Demande à confirmer — Lilas · Paul (cuisinière le 30/12) »
  libelle: string;
};

export const HEURE_DEBUT = 9;
export const HEURE_FIN = 21;
// Un peu moins de 30 min : le déclencheur (GitHub Actions) n'est jamais à la seconde près.
export const ECART_RELANCE_MS = 25 * 60 * 1000;
export const DELAI_ESCALADE_MIN = 120;

// Logement inconnu (message d'un numéro sans séjour) : Mohamed.
export function responsableDe(typeLogement: string | null | undefined): Responsable {
  return typeLogement === "appartement" ? "imane" : "mohamed";
}

// Le Maroc est à l'heure GMT depuis le 20/09/2026 (voir lib/now.ts) : on lit l'heure UTC, sans la
// base des fuseaux du serveur, parfois restée à UTC+1.
export function dansLesHeures(d: Date): boolean {
  const h = d.getUTCHours();
  return h >= HEURE_DEBUT && h < HEURE_FIN;
}

// Minutes écoulées entre deux instants en ne comptant que 9 h – 21 h : une tâche arrivée à 20 h 45
// ne « remonte » pas à Kamel dès le lendemain 9 h. Compté par pas de 5 min, sur 7 jours au plus.
export function minutesOuvrees(depuis: Date, jusqua: Date): number {
  const pas = 5 * 60 * 1000;
  const debut = Math.max(depuis.getTime(), jusqua.getTime() - 7 * 86_400_000);
  let n = 0;
  for (let t = debut; t + pas <= jusqua.getTime(); t += pas) if (dansLesHeures(new Date(t))) n += 5;
  return n;
}

export function duree(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

export type TacheSuivie = TachePression & { vueAt: Date; nb: number; escaladeAt: Date | null };

export function titreRelance(responsable: Responsable, taches: TacheSuivie[]): string {
  const n = taches.length;
  const relance = Math.max(...taches.map((t) => t.nb));
  const quoi = n === 1 ? "1 chose t'attend" : `${n} choses t'attendent`;
  return `${NOM_RESPONSABLE[responsable]}, ${quoi}${relance > 0 ? ` — relance n°${relance}` : ""}`;
}

// Une seule ligne (les modèles WhatsApp refusent les retours à la ligne), la plus ancienne d'abord.
export function resumeTaches(taches: TacheSuivie[], max = 4): string {
  const tri = [...taches].sort((a, b) => a.vueAt.getTime() - b.vueAt.getTime());
  const lignes = tri.slice(0, max).map((t, i) => `${i + 1}) ${t.libelle}`);
  if (tri.length > max) lignes.push(`et ${tri.length - max} autre${tri.length - max > 1 ? "s" : ""}`);
  return lignes.join(" ; ").replace(/\s+/g, " ").slice(0, 700);
}

export function plusAncienneMin(taches: TacheSuivie[], maintenant: Date): number {
  return Math.max(0, ...taches.map((t) => minutesOuvrees(t.vueAt, maintenant)));
}

export function aEscalader(taches: TacheSuivie[], maintenant: Date): TacheSuivie[] {
  return taches.filter((t) => !t.escaladeAt && minutesOuvrees(t.vueAt, maintenant) >= DELAI_ESCALADE_MIN);
}
