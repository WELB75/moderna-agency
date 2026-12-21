// Ménage jour par jour (Kamel, 2026-12-20) : pendant le séjour, chaque jour de service est soit un
// rafraîchissement (100 MAD pour la femme de ménage), soit un vrai ménage (200 MAD). Même principe
// que le planning de cuisine repas par repas. Fonctions PURES (aucun accès base, testées avec
// node --test) ; la base est dans lib/menage-jours.ts.
// Tarifs payés à la femme de ménage pour un jour de service pendant le séjour : le rafraîchissement
// est à 100 MAD partout ; le ménage vaut 200 MAD en villa et 100 ou 150 MAD dans un appartement cosy (1 ou 2 chambres)
// (tarifMenage, voir tarifMenageJournalier dans personnel-tarifs.ts).
export const TARIF_RAFRAICHISSEMENT = 100;
export const TARIF_MENAGE_JOUR = 200;

export type TypeService = "rafraichissement" | "menage";
export const TYPES_SERVICE: TypeService[] = ["rafraichissement", "menage"];
export const LIBELLE_SERVICE: Record<TypeService, string> = { rafraichissement: "Rafraîchissement", menage: "Ménage" };
export function tarifService(type: TypeService, tarifMenage: number = TARIF_MENAGE_JOUR): number {
  return type === "menage" ? tarifMenage : TARIF_RAFRAICHISSEMENT;
}

export type ServiceLigne = { jour: string; type: TypeService; personnelId: string };

export function estTypeService(x: unknown): x is TypeService {
  return x === "rafraichissement" || x === "menage";
}

// Ce qu'on doit à une personne d'après ses jours de service : un seul type par jour, donc un jour
// compte une fois.
export function resumerServices(lignes: ServiceLigne[], personnelId: string, tarifMenage: number = TARIF_MENAGE_JOUR): { jours: number; rafraichissements: number; menages: number; montant: number } {
  const siens = lignes.filter((l) => l.personnelId === personnelId);
  const rafraichissements = siens.filter((l) => l.type === "rafraichissement").length;
  const menages = siens.filter((l) => l.type === "menage").length;
  return { jours: siens.length, rafraichissements, menages, montant: rafraichissements * TARIF_RAFRAICHISSEMENT + menages * tarifMenage };
}

export function libelleResume(r: { rafraichissements: number; menages: number }): string {
  const parts: string[] = [];
  if (r.menages > 0) parts.push(`${r.menages} ménage${r.menages > 1 ? "s" : ""}`);
  if (r.rafraichissements > 0) parts.push(`${r.rafraichissements} rafraîchissement${r.rafraichissements > 1 ? "s" : ""}`);
  return parts.join(" + ");
}
