// Relevé mensuel d'un propriétaire — règles données par Fouad le 2026-12-28 :
// - 20 % de gestion sur le loyer seul, après commission de la plateforme (ménage, cuisine et extras
//   sont suivis à part) ;
// - un séjour compte en entier dans son mois d'arrivée ;
// - Moderna doit au propriétaire le loyer qu'elle a reçu, moins les 20 %, les dépenses à sa charge
//   et ce qui lui a déjà été versé. Un solde négatif : c'est le propriétaire qui doit à Moderna.
// Tous les montants sont en euros. Fichier sans import : testé avec node --test.

export const TAUX_GESTION = 0.2;

export type LigneLoyer = {
  reservationId: string;
  nom: string;
  canal: string;
  arrivee: string; // AAAA-MM-JJ
  depart: string;
  loyer: number; // nuitées, ménage et taxes exclus
  commission: number | null; // null : la plateforme ne l'a pas transmise
  recuModerna: number; // part du loyer net encaissée par Moderna (le reste : par le propriétaire)
  recuSaisi: boolean; // false : valeur par défaut selon le canal, à confirmer
};

export type LigneDepense = { id: string; date: string; libelle: string; montant: number };

export type Releve = {
  loyers: LigneLoyer[];
  depenses: LigneDepense[];
  totalLoyers: number; // loyer net de commission plateforme
  gestion: number;
  totalDepenses: number;
  recuModerna: number;
  dejaVerse: number;
  solde: number; // > 0 : Moderna verse au propriétaire ; < 0 : le propriétaire doit à Moderna
};

const arrondir = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function loyerNet(l: { loyer: number; commission: number | null }): number {
  return arrondir(Math.max(0, l.loyer - (l.commission ?? 0)));
}

// Airbnb et Booking versent au propriétaire ; le direct est réglé à Moderna au check-in.
export function recuModernaParDefaut(canal: string, net: number): number {
  return canal === "direct" ? net : 0;
}

export function calculerReleve(loyers: LigneLoyer[], depenses: LigneDepense[], dejaVerse: number): Releve {
  const totalLoyers = arrondir(loyers.reduce((s, l) => s + loyerNet(l), 0));
  const gestion = arrondir(totalLoyers * TAUX_GESTION);
  const totalDepenses = arrondir(depenses.reduce((s, d) => s + d.montant, 0));
  const recuModerna = arrondir(loyers.reduce((s, l) => s + l.recuModerna, 0));
  const verse = arrondir(dejaVerse);
  return {
    loyers,
    depenses,
    totalLoyers,
    gestion,
    totalDepenses,
    recuModerna,
    dejaVerse: verse,
    solde: arrondir(recuModerna - gestion - totalDepenses - verse),
  };
}
