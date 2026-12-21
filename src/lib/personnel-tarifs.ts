import { differenceInCalendarDays, startOfDay } from "date-fns";
import { nowInMorocco } from "@/lib/now";

// L'exemption "payé par le propriétaire" est propre à certaines personnes précises pour une
// villa donnée (ex. Khaoula pour la Villa Sofya, Aisha pour la Villa Wimiliim), pas à toute la
// villa : les autres femmes de ménage/cuisinières qui y interviennent restent payées par
// l'agence normalement.
export function estPayeParProprietaire(noms: string[] | null | undefined, nom: string): boolean {
  if (!noms || noms.length === 0) return false;
  const cible = nom.trim().toLowerCase();
  return noms.some((n) => n.trim().toLowerCase() === cible);
}

// Tarifs fixes payés en liquide, définis une seule fois ici pour que le calcul soit cohérent
// partout : 200 MAD par ménage confirmé fait ; côté cuisine, 100 MAD/jour si elle ne fait que
// le petit-déjeuner, 200 MAD/jour si elle fait aussi le déjeuner.
export const TARIF_MENAGE = 200;

// Cuisine repas par repas (Kamel, 2026-12-19) : chaque repas (petit-déjeuner, déjeuner OU dîner) est
// payé 100 MAD à la cuisinière. Les anciennes lignes (sans détail) valent « jours x 1 repas » en
// petit-déjeuner seul et « jours x 2 repas » avec le déjeuner : 100 / 200 MAD par jour comme avant.
export const TARIF_REPAS = 100;

// Nombre de repas payés à une cuisinière pour un séjour : le détail enregistré (nbRepas) quand il
// existe, sinon l'équivalent de l'ancienne règle jours x formule.
export function nbRepasCuisine(a: { nbJours: number | null; avecDejeuner: boolean; nbRepas?: number | null }, nuits: number): number {
  if (a.nbRepas != null) return Math.max(0, a.nbRepas);
  return (a.nbJours ?? Math.max(1, nuits)) * (a.avecDejeuner ? 2 : 1);
}
export const TARIF_CUISINE_PETIT_DEJEUNER = 100;
export const TARIF_CUISINE_PETIT_DEJEUNER_DEJEUNER = 200;

// Appartements « cosy » (domaine Noria) : ménage à 100 MAD pour 1 chambre, 150 MAD pour 2 chambres
// (Kamel, 2026-09-29 : « 100 MAD pour une chambre et 150 MAD pour les deux chambres »). Le 2026-12-20
// tout était passé à 150, puis le 2026-12-21 tout à 100 (Touria à Lina cosy, 1 chambre : « c'est
// que 100dh ») — jusqu'à ce qu'Imen rappelle le même jour que l'Amal cosy (2 chambres) est à 150 :
// le barème selon la taille revient. Le nombre de chambres est celui de la fiche du logement
// (villas.nb_chambres) ; non renseigné, l'appartement compte pour 1 chambre. Les villas et les
// autres appartements (ex. Prestigia) restent à 200 MAD. Le rafraîchissement est à 100 MAD partout.
export const TARIF_MENAGE_COSY = 100;
export const TARIF_MENAGE_COSY_2_CHAMBRES = 150;

export type VillaTarifContext = { domaineNom: string | null; nbChambres: number | null };

// Exporté (contrairement à la version interne ci-dessous) pour les estimations affichées AVANT
// que le ménage soit confirmé fait (ex. "cash à prévoir" sur le tableau de bord) — montantMenageDu
// ne convient pas là puisqu'il renvoie toujours 0 tant que faitAt est vide.
export function tarifMenageJournalier(villa: VillaTarifContext | null): number {
  if (villa?.domaineNom !== "Noria") return TARIF_MENAGE;
  return (villa.nbChambres ?? 1) >= 2 ? TARIF_MENAGE_COSY_2_CHAMBRES : TARIF_MENAGE_COSY;
}

// Le ménage est dû dès qu'il est confirmé fait (pas juste affecté) — c'est le moment où,
// dans la réalité, la villa est propre et prête pour l'arrivée suivante. `nbJours` permet de
// couvrir aussi la femme de ménage sollicitée PENDANT le séjour (pas seulement le nettoyage de
// fin de séjour) : même tarif journalier que le ménage de fin de séjour, Kamel 2026-08-06 — nul
// (cas le plus courant, un seul passage) revient au comportement d'origine. `villa` optionnel :
// omis (ou domaine différent de Noria), retombe sur le tarif villa standard (200 MAD/jour).
//
// Ménage jour par jour (Kamel, 2026-12-20) : chaque jour de service pendant le séjour est soit un
// rafraîchissement (100 MAD), soit un vrai ménage (200 MAD). Quand le détail existe,
// `montantDetail` (personnel_affectations.montant_menage) est prioritaire sur nbJours x tarif.
export { TARIF_RAFRAICHISSEMENT, TARIF_MENAGE_JOUR } from "@/lib/menage-jours-format";

export function montantMenageDu(
  faitAt: Date | null,
  nbJours: number | null = null,
  villa: VillaTarifContext | null = null,
  montantDetail: number | null = null
): number {
  if (!faitAt) return 0;
  if (montantDetail != null) return Math.max(0, montantDetail);
  return (nbJours ?? 1) * tarifMenageJournalier(villa);
}

// La cuisine est due au check-out du client (son séjour, donc son besoin de cuisine, est
// terminé) — pas avant, même si elle a été affectée à l'avance.
//
// Exception, Kamel 2026-08-28 : "khadija a fait qu'un jour donc je l'ai deja payer" — quand
// plusieurs personnes se partagent les jours d'une même réservation (voir
// planning-jours-affectation.ts), celle qui a fini SA part n'a pas à attendre que le CLIENT
// parte pour être payée : `finTravaillePersonneSiPartagee` (sa propre date de fin, seulement
// quand elle partage avec quelqu'un d'autre) débloque le paiement dès que cette date est
// atteinte, indépendamment du check-out du séjour. Le cas normal (une seule personne sur toute
// la mission) n'est pas concerné : il continue d'exiger le check-out validé, comme avant.
export function montantCuisineDu(
  nbJours: number | null,
  checkIn: Date,
  checkOut: Date,
  checkoutValideAt: Date | null,
  avecDejeuner: boolean,
  finTravaillePersonneSiPartagee: Date | null = null,
  now: Date = nowInMorocco(),
  // Détail repas par repas (personnel_affectations.nb_repas) : prioritaire quand il est renseigné.
  nbRepas: number | null = null
): number {
  const dejaTermine =
    checkoutValideAt !== null ||
    (finTravaillePersonneSiPartagee !== null && startOfDay(finTravaillePersonneSiPartagee) <= startOfDay(now));
  if (!dejaTermine) return 0;
  const nuits = Math.max(1, differenceInCalendarDays(checkOut, checkIn));
  return nbRepasCuisine({ nbJours, avecDejeuner, nbRepas }, nuits) * TARIF_REPAS;
}
