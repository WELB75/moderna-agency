// Règle de complétion de la fiche police « voyageur par voyageur » (Fouad, 2026-10-31) : la fiche
// est terminée quand tous les adultes attendus sont enregistrés. Sans nombre attendu connu (fiche
// libre sans réservation), un seul adulte enregistré suffit, comme avant.
export function ficheTerminee(recus: number, attendus: number | null): boolean {
  return attendus && attendus > 0 ? recus >= attendus : recus > 0;
}

// Nombre de passeports qu'il manque encore (null si le nombre attendu est inconnu).
export function passeportsManquants(recus: number, attendus: number | null): number | null {
  return attendus && attendus > 0 ? Math.max(0, attendus - recus) : null;
}

// Un même voyageur scanné deux fois ne compte qu'une fois (Francisco, 2026-12-07 : le passeport de
// Sarah envoyé deux fois, « GUIMARAES » puis « GUIMARÃES », affichait 5/6 au lieu de 4/6).
export type Voyageur = { nom: string | null; prenom: string | null; numeroPiece: string | null; dateNaissance: string | null };

function normaliser(s: string | null): string {
  return (s ?? "").normalize("NFD").replace(/[^a-zA-Z0-9؀-ۿ]/g, "").toLowerCase();
}

export function memeVoyageur(a: Voyageur, b: Voyageur): boolean {
  const numero = normaliser(a.numeroPiece);
  if (numero && numero === normaliser(b.numeroPiece)) return true;
  const nom = normaliser(a.prenom) + "|" + normaliser(a.nom);
  return nom !== "|" && nom === normaliser(b.prenom) + "|" + normaliser(b.nom) && (a.dateNaissance ?? "") === (b.dateNaissance ?? "");
}

export function voyageursDistincts<T extends Voyageur>(liste: T[]): T[] {
  return liste.filter((v, i) => !liste.slice(0, i).some((autre) => memeVoyageur(autre, v)));
}

// « SARAH VICTORIA » + « MIRANDA GUIMARÃES » -> « Sarah Guimarães » : assez court pour la liste.
export function nomCourt(v: { nom: string | null; prenom: string | null }): string {
  const mots = [v.prenom?.trim().split(/\s+/)[0], v.nom?.trim().split(/\s+/).at(-1)].filter((m): m is string => Boolean(m));
  return mots.map((m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()).join(" ") || "?";
}
