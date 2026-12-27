// Rappels de caution (Kamel, 2026-12-27) : J-7, J-3, J-1 et jour J. Logique pure, testée dans
// rappels-regles.test.ts. Pas avant J-7 : une empreinte ne tient que 7 jours.
export const PALIERS = [7, 3, 1, 0] as const;
export type Palier = (typeof PALIERS)[number];

// `aujourdhui` et `arrivee` : dates "AAAA-MM-JJ" à l'heure du Maroc.
export function joursAvant(aujourdhui: string, arrivee: string): number {
  return Math.round((Date.parse(`${arrivee}T00:00:00Z`) - Date.parse(`${aujourdhui}T00:00:00Z`)) / 86_400_000);
}

// Rappel à envoyer aujourd'hui, ou null. Seul le palier en cours compte : une réservation de
// dernière minute ne reçoit pas les rappels déjà passés.
export function palierDu(jours: number, dejaEnvoyes: number[]): Palier | null {
  if (jours < 0 || jours > PALIERS[0]) return null;
  const palier = [...PALIERS].reverse().find((p) => jours <= p)!;
  return dejaEnvoyes.some((p) => p <= palier) ? null : palier;
}

// Jamais Airbnb ni les blocages/famille : uniquement Booking.com et Direct.
export function canalDuRappel(canal: string | null): "booking" | "direct" | null {
  const c = (canal ?? "").trim().toLowerCase();
  if (c.startsWith("booking")) return "booking";
  return c === "direct" ? "direct" : null;
}
