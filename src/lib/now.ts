const TIMEZONE = "Africa/Casablanca";
const RETOUR_GMT_MS = Date.UTC(2026, 8, 20, 1, 0, 0); // 20/09/2026 02:00 (UTC+1) = 01:00 UTC

/**
 * L'heure actuelle à Marrakech, représentée comme un Date "UTC" dont les
 * composants correspondent à l'heure locale marocaine. Nécessaire car les
 * dates de check-in/check-out sont stockées de la même façon (l'heure
 * affichée est stockée telle quelle en UTC, sans conversion) — comparer un
 * `new Date()` réel (vrai UTC) créerait un décalage d'1h avec le Maroc.
 */
export function nowInMorocco(): Date {
  // Le Maroc est revenu à l'heure GMT (UTC+0) le 20/09/2026 à 2 h, pour de bon (décret 2.26.530).
  // Les serveurs dont la base des fuseaux est plus ancienne croient encore à UTC+1 : l'heure
  // « marocaine » avançait alors d'une heure de trop (avion, retards, arrivées passées).
  const maintenant = Date.now();
  if (maintenant >= RETOUR_GMT_MS) return new Date(maintenant);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";

  return new Date(
    Date.UTC(
      Number(get("year")),
      Number(get("month")) - 1,
      Number(get("day")),
      Number(get("hour") === "24" ? "0" : get("hour")),
      Number(get("minute")),
      Number(get("second"))
    )
  );
}

/**
 * Formate un Date en lisant ses composants UTC directement (jamais le fuseau du
 * navigateur/serveur), pour rester cohérent avec le stockage "heure locale marocaine
 * stockée telle quelle en UTC" utilisé partout ailleurs. À utiliser dans tout composant
 * client ("use client") qui affiche une heure de check-in/check-out/validation — sans ça,
 * l'hydratation applique le fuseau du navigateur et décale l'heure affichée d'1h.
 */
export function formatUtcTime(date: Date): string {
  const h = String(date.getUTCHours()).padStart(2, "0");
  const m = String(date.getUTCMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function formatUtcDayMonthTime(date: Date): string {
  const d = String(date.getUTCDate()).padStart(2, "0");
  const mo = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${d}/${mo} ${formatUtcTime(date)}`;
}
