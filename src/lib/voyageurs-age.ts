// Mineur à la date d'arrivée ? Les enfants n'ont pas de bulletin de police, seulement la photo de
// leur pièce. Date illisible : compté comme adulte. Testé avec node --test.
export function estMineur(dateNaissance: string, arrivee: Date): boolean {
  const t = dateNaissance.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  const fr = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(t);
  const n = iso ? [iso[1], iso[2], iso[3]] : fr ? [fr[3], fr[2], fr[1]] : null;
  if (!n) return false;
  const [a, m, j] = n.map(Number);
  const dixHuitAns = Date.UTC(a + 18, m - 1, j);
  return dixHuitAns > arrivee.getTime();
}
