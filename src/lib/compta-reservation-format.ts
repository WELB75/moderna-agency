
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
  // Devise propre à la ligne (EUR, MAD...). Absente = devise de la réservation : toutes les lignes
  // existantes gardent donc leur comportement d'origine (une seule devise par réservation).
  devise?: string | null;
  // Note libre sur la prestation (ex. « piscine pas encore chauffée, à encaisser plus tard »).
  note?: string | null;
  // Fichiers joints à la prestation (reçu, photo, facture) : visibles avant et après l'encaissement.
  piecesJointes?: string[];
  // Créée par une demande du voyageur (lib/extras-demandes.ts) ; faux dès que l'équipe la modifie.
  demandeAuto?: boolean;
  // Comment le client compte régler ce qui n'est pas encore payé.
  modePrevu?: "especes" | "virement" | null;
};

// Code de devise normalisé ("DH", "dhs" => "MAD").
export function codeDeviseLigne(devise: string | null | undefined): string {
  const code = (devise ?? "").trim().toUpperCase();
  if (estDirham(code)) return "MAD";
  return code || "EUR";
}

export function deviseDeLigne(l: Pick<LigneFacture, "devise">, deviseReservation: string): string {
  return codeDeviseLigne(l.devise || deviseReservation);
}

// Kamel, 2026-12-04 : « ici c'est du Airbnb, donc au final on doit juste encaisser les extras, car
// sur Airbnb et Booking c'est déjà encaissé automatiquement ». Sur une réservation de plateforme,
// le séjour et les frais de ménage de fin de séjour sont facturés et encaissés par la plateforme ;
// ce que l'équipe encaisse sur place, ce sont les extras (cuisinière, piscine, ménage pendant le
// séjour, options libres). En direct, tout est à encaisser par l'agence.
export function estExtra(l: Pick<LigneFacture, "categorie">, plateforme: boolean): boolean {
  if (l.categorie === "sejour") return false;
  if (plateforme && l.categorie === "menage") return false;
  return true;
}

// Devise dans laquelle les extras sont facturés : celle des lignes d'extras déjà saisies (la plus
// fréquente), sinon le dirham — les extras se règlent sur place (même règle que le détail financier
// de la fiche, deviseParDefaut dans compta-reservation-card.tsx). Le loyer, lui, garde toujours la
// devise de la réservation : on ne convertit plus jamais un loyer depuis la carte (c'est ce qui
// avait transformé un séjour de 1 537 € en 153 700 MAD après deux changements de devise).
export function deviseDesExtras(lignes: LigneFacture[], deviseReservation: string, plateforme: boolean): string {
  const compte = new Map<string, number>();
  for (const l of lignes) {
    if (!estExtra(l, plateforme)) continue;
    const d = deviseDeLigne(l, deviseReservation);
    compte.set(d, (compte.get(d) ?? 0) + 1);
  }
  let meilleure: string | null = null;
  for (const [d, n] of compte) if (meilleure === null || n > (compte.get(meilleure) ?? 0)) meilleure = d;
  return meilleure ?? "MAD";
}

export type TotalDevise = { devise: string; montant: number };

// Totaux des lignes PAR DEVISE, jamais additionnés entre devises différentes. La devise de la
// réservation passe en premier, même sans ligne (pour que « 0 € » ne disparaisse pas par surprise
// seulement quand il n'y a aucune ligne du tout : sans ligne, la liste est vide).
export function totauxParDevise(lignes: LigneFacture[], deviseReservation: string): TotalDevise[] {
  const par = new Map<string, number>();
  for (const l of lignes) {
    const d = deviseDeLigne(l, deviseReservation);
    par.set(d, (par.get(d) ?? 0) + montantLigne(l));
  }
  const principale = codeDeviseLigne(deviseReservation);
  return [...par.entries()]
    .map(([devise, montant]) => ({ devise, montant: arrondir(montant) }))
    .sort((a, b) => (a.devise === principale ? -1 : b.devise === principale ? 1 : a.devise.localeCompare(b.devise)));
}

