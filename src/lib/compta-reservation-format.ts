
// Détail comptable d'une réservation, pour la comptable (Kamel, 2026-11-03) : "à chaque fois tous
// les détails : cet argent-là qu'on a encaissé, ok, mais combien va au ménage, combien va à ça".
// Jusqu'ici ce détail vivait dans la note libre de la réservation ("500/nuit, ménage 200 dh,
// total 1200 dh"), donc invisible pour les chiffres. Deux blocs distincts :
// - ce qui est FACTURÉ au client, ligne par ligne, comme le devis détaillé (séjour, ménage de
//   fin de séjour, cuisinière, piscine chauffée, ménage journalier...) ;
// - ce que le séjour COÛTE à l'agence (ménage, cuisine, dépenses de caisse liées).
// Ce fichier ne contient que des fonctions pures (testées), sans accès base.

// Même règle que estDirham de lib/devises.ts, recopiée ici pour que ce fichier reste sans import
// (les tests tournent avec node --test, qui ne résout pas l'alias "@/").
function estDirham(devise: string | null | undefined): boolean {
  const code = (devise ?? "").trim().toUpperCase();
  return code === "MAD" || code === "DH" || code === "DHS";
}

export type CategorieLigne = "sejour" | "menage" | "cuisine" | "piscine" | "menage_journalier" | "autre";

export const CATEGORIES_LIGNES: { id: CategorieLigne; label: string; unite: string }[] = [
  { id: "sejour", label: "Séjour (nuitées)", unite: "nuit" },
  { id: "menage", label: "Ménage de fin de séjour", unite: "forfait" },
  { id: "cuisine", label: "Service cuisinière", unite: "jour" },
  { id: "piscine", label: "Piscine chauffée", unite: "jour" },
  { id: "menage_journalier", label: "Ménage pendant le séjour", unite: "jour" },
  { id: "autre", label: "Autre option", unite: "forfait" },
];

export function libelleCategorie(id: string): string {
  return CATEGORIES_LIGNES.find((c) => c.id === id)?.label ?? "Autre option";
}

export type LigneFacture = {
  id?: string;
  categorie: CategorieLigne;
  libelle: string;
  quantite: number;
  prixUnitaire: number;
};

