// Relevé mensuel d'un propriétaire — règles de Fouad (2026-12-28), présentation refaite en dirhams
// d'après son cahier des charges du 2026-12-30 (Recettes, Dépenses, Balance) :
// - 20 % de gestion sur les recettes hors ménage (loyers après commission de la plateforme) ;
// - un séjour compte en entier dans son mois d'arrivée ;
// - recette = montant exact versé, en général loyer + ménage après commission (Fouad, 2026-12-31) ;
// - pour chaque séjour, la comptabilité saisit ce qui a été reçu, par qui, dans quelle devise et comment :
//   ce montant réel remplace alors le montant attendu ;
// - le ménage revient à Moderna : s'il est compris dans le versement (à vérifier séjour par séjour),
//   il est ajouté aux dépenses, quel que soit celui qui a reçu l'argent ;
// - balance = recettes − gestion − dépenses − recettes encaissées par le propriétaire (− déjà versé).
//   Positive : Moderna verse au propriétaire. Négative : le propriétaire doit à Moderna.
// Fichier sans import : testé avec node --test.

export const TAUX_GESTION = 0.2;
// À augmenter quand une règle change le résultat : les relevés validés avant sont alors signalés.
export const REGLES = 2;

export type Encaisseur = "moderna" | "proprietaire";
export type Paiement = {
  par: Encaisseur;
  montant: number;
  devise: string; // MAD, EUR ou USD (la devise de la réservation tant que rien n'est validé)
  moyen: "virement" | "especes";
  mad: number; // converti au moment de la validation, puis figé
};

export type LigneRecette = {
  reservationId: string;
  nom: string;
  plateforme: string; // « Airbnb », « Booking », « Direct », sinon le nom donné par la plateforme
  arrivee: string; // AAAA-MM-JJ
  depart: string;
  devise: string; // devise de facturation
  loyer: number; // nuitées seules, dans la devise de facturation
  commission: number | null; // null : la plateforme ne l'a pas transmise
  net: number; // loyer après commission, dans la devise de facturation
  netMad: number; // le même en dirhams
  attendu?: number; // versement attendu, ménage compris, dans la devise de facturation (absent avant REGLES 2)
  attenduMad?: number;
  paiements: Paiement[]; // validés, ou proposés par défaut
  recu?: boolean; // la comptabilité a saisi les montants reçus : ils font la recette
  menage?: number; // ménage du séjour, dans la devise de facturation
  menageConfirme?: boolean; // écrit par la plateforme ou saisi sur la réservation, pas seulement repris de la fiche
  menageInclus?: boolean; // compris dans le versement, donc ajouté aux dépenses
  aVerifier?: boolean; // saisi hors ménage avant le 2026-12-31 : ménage rajouté, somme exacte à contrôler
  valideLe: string | null;
  validePar: string | null;
};

export type LigneDepense = {
  id: string;
  date: string; // date de la dépense, AAAA-MM-JJ
  libelle: string;
  categorie: string;
  caisse: string | null; // null : ajoutée sur le relevé par la comptabilité, hors caisse
  par?: string | null; // qui l'a ajoutée
  menageDe?: string; // réservation dont c'est le ménage, ajouté automatiquement
  photos: string[];
  mad: number;
};

export type Releve = {
  version: 2; // les relevés validés avant le 2026-12-30 (en euros) n'ont pas ce champ
  regles?: number; // REGLES au moment du calcul : un relevé validé avant garde l'ancien résultat
  recettes: LigneRecette[];
  depenses: LigneDepense[];
  totalRecettes: number;
  recuModerna: number;
  recuProprietaire: number;
  gestion: number;
  totalDepenses: number;
  dejaVerse: number;
  balance: number;
  gain: number; // ce que le mois rapporte au propriétaire
};

// Relevé validé avant le passage en dirhams : gardé et affiché tel quel, en euros.
export type ReleveEuros = {
  version?: undefined;
  loyers: { reservationId: string; nom: string; arrivee: string; depart: string; loyer: number; commission: number | null }[];
  depenses: { id: string; date: string; libelle: string; montant: number }[];
  totalLoyers: number;
  gestion: number;
  totalDepenses: number;
  recuModerna: number;
  dejaVerse: number;
  solde: number;
};

export const arrondir = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function loyerNet(l: { loyer: number; commission: number | null }): number {
  return arrondir(Math.max(0, l.loyer - (l.commission ?? 0)));
}

// Airbnb et Booking versent au propriétaire ; le direct est réglé à Moderna au check-in.
export function encaisseurParDefaut(canal: string): Encaisseur {
  return canal === "direct" ? "moderna" : "proprietaire";
}

export function totalRecu(paiements: Paiement[], par?: Encaisseur): number {
  return arrondir(paiements.filter((p) => !par || p.par === par).reduce((s, p) => s + p.mad, 0));
}

// Loyer net impossible à calculer (commission non transmise, loyer absent) : le montant reçu fait foi.
export function netInconnu(r: { commission: number | null; loyer: number }): boolean {
  return r.commission === null || r.loyer <= 0;
}

