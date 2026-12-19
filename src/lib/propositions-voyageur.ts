// Propositions faites au voyageur dans son espace, avec sa réponse tracée (proposé, accepté,
// refusé) : l'équipe sait ce qui a été montré et ce que le client en a fait (Kamel, 2026-12-17).
// « Accepté » ouvre l'onglet Extras sur le bon service ; « Non merci » est gardé et réversible.
export type DefinitionProposition = {
  cle: string;
  serviceKey: string | null; // service du catalogue à ouvrir quand le voyageur dit oui (null = pas de service)
  villaSeulement?: boolean;
  fr: { titre: string; texte: string };
  en: { titre: string; texte: string };
};

export const PROPOSITIONS: DefinitionProposition[] = [
  {
    cle: "transfert-aeroport",
    serviceKey: "transfert-aeroport",
    fr: { titre: "Transfert depuis l'aéroport", texte: "Un chauffeur vous attend à l'arrivée et vous dépose à la villa." },
    en: { titre: "Airport transfer", texte: "A driver waits for you on arrival and takes you to the villa." },
  },
  {
    cle: "bagages-arrivee",
    serviceKey: "bagages-aeroport",
    fr: { titre: "Bagages livrés avant l'heure d'arrivée", texte: "Vous arrivez tôt ? Profitez de Marrakech sans valises, nous les déposons à la villa." },
    en: { titre: "Luggage delivered before check-in", texte: "Arriving early? Enjoy Marrakech without suitcases, we drop them at the villa." },
  },
  {
    cle: "piscine-chauffee",
    serviceKey: "piscine-chauffee",
    villaSeulement: true,
    fr: { titre: "Piscine chauffée", texte: "Pompe à chaleur activée pour tout le séjour, lancée 72 h avant votre arrivée." },
    en: { titre: "Heated pool", texte: "Heat pump on for the whole stay, started 72 h before you arrive." },
  },
  {
    cle: "cuisiniere",
    serviceKey: "cuisiniere-complet",
    villaSeulement: true,
    fr: { titre: "Cuisinière à la villa", texte: "Petit-déjeuner ou déjeuner, à l'heure de votre choix, préparés chez vous." },
    en: { titre: "Cook at the villa", texte: "Breakfast or lunch, at the time you choose, prepared at home." },
  },
];

export const LIBELLE_PROPOSITION: Record<string, string> = Object.fromEntries(PROPOSITIONS.map((p) => [p.cle, p.fr.titre]));
LIBELLE_PROPOSITION["avantage"] = "Réduction prochain séjour / service";