// « 2 495 € + 2 500 MAD » ; « 0 € » si la liste est vide.
export function formaterTotaux(totaux: TotalDevise[], deviseParDefaut: string): string {
  if (totaux.length === 0) return formaterMontant(0, deviseParDefaut);
  return totaux.map((t) => formaterMontant(t.montant, t.devise)).join(" + ");
}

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
  // Intervention qui ne coûte rien à l'agence : la ligne reste visible pour garder la trace, mais
  // son montant est 0. "proprietaire" = personne payée directement par le propriétaire du logement
  // (voir estPayeParProprietaire) ; "offre" = prestation comprise dans l'offre du logement
  // (ménage pendant le séjour à la Villa Sofya, voir menageInclusDansOffre).
  sansCoutAgence?: "proprietaire" | "offre";
};

export function convertir(montant: number, de: string, vers: string, madParEur: number): number {
  const deMad = estDirham(de);
  const versMad = estDirham(vers);
  if (deMad === versMad) return montant;
  return deMad ? montant / madParEur : montant * madParEur;
}

export type VentilationDevise = { devise: string; facture: number; encaisse: number; reste: number };

export type Ventilation = {
  devise: string;
  facture: number; // total ramené dans la devise de la réservation (rapports) ; l'écran affiche parDevise
  encaisse: number;
  reste: number;
  ecartFacture: number; // facturé − loyer enregistré (0 = les lignes expliquent exactement le loyer)
  couts: CoutSejour[];
  totalCouts: number;
  solde: number; // encaissé − coûts du séjour (avant commission de la plateforme)
  // Facturé / encaissé / reste calculés devise par devise (une ligne par devise utilisée).
  parDevise: VentilationDevise[];
  // Marquée soldée à la main (virement reçu ou envoyé au propriétaire) : plus rien à encaisser.
  soldeManuel: boolean;
  // Réservation Airbnb / Booking.com : le loyer est encaissé par la plateforme, seuls les extras
  // restent à encaisser sur place (voir estExtra).
  plateforme: boolean;
  // Total des extras par devise (vide hors plateforme ou sans extra).
  extras: TotalDevise[];
};

