import { differenceInCalendarDays } from "date-fns";
import { estPayeParProprietaire, tarifMenageJournalier, TARIF_CUISINE_PETIT_DEJEUNER, TARIF_CUISINE_PETIT_DEJEUNER_DEJEUNER, type VillaTarifContext } from "@/lib/personnel-tarifs";

// Décompte lisible pour Mohamed (Kamel, 2026-12-19) : « qu'il voie d'un coup ce qu'il doit donner à
// la femme de ménage et à la cuisinière, et ce qu'il garde pour Moderna ». Fonction PURE (testée
// avec node --test) : à partir des affectations d'un séjour, calcule par personne ce qu'on lui
// remet, ce que le client paie pour la cuisinière et ce que Moderna garde.
//
// Règle de la cuisinière (Kamel, 2026-12-19), par jour : petit-déjeuner seul = le client paie 200 MAD,
// la cuisinière reçoit 100, Moderna garde 100 ; petit-déjeuner + déjeuner = le client paie 300 MAD,
// la cuisinière reçoit 200, Moderna garde 100. La marge est donc toujours de 100 MAD par jour.
export const PRIX_CLIENT_CUISINE_PETIT_DEJEUNER = 200;
export const PRIX_CLIENT_CUISINE_PETIT_DEJEUNER_DEJEUNER = 300;

export type AffectationDecompte = {
  personnelId: string;
  nom: string;
  nbJours: number | null;
  avecDejeuner: boolean;
  faitAt: Date | null;
  payeAt: Date | null;
};

export type LigneCuisine = { jours: number; avecDejeuner: boolean; formule: string; parJour: number; total: number; payee: boolean; parProprietaire: boolean };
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

export function calculerDecompte(e: {
  checkIn: Date;
  checkOut: Date;
  cuisine: AffectationDecompte[];
  menageSejour: AffectationDecompte[];
  menageDepart: AffectationDecompte[];
  payeParProprietaireNoms: string[];
  cuisineIncluse: boolean;
  villa: VillaTarifContext | null;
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

  let clientPaie = 0;
  let cuisiniereRecoit = 0;
  let joursCuisine = 0;
  for (const a of e.cuisine) {
    const jours = a.nbJours ?? nuits;
    const parProprietaire = estPayeParProprietaire(e.payeParProprietaireNoms, a.nom);
    const parJour = a.avecDejeuner ? TARIF_CUISINE_PETIT_DEJEUNER_DEJEUNER : TARIF_CUISINE_PETIT_DEJEUNER;
    const total = parProprietaire ? 0 : jours * parJour;
    personne(a).cuisine.push({ jours, avecDejeuner: a.avecDejeuner, formule: a.avecDejeuner ? "petit-déjeuner + déjeuner" : "petit-déjeuner seul", parJour, total, payee: a.payeAt !== null, parProprietaire });
    // Cuisine comprise dans le loyer : le client ne paie rien en plus, Moderna supporte le coût.
    if (!e.cuisineIncluse && !parProprietaire) clientPaie += jours * (a.avecDejeuner ? PRIX_CLIENT_CUISINE_PETIT_DEJEUNER_DEJEUNER : PRIX_CLIENT_CUISINE_PETIT_DEJEUNER);
    cuisiniereRecoit += total;
    joursCuisine += jours;
  }

  const tarifMenage = tarifMenageJournalier(e.villa);
  const ajouterMenage = (liste: AffectationDecompte[], base: string, defautJours: number | null) => {
    for (const a of liste) {
      const parProprietaire = estPayeParProprietaire(e.payeParProprietaireNoms, a.nom);
      const jours = a.nbJours ?? defautJours ?? 1;
      const total = parProprietaire ? 0 : jours * tarifMenage;
      personne(a).menages.push({ libelle: jours > 1 ? `${base} (${jours} jours)` : base, total, fait: a.faitAt !== null, payee: a.payeAt !== null, parProprietaire });
    }
  };
  ajouterMenage(e.menageSejour, "Ménage pendant le séjour", null);
  ajouterMenage(e.menageDepart, "Ménage de départ", null);

  const personnes = [...parPersonne.values()].map((p) => {
    const total = p.cuisine.reduce((t, l) => t + l.total, 0) + p.menages.reduce((t, l) => t + l.total, 0);
    const dejaPaye = p.cuisine.filter((l) => l.payee).reduce((t, l) => t + l.total, 0) + p.menages.filter((l) => l.payee).reduce((t, l) => t + l.total, 0);
    return { ...p, total, resteADonner: total - dejaPaye };
  });

  return {
    personnes,
    totalADonner: personnes.reduce((t, p) => t + p.resteADonner, 0),
    cuisine: e.cuisine.length > 0 ? { clientPaie, cuisiniereRecoit, modernaGarde: clientPaie - cuisiniereRecoit, jours: joursCuisine } : null,
  };
}
