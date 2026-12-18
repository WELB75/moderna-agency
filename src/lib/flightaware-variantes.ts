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