export function ventiler(entree: {
  devise: string;
  loyerTotal: number | null;
  montantPaye: number | null;
  lignes: LigneFacture[];
  couts: CoutSejour[];
  // Taux du dirham : requis pour ramener des lignes de devises différentes à la devise de la
  // réservation dans les totaux uniques (rapports). Sans lui, les devises ne sont jamais mélangées.
  madParEur?: number;
  soldeManuel?: boolean;
  // Airbnb / Booking.com : loyer (séjour + ménage de fin de séjour) encaissé par la plateforme ;
  // « reste à encaisser » = les extras seulement, « soldé » = extras encaissés sur place.
  plateforme?: boolean;
  // Extras déjà encaissés un par un, par devise (lib/encaissements.ts, extrasRecusParDevise) :
  // retirés du reste à encaisser et comptés dans l'encaissé.
  extrasRecus?: TotalDevise[];
}): Ventilation {
  const principale = codeDeviseLigne(entree.devise);
  const soldeManuel = Boolean(entree.soldeManuel);
  const plateforme = Boolean(entree.plateforme);
  const totaux = totauxParDevise(entree.lignes, entree.devise);
  const extras = plateforme ? totauxParDevise(entree.lignes.filter((l) => estExtra(l, true)), entree.devise) : [];
  const mixte = totaux.some((t) => t.devise !== principale);
  // Total unique dans la devise de la réservation : les lignes d'une autre devise sont converties.
  const facture = mixte && entree.madParEur
    ? arrondir(entree.lignes.reduce((s, l) => s + convertir(montantLigne(l), deviseDeLigne(l, entree.devise), principale, entree.madParEur!), 0))
    : totalFacture(entree.lignes.filter((l) => deviseDeLigne(l, entree.devise) === principale));
  const encaisse = arrondir(entree.montantPaye ?? 0);
  const total = entree.lignes.length > 0 ? facture : arrondir(entree.loyerTotal ?? 0);
  const totalCouts = arrondir(entree.couts.reduce((s, c) => s + c.montant, 0));

  const recuExtras = (d: string) => entree.extrasRecus?.find((e) => codeDeviseLigne(e.devise) === d)?.montant ?? 0;
  // Extras reçus ramenés à la devise de la réservation (0 pour une autre devise sans taux connu).
  const recuExtrasPrincipale = arrondir(
    (entree.extrasRecus ?? []).reduce((s, e) => s + (codeDeviseLigne(e.devise) === principale ? e.montant : entree.madParEur ? convertir(e.montant, e.devise, principale, entree.madParEur) : 0), 0)
  );
  // Par devise : l'encaissé enregistré (montantPaye) est dans la devise de la réservation ; les
  // autres devises n'ont pas d'encaissement saisi, leur reste est donc leur facturé, sauf solde manuel.
  const parDevise: VentilationDevise[] = (entree.lignes.length > 0 ? totaux : [{ devise: principale, montant: total }]).map((t) => {
    if (plateforme) {
      // Tout ce qui n'est pas un extra est encaissé par la plateforme, quoi que dise montantPaye
      // (le virement Airbnb arrive après le séjour, ça ne change rien à ce que l'équipe doit encaisser).
      const extra = extras.find((e) => e.devise === t.devise)?.montant ?? 0;
      const parPlateforme = arrondir(t.montant - extra);
      const recuExtra = Math.min(recuExtras(t.devise), extra);
      const reste = soldeManuel ? 0 : arrondir(extra - recuExtra);
      return { devise: t.devise, facture: t.montant, encaisse: arrondir(parPlateforme + (soldeManuel ? extra : recuExtra)), reste };
    }
    const enc = arrondir((t.devise === principale ? encaisse : 0) + recuExtras(t.devise));
    const reste = soldeManuel ? 0 : arrondir(Math.max(0, t.montant - enc));
    return { devise: t.devise, facture: t.montant, encaisse: soldeManuel ? Math.max(enc, t.montant) : enc, reste };
  });
  if (parDevise.length === 0) parDevise.push({ devise: principale, facture: 0, encaisse, reste: 0 });

  const versPrincipale = (p: VentilationDevise, champ: "reste" | "encaisse") =>
    p.devise === principale ? p[champ] : entree.madParEur ? convertir(p[champ], p.devise, principale, entree.madParEur) : 0;
  const resteTotal = soldeManuel
    ? 0
    : plateforme || (mixte && entree.madParEur)
      ? arrondir(parDevise.reduce((s, p) => s + versPrincipale(p, "reste"), 0))
      : arrondir(Math.max(0, total - encaisse - recuExtrasPrincipale));
  // Plateforme : l'encaissé est ce que la plateforme a facturé (+ les extras une fois soldés), pas
  // le montantPaye saisi à la main.
  const encaisseTotal = plateforme ? arrondir(parDevise.reduce((s, p) => s + versPrincipale(p, "encaisse"), 0)) : soldeManuel ? encaisse : arrondir(encaisse + recuExtrasPrincipale);
  return {
    devise: entree.devise,
    facture,
    encaisse: encaisseTotal,
    reste: resteTotal,
    ecartFacture: entree.lignes.length > 0 && entree.loyerTotal != null && !mixte ? arrondir(facture - entree.loyerTotal) : 0,
    couts: entree.couts,
    totalCouts,
    solde: arrondir(encaisseTotal - totalCouts),
    parDevise,
    soldeManuel,
    plateforme,
    extras,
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
// Prix fixes en dirhams de chaque tarif défini en euros (Kamel, 2026-12-15 : « retire de partout tout
// type de conversion ») : saisis ici un par un, jamais calculés au taux du jour. Valeurs reprises de
// ce que l'app facturait jusque-là (annonce à 10 MAD pour 1 €) : 20 € = 200 MAD (ménage appartement
// et femme de ménage), 30 € = 300 MAD (cuisinière, piscine chauffée), 60 € = 600 MAD et 80 € = 800 MAD
// (ménage de fin de séjour des villas). Un nouveau tarif en euros s'ajoute ici avec son prix en MAD.
// 2026-12-31 (Kamel) : cuisinière et piscine passent à 30 € = 330 MAD, le prix que le voyageur voit
// et paie dans son espace. Les ménages (20, 60, 80 €) sont inchangés.
export const PRIX_MAD: Record<number, number> = { 20: 200, 30: 330, 60: 600, 80: 800 };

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
  // Prolongation d'un séjour : le ménage de fin de séjour a déjà été payé au premier séjour, il n'est
  // pas refacturé (Fouad, 2026-12-21 : « ça a déjà été payé, à la base […] on va pas le refacturer »).
  menageFinDejaPaye?: boolean;
};

// Tarifs en euros ; chaque tarif a aussi son prix fixe en dirhams (compta-reservation.ts, PRIX_MAD),
// sans aucune conversion à l'exécution (Kamel, 2026-12-15). Cuisinière : 30 € par jour, un seul repas
// ou les deux (Kamel, 2026-12-08).
export const TARIFS_PAR_DEFAUT: TarifsOptions = { menage: 60, cuisine: 30, cuisinePetitDej: 30, cuisineDejeuner: 30, cuisineIncluse: false, piscine: 30, menageJournalier: 20, menageJournalierIncluse: false };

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
      if (tarifs.menageFinIncluse || tarifs.menageFinDejaPaye) return null;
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

// `devise` : devise des extras (les tarifs du contexte doivent déjà être dans cette devise) ; elle est
// écrite sur la ligne, pour que la ligne garde son prix si la devise de la réservation change un jour.
export function ligneParDefaut(categorie: CategorieLigne, contexte: ContexteOptions, devise?: string | null): LigneFacture | null {
  const opt = OPTIONS_RAPIDES.find((o) => o.categorie === categorie);
  const prix = prixOption(categorie, contexte.tarifs, contexte.fraisMenage);
  if (!opt || prix === null) return null;
  const libelle = categorie === "cuisine" ? libelleCuisine("Petit-déjeuner et déjeuner") : opt.label;
  const ligne: LigneFacture = { categorie, libelle, quantite: opt.parJour ? Math.max(1, contexte.nuits) : 1, prixUnitaire: prix };
  if (devise) ligne.devise = codeDeviseLigne(devise);
  return ligne;
}

// Coche / décoche une option : la retire si elle est déjà dans la liste, sinon l'ajoute. Quand rien
// n'est encore détaillé, la ligne "séjour" (d'après le loyer connu) est créée d'abord, pour que le
// total facturé reste cohérent avec le loyer au lieu de ne contenir que l'option.
export function basculerOption(lignes: LigneFacture[], categorie: CategorieLigne, contexte: ContexteOptions, devise?: string | null): LigneFacture[] {
  if (lignes.some((l) => l.categorie === categorie)) return lignes.filter((l) => l.categorie !== categorie);
  const nouvelle = ligneParDefaut(categorie, contexte, devise);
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

export type ModificationLigne = { quantite?: number; prixUnitaire?: number; libelle?: string; devise?: string };

// Ajuste la ligne d'une catégorie (jours, prix, libellé) sans toucher aux autres ; valeurs
// invalides ignorées, quantité minimale 1.
export function modifierLigne(lignes: LigneFacture[], categorie: CategorieLigne, patch: ModificationLigne): LigneFacture[] {
  return lignes.map((l) => {
    if (l.categorie !== categorie) return l;
    const quantite = patch.quantite !== undefined && Number.isFinite(patch.quantite) ? Math.max(1, Math.round(patch.quantite)) : l.quantite;
    const prixUnitaire = patch.prixUnitaire !== undefined && Number.isFinite(patch.prixUnitaire) && patch.prixUnitaire >= 0 ? arrondir(patch.prixUnitaire) : l.prixUnitaire;
    const libelle = patch.libelle !== undefined && patch.libelle.trim() ? patch.libelle.trim().slice(0, 140) : l.libelle;
    // Devise de la ligne changée à la main : le prix reste tel quel, jamais converti.
    const devise = patch.devise !== undefined && ["EUR", "MAD"].includes(codeDeviseLigne(patch.devise)) ? codeDeviseLigne(patch.devise) : l.devise;
    return { ...l, quantite, prixUnitaire, libelle, ...(devise ? { devise } : {}) };
  });
}

// Options libres (catégorie "autre") écrites à la main : ex. « Transfert aéroport », « Lit bébé »,
// avec un prix et un nombre (jours ou fois). Comme pour les cases à cocher, la ligne « séjour »
// d'après le loyer connu est créée d'abord si rien n'est encore détaillé, pour que le total reste
// cohérent avec le loyer. Libellé vide ou prix négatif : refusé (null).
export function ajouterLigneLibre(
  lignes: LigneFacture[],
  saisie: { libelle: string; quantite: number; prixUnitaire: number },
  contexte: Pick<ContexteOptions, "nuits" | "fraisMenage" | "loyerTotal">,
  devise?: string | null
): LigneFacture[] | null {
  const libelle = saisie.libelle.trim().slice(0, 140);
  if (!libelle || !Number.isFinite(saisie.prixUnitaire) || saisie.prixUnitaire < 0) return null;
  const quantite = Number.isFinite(saisie.quantite) ? Math.max(1, Math.round(saisie.quantite)) : 1;
  const base = lignes.length > 0 ? lignes : suggererLignes({ loyerTotal: contexte.loyerTotal, fraisMenage: contexte.fraisMenage, nuits: contexte.nuits });
  const nouvelle: LigneFacture = { categorie: "autre", libelle, quantite, prixUnitaire: arrondir(saisie.prixUnitaire) };
  if (devise) nouvelle.devise = codeDeviseLigne(devise);
  return [...base, nouvelle];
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

// « 7 950 MAD », « 300 € + 1 200 MAD », ou null s'il ne reste rien à encaisser. Pour le résumé des
// cartes de l'accueil (Kamel, 2026-12-04 : « voir au premier coup d'œil ce qu'on doit récupérer
// comme argent avant que le client parte »).
export function resteAEncaisserTexte(v: Pick<Ventilation, "parDevise" | "devise">): string | null {
  const restes = v.parDevise.filter((p) => p.reste > 0.009);
  return restes.length > 0 ? formaterTotaux(restes.map((p) => ({ devise: p.devise, montant: p.reste })), v.devise) : null;
}

// ---------------------------------------------------------------------------------------------
// Extras encaissés un par un (Kamel, 2026-12-05 : « pour les extras c'est pareil : l'un reçu en
// dirhams, l'autre en euros, par virement… en solder un et l'autre plus tard »).
// Un paiement est rattaché à UNE ligne d'extra. Les lignes sont réécrites à chaque modification
// (leur identifiant change) : le rattachement se fait donc par une clé stable — la catégorie pour
// les options à cocher (une seule ligne chacune), catégorie + intitulé pour les options libres.

export type PaiementExtra = {
  id: string;
  cle: string;
  montant: number; // tel que reçu
  devise: string; // devise reçue
  moyen: string; // code de MOYENS_ENCAISSEMENT (lib/encaissements.ts)
  compte: number; // le même montant dans la devise qu'avait la ligne au moment du paiement
  deviseCompte: string;
  par: string | null;
  le: string;
  // Reversement au propriétaire (double traçabilité, Kamel 2026-12-10) : null tant que rien n'est reversé.
  reverseMode?: "virement" | "especes" | null;
  reverseLe?: string | null;
  reversePar?: string | null;
  // Reçus, photos, preuves de virement joints au paiement.
  piecesJointes?: string[];
};

export function cleLigneExtra(l: Pick<LigneFacture, "categorie" | "libelle">): string {
  return l.categorie === "autre" ? `autre|${l.libelle.trim().toLowerCase()}` : l.categorie;
}

// Ce qui a été reçu pour cette ligne, dans SA devise, sans aucune conversion (Kamel, 2026-12-15) :
// seuls comptent les paiements faits dans la devise de la ligne. Un paiement dans une autre devise
// (ancien paiement, ou devise de la ligne changée depuis) reste affiché dans sa propre devise mais ne
// solde pas la ligne : il faut alors corriger la devise de la ligne à la main.
export function recuSurLigne(l: LigneFacture, paiements: PaiementExtra[], deviseReservation: string): number {
  const d = deviseDeLigne(l, deviseReservation);
  const cle = cleLigneExtra(l);
  return arrondir(paiements.filter((p) => p.cle === cle && codeDeviseLigne(p.devise) === d).reduce((s, p) => s + p.montant, 0));
}

// Paiements de la ligne faits dans une autre devise que la sienne (non comptés, voir recuSurLigne).
export function paiementsHorsDevise(l: LigneFacture, paiements: PaiementExtra[], deviseReservation: string): PaiementExtra[] {
  const d = deviseDeLigne(l, deviseReservation);
  return paiementsDeLaLigne(l, paiements).filter((p) => codeDeviseLigne(p.devise) !== d);
}

export function paiementsDeLaLigne(l: Pick<LigneFacture, "categorie" | "libelle">, paiements: PaiementExtra[]): PaiementExtra[] {
  const cle = cleLigneExtra(l);
  return paiements.filter((p) => p.cle === cle);
}

// Total reçu sur les extras, par devise, plafonné au montant de chaque ligne (un trop-perçu sur
// une ligne ne solde pas la voisine). C'est l'entrée « extrasRecus » de ventiler().
export function extrasRecusParDevise(lignes: LigneFacture[], paiements: PaiementExtra[], deviseReservation: string, plateforme: boolean): TotalDevise[] {
  if (paiements.length === 0) return [];
  const par = new Map<string, number>();
  for (const l of lignes) {
    if (!estExtra(l, plateforme)) continue;
    const recu = Math.min(recuSurLigne(l, paiements, deviseReservation), montantLigne(l));
    if (recu <= 0) continue;
    const d = deviseDeLigne(l, deviseReservation);
    par.set(d, arrondir((par.get(d) ?? 0) + recu));
  }
  return [...par.entries()].map(([devise, montant]) => ({ devise, montant }));
}

// Séjour multiplié par 10 ou 100 (Kamel, 2026-12-04 : « 348 988 € de location en un mois ? »).
// L'ancien bouton de devise (retiré le 4 décembre) convertissait TOUTES les lignes en dirhams,
// loyer compris ; la synchro Beds24 remettait ensuite la réservation en euros, et un second clic
// reconvertissait. Résultat sur deux séjours Airbnb de Villa Sofya : « 4 × 38 425 € » pour un loyer
// de 1 537 €, et 332 700 € de location fantôme dans la comptabilité.
// Réparation à la lecture : si les lignes « séjour » valent exactement 10 ou 100 fois le loyer
// enregistré (avec ou sans le ménage de départ), on les ramène au loyer. Un écart quelconque
// (remise, nuit ajoutée) n'est jamais touché : seul ce rapport exact signe la double conversion.
export function reparerSejourConverti(lignes: LigneFacture[], loyerTotal: number | null, deviseReservation: string): LigneFacture[] {
  if (loyerTotal == null || !(loyerTotal > 0)) return lignes;
  const principale = codeDeviseLigne(deviseReservation);
  const dansDevise = (l: LigneFacture) => deviseDeLigne(l, deviseReservation) === principale;
  const sejours = lignes.filter((l) => l.categorie === "sejour" && dansDevise(l));
  if (sejours.length === 0) return lignes;
  const totalSejour = sejours.reduce((s, l) => s + montantLigne(l), 0);
  const menage = lignes.filter((l) => l.categorie === "menage" && dansDevise(l)).reduce((s, l) => s + montantLigne(l), 0);
  const cibles = [loyerTotal, loyerTotal - menage].filter((c) => c > 0);
  for (const facteur of [100, 10]) {
    for (const cible of cibles) {
      if (Math.abs(totalSejour / facteur - cible) <= Math.max(0.05, cible * 0.001)) {
        return lignes.map((l) => (l.categorie === "sejour" && dansDevise(l) ? { ...l, prixUnitaire: arrondir(l.prixUnitaire / facteur) } : l));
      }
    }
  }
  return lignes;
}