export function recetteMad(r: LigneRecette): number {
  return r.recu || netInconnu(r) ? totalRecu(r.paiements) : (r.attenduMad ?? r.netMad);
}

// Montant affiché sur la ligne : celui reçu, dans sa devise s'il n'y en a qu'une, sinon en dirhams.
export function recetteAffichee(r: LigneRecette): { montant: number; devise: string } {
  if (!r.recu) return { montant: r.attendu ?? r.net, devise: r.devise };
  const devises = new Set(r.paiements.map((p) => p.devise));
  return devises.size === 1 ? { montant: arrondir(r.paiements.reduce((s, p) => s + p.montant, 0)), devise: [...devises][0] } : { montant: totalRecu(r.paiements), devise: "MAD" };
}

export function calculerReleve(recettes: LigneRecette[], depenses: LigneDepense[], dejaVerse: number): Releve {
  const paiements = recettes.flatMap((r) => r.paiements);
  const recuModerna = totalRecu(paiements, "moderna");
  const recuProprietaire = totalRecu(paiements, "proprietaire");
  const totalRecettes = arrondir(recettes.reduce((s, r) => s + recetteMad(r), 0));
  const menages = arrondir(depenses.reduce((s, d) => s + (d.menageDe ? d.mad : 0), 0));
  const gestion = arrondir((totalRecettes - menages) * TAUX_GESTION);
  const totalDepenses = arrondir(depenses.reduce((s, d) => s + d.mad, 0));
  const verse = arrondir(dejaVerse);
  const gain = arrondir(totalRecettes - gestion - totalDepenses);
  return {
    version: 2,
    regles: REGLES,
    recettes,
    depenses,
    totalRecettes,
    recuModerna,
    recuProprietaire,
    gestion,
    totalDepenses,
    dejaVerse: verse,
    balance: arrondir(gain - recuProprietaire - verse),
    gain,
  };
}

// Dépenses facturées au propriétaire sans rien cocher (cahier des charges du 2026-12-30) : jardinier,
// pisciniste, maintenance, consommables, achats pour le logement, ménage de fin de travaux ou de
// rafraîchissement. Le ménage des séjours, la cuisine, les courses et le bureau n'y sont pas ; la
// comptabilité peut corriger ligne par ligne. Même règle pour tous les mois de relevé, passés compris
// (Fouad, 2026-12-30) : le premier est octobre 2026.
const CATEGORIES_FACTUREES = ["hebergement", "jardinier", "autre"];
const MENAGE_FACTURE_DEPUIS = "2026-10-01";
const MENAGE_FACTURE = /travaux|chantier|rafra[iî]ch/i;

export function factureeParDefaut(d: { categorie: string | null; description: string | null; jour: string }): boolean {
  if (CATEGORIES_FACTUREES.includes(d.categorie ?? "")) return true;
  return d.categorie === "femmes_menage" && d.jour >= MENAGE_FACTURE_DEPUIS && MENAGE_FACTURE.test(d.description ?? "");
}

// Dépenses ajoutées à la main sur le relevé, sans passer par une caisse (Fouad, 2026-12-30).
export const TYPES_DEPENSE_AJOUTEE = ["Pisciniste", "Jardinier", "Maintenance", "Consommables", "Ménage de fin de travaux", "Ménage de rafraîchissement", "Achat pour l'hébergement", "Autre"];

export type SaisiePaiement = { par: Encaisseur; montant: number; devise: string; moyen: "virement" | "especes" };
export const DEVISES_RELEVE = ["MAD", "EUR", "USD", "GBP"];

// Contrôle de ce que la comptabilité envoie ; renvoie un message clair, jamais une exception.
export function lirePaiements(brut: unknown): { paiements: SaisiePaiement[] } | { erreur: string } {
  if (!Array.isArray(brut) || brut.length === 0 || brut.length > 10) return { erreur: "Indique au moins un paiement." };
  const paiements: SaisiePaiement[] = [];
  for (const p of brut as Record<string, unknown>[]) {
    const montant = lireMontant(p?.montant);
    if (montant === null) return { erreur: "Indique le montant de chaque paiement." };
    if (p.par !== "moderna" && p.par !== "proprietaire") return { erreur: "Choisis qui a reçu le loyer." };
    if (p.moyen !== "virement" && p.moyen !== "especes") return { erreur: "Choisis virement ou espèces." };
    if (!DEVISES_RELEVE.includes(String(p.devise))) return { erreur: "Devise inconnue." };
    paiements.push({ par: p.par, montant, devise: String(p.devise), moyen: p.moyen });
  }
  return { paiements };
}

// « 1 250,50 » → 1250.5 ; vide, négatif ou illisible → null.
export function lireMontant(brut: unknown): number | null {
  const texte = String(brut ?? "").replace(/\s/g, "").replace(",", ".");
  if (!texte) return null;
  const n = Number(texte);
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? arrondir(n) : null;
}

// Dirhams pour 1 € ou 1 $, quatre décimales ; hors de 5 à 20, c'est une faute de frappe ou un taux inversé.
export function lireTaux(brut: unknown): number | null {
  const n = Number(String(brut ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 5 && n <= 20 ? Math.round(n * 10000) / 10000 : null;
}
