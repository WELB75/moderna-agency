import { differenceInCalendarDays } from "date-fns";
import { estPayeParProprietaire, nbRepasCuisine, tarifMenageJournalier, TARIF_REPAS, type VillaTarifContext } from "@/lib/personnel-tarifs";
import { MARGE_PAR_JOUR, PRIX_CLIENT_PAR_REPAS, revenuClientCuisine, type RepasLigne } from "@/lib/cuisine-repas-format";

// Décompte lisible pour Mohamed (Kamel, 2026-12-19) : « qu'il voie d'un coup ce qu'il doit donner à
// la femme de ménage et à la cuisinière, et ce qu'il garde pour Moderna ». Fonction PURE (testée
// avec node --test) : à partir des affectations d'un séjour, calcule par personne ce qu'on lui
// remet, ce que le client paie pour la cuisinière et ce que Moderna garde.
//
// Règle de la cuisinière (Kamel, 2026-12-19) : chaque repas (petit-déjeuner, déjeuner OU dîner) vaut
// 100 MAD pour la cuisinière. Le client paie 100 MAD par repas plus 100 MAD par jour de service
// (1 repas = 200, 2 repas = 300) ; Moderna garde donc 100 MAD par JOUR de service, quel que soit le
// nombre de cuisinières ce jour-là. Les trois repas dans la journée (Kamel, 2026-12-20) : le client
// paie 500 MAD, la cuisinière 300, Moderna garde 200 (lib/cuisine-repas-format.ts).
export { MARGE_PAR_JOUR, PRIX_CLIENT_PAR_REPAS };

export type AffectationDecompte = {
  personnelId: string;
  nom: string;
  nbJours: number | null;
  avecDejeuner: boolean;
  // Détail repas par repas (null = ancienne règle jours x formule).
  nbRepas?: number | null;
  // Ménage pendant le séjour jour par jour : montant total détaillé (null = jours x tarif journalier).
  montantMenage?: number | null;
  faitAt: Date | null;
  payeAt: Date | null;
};

export type LigneCuisine = { jours: number; nbRepas: number; total: number; payee: boolean; parProprietaire: boolean };
export type LigneMenage = { libelle: string; total: number; fait: boolean; payee: boolean; parProprietaire: boolean };

export type PersonneDecompte = {
  personnelId: string;
  nom: string;
  cuisine: LigneCuisine[];
  menages: LigneMenage[];
  total: number; // tout ce qu'on lui doit pour ce séjour
  resteADonner: number; // total moins ce qui est déjà marqué payé
};

export type Decompte = {
  personnes: PersonneDecompte[];
  totalADonner: number;
  cuisine: { clientPaie: number; cuisiniereRecoit: number; modernaGarde: number; jours: number } | null;
};

const GROS_MENAGE = "Gros ménage avant l'arrivée";

