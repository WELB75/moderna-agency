import "server-only";

// Client FlightAware AeroAPI (clé FLIGHTAWARE_API_KEY, jamais côté navigateur). FlightAware ne
// renvoie que les vols récents ou prévus dans ~2 jours : au-delà, on garde la piste simulée.
const BASE = "https://aeroapi.flightaware.com/aeroapi";

export type VolDonnees = {
  identFa: string;
  origine: { iata: string; ville: string; fuseau: string };
  destination: { iata: string; ville: string };
  depPrevu: string | null;
  depEstime: string | null;
  depReel: string | null; // porte (pushback)
  decolle: string | null; // roues décollées
  arrPrevu: string | null;
  arrEstime: string | null;
  arrReel: string | null; // à la porte
  posee: string | null; // roues au sol
  statut: string;
  annule: boolean;
  deroute: boolean;
  progres: number; // 0-100
  position: { lat: number; lon: number; altitudeFt: number | null; vitesseKt: number | null; cap: number | null } | null;
  avion: string | null;
  terminalDepart: string | null;
  terminalArrivee: string | null;
  recuLe: string;
};

// Identifiants à essayer pour un même numéro : easyJet Europe s'appelle EJU/EC/U2 selon la source,
// FlightAware le suit sous EZY (EJU6008 → EZY6008, vérifié le 18/12/2026).
export function variantesNumeroVol(saisie: string): string[] {
  const n = saisie.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = n.match(/^([A-Z0-9]{2,3}?)(\d{1,4})$/);
  if (!m) return n ? [n] : [];
  const [, pref, num] = m;
  const familleEasyJet = ["EJU", "EZY", "U2", "EC", "EZS", "EJA"];
  const liste = familleEasyJet.includes(pref) ? [`${pref}${num}`, ...familleEasyJet.map((p) => `${p}${num}`)] : [n];
  return [...new Set(liste)];
}

type FaVol = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

function convertir(f: FaVol): VolDonnees {
  const o = (f.origin ?? {}) as Record<string, unknown>;
  const d = (f.destination ?? {}) as Record<string, unknown>;
  const lp = f.last_position as Record<string, unknown> | null | undefined;
  return {
    identFa: str(f.ident) ?? "",
    origine: { iata: str(o.code_iata) ?? str(o.code) ?? "", ville: str(o.city) ?? str(o.name) ?? "", fuseau: str(o.timezone) ?? "UTC" },
    destination: { iata: str(d.code_iata) ?? str(d.code) ?? "", ville: str(d.city) ?? str(d.name) ?? "" },
    depPrevu: str(f.scheduled_out),
    depEstime: str(f.estimated_out),
    depReel: str(f.actual_out),
    decolle: str(f.actual_off),
    arrPrevu: str(f.scheduled_in),
    arrEstime: str(f.estimated_in),
    arrReel: str(f.actual_in),
    posee: str(f.actual_on),
    statut: str(f.status) ?? "",
    annule: f.cancelled === true,
    deroute: f.diverted === true,
    progres: typeof f.progress_percent === "number" ? f.progress_percent : 0,
    position: lp && typeof lp.latitude === "number" && typeof lp.longitude === "number"
      ? {
          lat: lp.latitude,
          lon: lp.longitude,
          altitudeFt: typeof lp.altitude === "number" ? lp.altitude * 100 : null,
          vitesseKt: typeof lp.groundspeed === "number" ? lp.groundspeed : null,
          cap: typeof lp.heading === "number" ? lp.heading : null,
        }
      : null,
    avion: str(f.aircraft_type),
    terminalDepart: str(f.terminal_origin),
    terminalArrivee: str(f.terminal_destination),
    recuLe: new Date().toISOString(),
  };
}

// Cherche le vol qui arrive à Marrakech le jour voulu (AAAA-MM-JJ, heure locale = UTC depuis le
// 20/09/2026). Retourne null si FlightAware n'a pas (encore) ce vol.
export async function chercherVol(numero: string, jourArrivee: string): Promise<{ donnees: VolDonnees | null; erreur: string | null }> {
  const cle = process.env.FLIGHTAWARE_API_KEY;
  if (!cle) return { donnees: null, erreur: "Clé FlightAware absente." };
  for (const ident of variantesNumeroVol(numero)) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/flights/${encodeURIComponent(ident)}?max_pages=1`, { headers: { "x-apikey": cle }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    } catch {
      return { donnees: null, erreur: "FlightAware ne répond pas." };
    }
    if (res.status === 401 || res.status === 403) return { donnees: null, erreur: "Clé FlightAware refusée." };
    if (res.status === 429) return { donnees: null, erreur: "Quota FlightAware atteint." };
    if (!res.ok) continue;
    const json = (await res.json()) as { flights?: FaVol[] };
    const vols = (json.flights ?? []).filter((f) => typeof f.scheduled_in === "string" || typeof f.scheduled_out === "string");
    const cible = new Date(`${jourArrivee}T12:00:00Z`).getTime();
    let meilleur: FaVol | null = null;
    let ecart = Infinity;
    for (const f of vols) {
      const t = new Date((str(f.scheduled_in) ?? str(f.scheduled_out)) as string).getTime();
      const e = Math.abs(t - cible);
      if (e < ecart) { ecart = e; meilleur = f; }
    }
    if (meilleur && ecart <= 20 * 3600 * 1000) return { donnees: convertir(meilleur), erreur: null };
  }
  return { donnees: null, erreur: "Vol introuvable pour cette date (FlightAware ne publie que les ~2 prochains jours)." };
}
