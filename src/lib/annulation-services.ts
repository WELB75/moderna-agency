// Conditions d'annulation (Kamel, 2026-12-19) : la cuisinière (courses, préparation) et la piscine
// chauffée (72 h pour la relancer) ne s'annulent ni ne se modifient moins de 3 jours avant le jour
// réservé. Fichier sans import : testé avec node --test.

export const ANNULATION_JOURS = 3;

export function serviceAvecAnnulation(serviceKey: string): boolean {
  return serviceKey === "piscine-chauffee" || serviceKey.startsWith("cuisiniere-");
}

const JOUR_MS = 24 * 60 * 60 * 1000;

// `maintenant` : l'heure du Maroc (nowInMorocco), dont les composants UTC sont l'heure locale.
export function annulableEncore(jour: string, maintenant: Date): boolean {
  const j = Date.parse(`${jour.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(j)) return true;
  const aujourdhui = Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate());
  return (j - aujourdhui) / JOUR_MS >= ANNULATION_JOURS;
}

// Demande figée : service concerné et délai dépassé.
export function demandeVerrouillee(serviceKey: string, jour: string, maintenant: Date): boolean {
  return serviceAvecAnnulation(serviceKey) && !annulableEncore(jour, maintenant);
}