export function calculerDecompte(e: {
  checkIn: Date;
  checkOut: Date;
  cuisine: AffectationDecompte[];
  menageSejour: AffectationDecompte[];
  menageDepart: AffectationDecompte[];
  grosMenage?: AffectationDecompte[];
  payeParProprietaireNoms: string[];
  cuisineIncluse: boolean;
  // Villa Azur : le petit-déjeuner est offert, le client ne paie que les autres repas.
  petitDejOffert?: boolean;
  villa: VillaTarifContext | null;
  // Repas détaillés du planning de cuisine : quand il y en a, le revenu client est calculé jour par jour.
  repas?: RepasLigne[];
}): Decompte {
  const nuits = Math.max(1, differenceInCalendarDays(e.checkOut, e.checkIn));
  const parPersonne = new Map<string, PersonneDecompte>();
  const personne = (a: AffectationDecompte) => {
    let p = parPersonne.get(a.personnelId);
    if (!p) {
      p = { personnelId: a.personnelId, nom: a.nom, cuisine: [], menages: [], total: 0, resteADonner: 0 };
      parPersonne.set(a.personnelId, p);
    }
    return p;
  };

  let clientPaieAncien = 0;
  let cuisiniereRecoit = 0;
  let joursAncien = 0;
  const proprietaires = new Set<string>();
  for (const a of e.cuisine) {
    const parProprietaire = estPayeParProprietaire(e.payeParProprietaireNoms, a.nom);
    if (parProprietaire) proprietaires.add(a.personnelId);
    const jours = a.nbJours ?? nuits;
    const nbRepas = nbRepasCuisine(a, nuits);
    const total = parProprietaire ? 0 : nbRepas * TARIF_REPAS;
    const notes = (e.repas ?? []).filter((l) => l.personnelId === a.personnelId).length;
    personne(a).cuisine.push({ jours, nbRepas: notes || nbRepas, total, payee: a.payeAt !== null, parProprietaire });
    // Cuisine comprise dans le loyer : le client ne paie rien en plus, Moderna supporte le coût.
    if (!e.cuisineIncluse && !parProprietaire) {
      if (!e.petitDejOffert) clientPaieAncien += jours * MARGE_PAR_JOUR + nbRepas * PRIX_CLIENT_PAR_REPAS;
      else if (a.avecDejeuner) clientPaieAncien += jours * (MARGE_PAR_JOUR + PRIX_CLIENT_PAR_REPAS);
    }
    cuisiniereRecoit += total;
    joursAncien += jours;
  }

  // Avec le détail repas par repas : revenu client jour par jour (100 + 100 par repas du jour), hors
  // repas des personnes payées directement par le propriétaire.
  const repasFacturables = (e.repas ?? []).filter((l) => !proprietaires.has(l.personnelId) && !(e.petitDejOffert && l.repas === "petit_dejeuner"));
  const detaille = (e.repas ?? []).length > 0;
  const revenu = detaille ? revenuClientCuisine(repasFacturables) : { clientPaie: clientPaieAncien, jours: joursAncien };
  const clientPaie = e.cuisineIncluse ? 0 : revenu.clientPaie;

  const tarifMenage = tarifMenageJournalier(e.villa);
  const ajouterMenage = (liste: AffectationDecompte[], base: string) => {
    for (const a of liste) {
      const parProprietaire = estPayeParProprietaire(e.payeParProprietaireNoms, a.nom);
      const jours = a.nbJours ?? 1;
      const detaille = a.montantMenage != null;
      const brut = detaille ? a.montantMenage! : jours * tarifMenage;
      const total = parProprietaire ? 0 : brut;
      const libelle = detaille && base !== GROS_MENAGE ? `${base} : ${jours} jour${jours > 1 ? "s" : ""} (détail rafraîchissement / ménage)` : jours > 1 ? `${base} (${jours} jours)` : base;
      personne(a).menages.push({ libelle, total, fait: a.faitAt !== null, payee: a.payeAt !== null, parProprietaire });
    }
  };
  ajouterMenage(e.menageSejour, "Ménage pendant le séjour");
  ajouterMenage(e.menageDepart, "Ménage de départ");
  ajouterMenage(e.grosMenage ?? [], GROS_MENAGE);

  const personnes = [...parPersonne.values()].map((p) => {
    const total = p.cuisine.reduce((t, l) => t + l.total, 0) + p.menages.reduce((t, l) => t + l.total, 0);
    const dejaPaye = p.cuisine.filter((l) => l.payee).reduce((t, l) => t + l.total, 0) + p.menages.filter((l) => l.payee).reduce((t, l) => t + l.total, 0);
    return { ...p, total, resteADonner: total - dejaPaye };
  });

  return {
    personnes,
    totalADonner: personnes.reduce((t, p) => t + p.resteADonner, 0),
    cuisine: e.cuisine.length > 0 ? { clientPaie, cuisiniereRecoit, modernaGarde: clientPaie - cuisiniereRecoit, jours: revenu.jours } : null,
  };
}
