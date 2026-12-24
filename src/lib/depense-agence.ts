// « Moderna Agency » dans les logements concernés d'une dépense (Kamel, 2026-12-24) : la dépense est
// pour l'agence elle-même. Elle est enregistrée sans logement (donc jamais imputée à un
// propriétaire) et reconnue par le début de sa description. Sans accès base, testé avec node --test.
export const AGENCE_CHOIX = "agence";
export const AGENCE_LIBELLE = "Moderna Agency";
const SEPARATEUR = " · ";

export function descriptionAgence(description: string | null): string {
  return description ? `${AGENCE_LIBELLE}${SEPARATEUR}${description}` : AGENCE_LIBELLE;
}

export function lireDepenseAgence(e: { type: string; villaNom: string | null; description: string | null }): { agence: boolean; description: string | null } {
  const d = e.description;
  if (e.type !== "depense" || e.villaNom || !d) return { agence: false, description: d };
  if (d === AGENCE_LIBELLE) return { agence: true, description: null };
  const debut = AGENCE_LIBELLE + SEPARATEUR;
  return d.startsWith(debut) ? { agence: true, description: d.slice(debut.length) } : { agence: false, description: d };
}
