import type { VolDonnees } from "./flightaware";

// Lecture d'un vol FlightAware pour l'affichage (sans dépendance serveur : utilisable côté navigateur).
// Heure du Maroc = UTC depuis le 20/09/2026 : on lit donc les composants UTC (voir lib/now.ts).
export type EtatVol = "programme" | "decolle" | "en_vol" | "atterri" | "annule" | "deroute";

export function etatVol(v: VolDonnees): EtatVol {
  if (v.annule) return "annule";
  if (v.posee || v.arrReel) return "atterri";
  if (v.deroute) return "deroute";
  if (v.decolle) return "en_vol";
  if (v.depReel) return "decolle"; // quitté la porte, pas encore décollé
  return "programme";
}

export const LIBELLE_ETAT: Record<EtatVol, string> = {
  programme: "Pas encore décollé",
  decolle: "Roule vers la piste",
  en_vol: "En vol",
  atterri: "Atterri",
  annule: "Vol annulé",
  deroute: "Vol dérouté",
};

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);

export function departMs(v: VolDonnees): number { return ms(v.decolle ?? v.depReel ?? v.depEstime ?? v.depPrevu); }
export function arriveeMs(v: VolDonnees): number { return ms(v.posee ?? v.arrReel ?? v.arrEstime ?? v.arrPrevu); }

// 0 à 1 : position de l'avion entre Hambourg et Marrakech.
export function progressionVol(v: VolDonnees, maintenantMs: number): number {
  const e = etatVol(v);
  if (e === "atterri") return 1;
  if (e === "programme" || e === "annule") return 0;
  const dep = ms(v.decolle ?? v.depReel);
  const arr = arriveeMs(v);
  if (Number.isFinite(dep) && Number.isFinite(arr) && arr > dep) {
    const t = (maintenantMs - dep) / (arr - dep);
    return Math.min(0.98, Math.max(0.02, t));
  }
  return Math.min(0.98, Math.max(0.02, v.progres / 100));
}

// Retard à l'arrivée en minutes (négatif = en avance), par rapport à l'horaire prévu.
export function retardArriveeMin(v: VolDonnees): number | null {
  const prevu = ms(v.arrPrevu);
  const reel = ms(v.arrReel ?? v.arrEstime);
  if (!Number.isFinite(prevu) || !Number.isFinite(reel)) return null;
  return Math.round((reel - prevu) / 60000);
}

export function retardDepartMin(v: VolDonnees): number | null {
  const prevu = ms(v.depPrevu);
  const reel = ms(v.decolle ?? v.depReel ?? v.depEstime);
  if (!Number.isFinite(prevu) || !Number.isFinite(reel)) return null;
  return Math.round((reel - prevu) / 60000);
}

const deux = (n: number) => String(n).padStart(2, "0");
export function hhmmMaroc(iso: string | null): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  return `${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}`;
}
export function hhmmFuseau(iso: string | null, fuseau: string): string {
  if (!iso) return "--:--";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

export function libelleRetard(min: number | null): string {
  if (min === null) return "";
  if (Math.abs(min) < 5) return "à l'heure";
  return min > 0 ? `${min} min de retard` : `${-min} min d'avance`;
}

// « 2 h 15 », « 45 min » : durée d'un retard pour le tableau d'affichage.
export function dureeRetard(min: number): string {
  const m = Math.abs(Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${deux(r)}`;
}

export type TonTableau = "ok" | "retard" | "vol" | "pose" | "annule";
export type EtatTableau = { ton: TonTableau; libelle: string; retardMin: number | null };

// Ce qu'affiche le tableau « comme à l'aéroport » : RETARDÉ dès 15 min d'écart à l'arrivée.
export function etatTableau(v: VolDonnees): EtatTableau {
  const e = etatVol(v);
  const retard = retardArriveeMin(v);
  const long = retard !== null && retard >= 15;
  if (e === "annule") return { ton: "annule", libelle: "ANNULÉ", retardMin: retard };
  if (e === "atterri") return { ton: "pose", libelle: `ATTERRI ${hhmmMaroc(v.posee ?? v.arrReel)}`, retardMin: retard };
  if (e === "deroute") return { ton: "annule", libelle: "DÉROUTÉ", retardMin: retard };
  if (e === "en_vol" || e === "decolle") return { ton: long ? "retard" : "vol", libelle: long ? `EN VOL · RETARD ${dureeRetard(retard!)}` : "EN VOL", retardMin: retard };
  if (long) return { ton: "retard", libelle: `RETARDÉ ${dureeRetard(retard!)}`, retardMin: retard };
  return { ton: "ok", libelle: "À L'HEURE", retardMin: retard };
}

// « 00:35 » ou « 00:35 · 19/12 » quand la nouvelle heure tombe un autre jour que l'horaire prévu.
export function heureAvecJour(iso: string | null, refIso: string | null): string {
  const h = hhmmMaroc(iso);
  if (!iso || !refIso) return h;
  const a = new Date(iso);
  const b = new Date(refIso);
  if (a.getUTCDate() === b.getUTCDate() && a.getUTCMonth() === b.getUTCMonth()) return h;
  return `${h} · ${deux(a.getUTCDate())}/${deux(a.getUTCMonth() + 1)}`;
}