export function arrondir(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function montantLigne(l: Pick<LigneFacture, "quantite" | "prixUnitaire">): number {
  return arrondir(l.quantite * l.prixUnitaire);
}

export function totalFacture(lignes: LigneFacture[]): number {
  return arrondir(lignes.reduce((s, l) => s + montantLigne(l), 0));
}

export function totalParCategorie(lignes: LigneFacture[]): { categorie: CategorieLigne; montant: number }[] {
  const parCat = new Map<CategorieLigne, number>();
  for (const l of lignes) parCat.set(l.categorie, (parCat.get(l.categorie) ?? 0) + montantLigne(l));
  return CATEGORIES_LIGNES.filter((c) => parCat.has(c.id)).map((c) => ({ categorie: c.id, montant: arrondir(parCat.get(c.id) ?? 0) }));
}

// Nombre saisi à la française ("1 200,50") ou à l'anglaise ; vide ou illisible => 0.
export function lireNombre(valeur: string | number | null | undefined): number {
  if (typeof valeur === "number") return Number.isFinite(valeur) ? valeur : 0;
  const propre = String(valeur ?? "")
    .replace(/\s| /g, "")
    .replace(",", ".");
  const n = Number(propre);
  return Number.isFinite(n) ? n : 0;
}

// Point de départ proposé à la comptable/à l'équipe quand rien n'est encore détaillé : le loyer
// connu est coupé en "séjour" + "ménage" si les frais de ménage sont renseignés. On ne devine pas
// si les frais de ménage sont déjà inclus dans le loyer : c'est une proposition à valider, qui
// part du principe qu'ils le sont (cas du devis type : total = nuitées + ménage + options).
export function suggererLignes(entree: { loyerTotal: number | null; fraisMenage: number | null; nuits: number }): LigneFacture[] {
  const loyer = entree.loyerTotal ?? 0;
  if (loyer <= 0) return [];
  const menage = entree.fraisMenage && entree.fraisMenage > 0 && entree.fraisMenage < loyer ? entree.fraisMenage : 0;
  const nuits = Math.max(1, entree.nuits);
  const sejour = arrondir(loyer - menage);
  // Prix par nuit seulement s'il tombe juste : sinon (2090 € sur 7 nuits = 298,571...) le total
  // dériverait d'un centime, donc une seule ligne au montant exact.
  const parNuit = arrondir(sejour / nuits);
  const tombeJuste = arrondir(parNuit * nuits) === sejour;
  const lignes: LigneFacture[] = [
    tombeJuste
      ? { categorie: "sejour", libelle: "Séjour", quantite: nuits, prixUnitaire: parNuit }
      : { categorie: "sejour", libelle: `Séjour (${nuits} nuits)`, quantite: 1, prixUnitaire: sejour },
  ];
  if (menage > 0) lignes.push({ categorie: "menage", libelle: "Frais de ménage de fin de séjour", quantite: 1, prixUnitaire: menage });
  return lignes;
}

export type CoutSejour = {
  cle: string;
  categorie: "menage" | "cuisine" | "caisse";
  libelle: string;
  montant: number; // dans la devise de la réservation
  montantOrigine: number;
  deviseOrigine: string;
  reel: boolean; // true = dépense de caisse enregistrée ; false = barème de l'agence (à payer ou payé hors caisse)
  detail: string | null;
};

export function convertir(montant: number, de: string, vers: string, madParEur: number): number {
  const deMad = estDirham(de);
  const versMad = estDirham(vers);
  if (deMad === versMad) return montant;
  return deMad ? montant / madParEur : montant * madParEur;
}

export type Ventilation = {
  devise: string;
  facture: number;
  encaisse: number;
  reste: number;
  ecartFacture: number; // facturé − loyer enregistré (0 = les lignes expliquent exactement le loyer)
  couts: CoutSejour[];
  totalCouts: number;
  solde: number; // encaissé − coûts du séjour (avant commission de la plateforme)
};

export function ventiler(entree: {
  devise: string;
  loyerTotal: number | null;
  montantPaye: number | null;
  lignes: LigneFacture[];
  couts: CoutSejour[];
}): Ventilation {
  const facture = totalFacture(entree.lignes);
  const encaisse = arrondir(entree.montantPaye ?? 0);
  const total = entree.lignes.length > 0 ? facture : arrondir(entree.loyerTotal ?? 0);
  const totalCouts = arrondir(entree.couts.reduce((s, c) => s + c.montant, 0));
  return {
    devise: entree.devise,
    facture,
    encaisse,
    reste: arrondir(Math.max(0, total - encaisse)),
    ecartFacture: entree.lignes.length > 0 && entree.loyerTotal != null ? arrondir(facture - entree.loyerTotal) : 0,
    couts: entree.couts,
    totalCouts,
    solde: arrondir(encaisse - totalCouts),
  };
}

export function formaterMontant(montant: number, devise: string): string {
  const code = (devise ?? "").trim().toUpperCase();
  const symbole = estDirham(devise) ? "MAD" : code === "EUR" || !code ? "€" : code === "USD" ? "$" : code === "GBP" ? "£" : devise;
  const texte = montant.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${texte} ${symbole}`;
}

// Montant écrit dans une note libre ("500/nuit", "ménage 200 dh", "762 €", "total 1200") : c'est du
// détail comptable, qui a sa place dans le détail financier de la réservation, pas dans une note
// où la comptable ne le voit pas.
const MONTANT_DANS_NOTE = /\d+\s*(dh|dhs|mad|€|eur|euros?)(?![a-zà-ÿ])|\b(total|acompte|tarif)\b[^\n]{0,20}\d/i;

export function noteContientUnMontant(note: string): boolean {
  return MONTANT_DANS_NOTE.test(note);
}

// Options cochables d'un clic depuis le tableau de bord (Kamel, 2026-11-03 : "on a juste à cocher
// et bam", puis "les prix par logement par rapport à ce que tu sais"). Les prix dépendent du
// logement (voir tarifsOptionsLogement dans compta-reservation.ts) : ménage de fin de séjour 60 €
// ou 80 € selon la villa, 20 € pour un appartement ; cuisinière 30 €/jour et piscine chauffée
// 30 €/jour pour les villas seulement ; ménage journalier 20 €/jour. Chaque ligne reste modifiable
// ensuite dans le détail financier.
export type TarifsOptions = {
  menage: number;
  cuisine: number | null; // petit-déjeuner + déjeuner, par jour ; null : pas proposée (appartement)
  cuisinePetitDej: number | null; // petit-déjeuner seul, par jour
  cuisineDejeuner: number | null; // déjeuner seul, par jour
  cuisineIncluse: boolean; // repas déjà compris dans le loyer de cette villa
  piscine: number | null; // null : pas de piscine chauffée à facturer (appartement)
  menageJournalier: number | null;
  menageJournalierIncluse: boolean; // femme de ménage comprise dans le loyer (Villa Sofya)
  menageFinIncluse?: boolean; // ménage de fin de séjour compris dans le loyer, rien à facturer en plus (Villa Sofya)
};

// Tarifs en euros (convertis au taux fixe de 10 pour les dirhams : 60 € = 600 MAD). Cuisinière : deux
// tarifs seulement (Kamel, 2026-11-05) : un repas seul (petit-déjeuner OU déjeuner) 200 MAD, les deux
// (petit-déjeuner + déjeuner) 300 MAD.
export const TARIFS_PAR_DEFAUT: TarifsOptions = { menage: 60, cuisine: 30, cuisinePetitDej: 20, cuisineDejeuner: 20, cuisineIncluse: false, piscine: 30, menageJournalier: 20, menageJournalierIncluse: false };

export const OPTIONS_RAPIDES: { categorie: CategorieLigne; label: string; parJour: boolean }[] = [
  { categorie: "menage", label: "Ménage de fin de séjour", parJour: false },
  { categorie: "cuisine", label: "Service cuisinière", parJour: true },
  { categorie: "piscine", label: "Piscine chauffée", parJour: true },
  { categorie: "menage_journalier", label: "Ménage pendant le séjour", parJour: true },
];

// Prix unitaire proposé pour une option, ou null si elle n'existe pas pour ce logement. Les frais
// de ménage déjà enregistrés sur la réservation (ce qui a été réellement facturé) priment.
export function prixOption(categorie: CategorieLigne, tarifs: TarifsOptions, fraisMenage: number | null): number | null {
  switch (categorie) {
    case "menage":
      if (tarifs.menageFinIncluse) return null;
      return fraisMenage && fraisMenage > 0 ? fraisMenage : tarifs.menage;
    case "cuisine":
      return tarifs.cuisineIncluse ? null : tarifs.cuisine;
    case "piscine":
      return tarifs.piscine;
    case "menage_journalier":
      return tarifs.menageJournalierIncluse ? null : tarifs.menageJournalier;
    default:
      return null;
  }
}

// Option déjà comprise dans le loyer de ce logement : affichée « incluse », pas cochable.
export function optionIncluse(categorie: CategorieLigne, tarifs: TarifsOptions): boolean {
  return (categorie === "menage" && Boolean(tarifs.menageFinIncluse)) || (categorie === "cuisine" && tarifs.cuisineIncluse) || (categorie === "menage_journalier" && tarifs.menageJournalierIncluse);
}

export type ContexteOptions = { nuits: number; fraisMenage: number | null; loyerTotal: number | null; tarifs: TarifsOptions };

export function ligneParDefaut(categorie: CategorieLigne, contexte: ContexteOptions): LigneFacture | null {
  const opt = OPTIONS_RAPIDES.find((o) => o.categorie === categorie);
  const prix = prixOption(categorie, contexte.tarifs, contexte.fraisMenage);
  if (!opt || prix === null) return null;
  const libelle = categorie === "cuisine" ? libelleCuisine("Petit-déjeuner et déjeuner") : opt.label;
  return { categorie, libelle, quantite: opt.parJour ? Math.max(1, contexte.nuits) : 1, prixUnitaire: prix };
}

// Coche / décoche une option : la retire si elle est déjà dans la liste, sinon l'ajoute. Quand rien
// n'est encore détaillé, la ligne "séjour" (d'après le loyer connu) est créée d'abord, pour que le
// total facturé reste cohérent avec le loyer au lieu de ne contenir que l'option.
export function basculerOption(lignes: LigneFacture[], categorie: CategorieLigne, contexte: ContexteOptions): LigneFacture[] {
  if (lignes.some((l) => l.categorie === categorie)) return lignes.filter((l) => l.categorie !== categorie);
  const nouvelle = ligneParDefaut(categorie, contexte);
  if (!nouvelle) return lignes;
  const base = lignes.length > 0 ? lignes : suggererLignes({ loyerTotal: contexte.loyerTotal, fraisMenage: contexte.fraisMenage, nuits: contexte.nuits });
  // Le ménage de fin de séjour est déjà dans la suggestion quand les frais de ménage sont connus.
  if (base.some((l) => l.categorie === categorie)) return base;
  return [...base, nouvelle];
}

// Formules de la cuisinière, choisies depuis la note de la réservation : chacune a son tarif par
// jour (voir TarifsOptions), modifiable ensuite ligne par ligne.
export const FORMULES_CUISINE = ["Petit-déjeuner", "Déjeuner", "Petit-déjeuner et déjeuner"] as const;
export type FormuleCuisine = (typeof FORMULES_CUISINE)[number];

export function libelleCuisine(formule: FormuleCuisine): string {
  return `Service cuisinière : ${formule.toLowerCase()}`;
}

// Formule lue dans le libellé d'une ligne cuisine, ou null (ligne ancienne ou libellé libre).
export function formuleCuisine(libelle: string): FormuleCuisine | null {
  const l = libelle.toLowerCase();
  const petit = l.includes("petit");
  const dejeuner = /d[ée]jeuner/.test(l.replace(/petit.{0,3}d[ée]j(euner)?/, ""));
  if (petit && dejeuner) return FORMULES_CUISINE[2];
  if (petit) return FORMULES_CUISINE[0];
  if (dejeuner) return FORMULES_CUISINE[1];
  return null;
}

// Tarif par jour d'une formule pour ce logement, ou null si la cuisinière n'y est pas facturée.
export function prixFormuleCuisine(tarifs: TarifsOptions, formule: FormuleCuisine): number | null {
  if (tarifs.cuisineIncluse) return null;
  return formule === "Petit-déjeuner" ? tarifs.cuisinePetitDej : formule === "Déjeuner" ? tarifs.cuisineDejeuner : tarifs.cuisine;
}

export type ModificationLigne = { quantite?: number; prixUnitaire?: number; libelle?: string };

// Ajuste la ligne d'une catégorie (jours, prix, libellé) sans toucher aux autres ; valeurs
// invalides ignorées, quantité minimale 1.
export function modifierLigne(lignes: LigneFacture[], categorie: CategorieLigne, patch: ModificationLigne): LigneFacture[] {
  return lignes.map((l) => {
    if (l.categorie !== categorie) return l;
    const quantite = patch.quantite !== undefined && Number.isFinite(patch.quantite) ? Math.max(1, Math.round(patch.quantite)) : l.quantite;
    const prixUnitaire = patch.prixUnitaire !== undefined && Number.isFinite(patch.prixUnitaire) && patch.prixUnitaire >= 0 ? arrondir(patch.prixUnitaire) : l.prixUnitaire;
    const libelle = patch.libelle !== undefined && patch.libelle.trim() ? patch.libelle.trim().slice(0, 140) : l.libelle;
    return { ...l, quantite, prixUnitaire, libelle };
  });
}

// Options libres (catégorie "autre") écrites à la main : ex. « Transfert aéroport », « Lit bébé »,
// avec un prix et un nombre (jours ou fois). Comme pour les cases à cocher, la ligne « séjour »
// d'après le loyer connu est créée d'abord si rien n'est encore détaillé, pour que le total reste
// cohérent avec le loyer. Libellé vide ou prix négatif : refusé (null).
export function ajouterLigneLibre(
  lignes: LigneFacture[],
  saisie: { libelle: string; quantite: number; prixUnitaire: number },
  contexte: Pick<ContexteOptions, "nuits" | "fraisMenage" | "loyerTotal">
): LigneFacture[] | null {
  const libelle = saisie.libelle.trim().slice(0, 140);
  if (!libelle || !Number.isFinite(saisie.prixUnitaire) || saisie.prixUnitaire < 0) return null;
  const quantite = Number.isFinite(saisie.quantite) ? Math.max(1, Math.round(saisie.quantite)) : 1;
  const base = lignes.length > 0 ? lignes : suggererLignes({ loyerTotal: contexte.loyerTotal, fraisMenage: contexte.fraisMenage, nuits: contexte.nuits });
  return [...base, { categorie: "autre", libelle, quantite, prixUnitaire: arrondir(saisie.prixUnitaire) }];
}

export function retirerLigneIndex(lignes: LigneFacture[], index: number): LigneFacture[] {
  return lignes.filter((_, i) => i !== index);
}

// Ajuste une ligne précise (par sa position) : utile pour les options libres, qui peuvent être
// plusieurs dans la même catégorie.
export function modifierLigneIndex(lignes: LigneFacture[], index: number, patch: ModificationLigne): LigneFacture[] {
  const cible = lignes[index];
  if (!cible) return lignes;
  const [modifiee] = modifierLigne([cible], cible.categorie, patch);
  return lignes.map((l, i) => (i === index ? modifiee : l));
}

export function changerQuantite(lignes: LigneFacture[], categorie: CategorieLigne, delta: number): LigneFacture[] {
  return lignes.map((l) => (l.categorie === categorie ? { ...l, quantite: Math.max(1, Math.round(l.quantite + delta)) } : l));
}
