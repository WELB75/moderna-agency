// Date du jour à Marrakech (AAAA-MM-JJ), utilisable dans le navigateur.
export function jourMaroc(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
