// Conversions dans les devis (Kamel, 2026-12-18) : euros vers dirhams au taux 11, dirhams vers
// euros au taux 10 (10 MAD = 1 EUR). Deux taux différents, volontairement : à ne pas confondre
// avec le taux fixe de 11 des autres conversions de l'app (lib/devises.ts). Sans import : utilisable
// côté client et dans les tests.
export const TAUX_DEVIS_EUR_VERS_MAD = 11;
export const TAUX_DEVIS_MAD_VERS_EUR = 10;

function code(d: string | null | undefined): string {
  const c = (d ?? "").trim().toUpperCase();
  return c === "DH" || c === "DHS" ? "MAD" : c || "EUR";
}

// Seules les devises EUR et MAD sont converties ; toute autre devise reste telle quelle.
export function convertirPourDevis(montant: number, de: string, vers: string): number {
  const a = code(de);
  const b = code(vers);
  if (a === b) return montant;
  if (a === "EUR" && b === "MAD") return Math.round(montant * TAUX_DEVIS_EUR_VERS_MAD);
  if (a === "MAD" && b === "EUR") return Math.round((montant / TAUX_DEVIS_MAD_VERS_EUR) * 100) / 100;
  return montant;
}
