import { MAD_PAR_EUR_FIXE } from "@/lib/devises";

// Catalogue des services proposés au voyageur sur son lien /sejour/[id] (2026-11-18) : repris de la
// brochure Moderna (activités, expériences, conciergerie, événements), plus les services à la
// villa. Le voyageur coche, choisit le jour, l'heure et le nombre de personnes ; l'équipe confirme.
// Tarifs : formules cuisinière = vrais prix (carte des repas, 2026-12-05) ; activités, expériences,
// conciergerie et événements = valeurs INVENTÉES pour la simulation (2026-11-18), en MAD, avec
// équivalent en euros (taux fixe 10 MAD = 1 EUR). À remplacer par les vrais prix.
export type ServiceIcone =
  | "bike" | "footprints" | "mountain" | "sunrise" | "wind" | "tent" | "waves" | "compass"
  | "horse" | "chef" | "palette" | "spa" | "hand" | "flame" | "map" | "landmark"
  | "plane" | "car" | "basket" | "calendar" | "scissors" | "coffee" | "utensils" | "sparkles"
  | "cake" | "party" | "heart" | "camera" | "music" | "gift" | "flower" | "wine" | "clipboard" | "users";

export type CategorieService = "arrivee" | "villa" | "activites" | "experiences" | "conciergerie" | "evenements" | "depart";

export type ServiceCatalogue = {
  key: string;
  categorie: CategorieService;
  icone: ServiceIcone;
  fr: string;
  en: string;
};

// Ordre d'affichage = ordre logique du séjour (Kamel, 2026-12-06 : « qu'il arrive rapidement à
// transfert aéroport, bagages, piscine chauffée et menu ») : l'arrivée d'abord, la cuisinière,
// puis le reste.
export const CATEGORIES_SERVICES: { key: CategorieService; fr: string; en: string; description: { fr: string; en: string } }[] = [
  { key: "arrivee", fr: "Pour votre arrivée", en: "For your arrival", description: { fr: "Transfert, bagages et piscine chauffée : à prévoir avant d'arriver.", en: "Transfer, luggage and heated pool: to plan before you arrive." } },
  { key: "depart", fr: "Pour votre départ", en: "For your departure", description: { fr: "Profitez de votre dernier jour sans valises.", en: "Enjoy your last day without suitcases." } },
  { key: "villa", fr: "La cuisinière", en: "The cook", description: { fr: "Petit-déjeuner et déjeuner préparés à la villa, du marché à la table.", en: "Breakfast and lunch prepared at the villa, from market to table." } },
  { key: "activites", fr: "Activités et excursions", en: "Activities & excursions", description: { fr: "Aventure, nature et paysages autour de Marrakech.", en: "Adventure, nature and landscapes around Marrakech." } },
  { key: "experiences", fr: "Expériences authentiques", en: "Authentic experiences", description: { fr: "Savoir-faire, bien-être et culture marocaine.", en: "Craft, well-being and Moroccan culture." } },
  { key: "conciergerie", fr: "Conciergerie", en: "Concierge services", description: { fr: "Nous nous occupons de chaque détail.", en: "We take care of every detail." } },
  { key: "evenements", fr: "Événements et décoration", en: "Events & decoration", description: { fr: "Des moments inoubliables pour chaque occasion.", en: "Unforgettable moments for every occasion." } },
];

export const SERVICES: ServiceCatalogue[] = [
  // À la villa — la cuisinière (carte des repas Moderna Agency ; Kamel, 2026-12-05 : « 300 MAD / jour
  // pour tout le groupe », « à eux de choisir que petit-déj, que déjeuner ou les deux »). Une ligne
  // par jour, la composition du repas dans la note. Incluse dans le loyer sur certaines villas
  // (villas.repasInclusDansLoyer) : aucun prix affiché au voyageur.
  { key: "cuisiniere-petit-dejeuner", categorie: "villa", icone: "coffee", fr: "Cuisinière — petit-déjeuner", en: "Cook — breakfast" },
  { key: "cuisiniere-dejeuner", categorie: "villa", icone: "utensils", fr: "Cuisinière — déjeuner", en: "Cook — lunch" },
  { key: "cuisiniere-complet", categorie: "villa", icone: "chef", fr: "Cuisinière — petit-déjeuner & déjeuner", en: "Cook — breakfast & lunch" },
  // Activités et excursions
  { key: "quad-buggy", categorie: "activites", icone: "bike", fr: "Quad et buggy", en: "Quad & buggy" },
  { key: "dromadaire", categorie: "activites", icone: "footprints", fr: "Balade à dos de dromadaire", en: "Camel rides" },
  { key: "atlas", categorie: "activites", icone: "mountain", fr: "Excursions dans l'Atlas", en: "Atlas excursions" },
  { key: "montgolfiere", categorie: "activites", icone: "sunrise", fr: "Montgolfière", en: "Hot air balloon" },
  { key: "parapente", categorie: "activites", icone: "wind", fr: "Parapente", en: "Paragliding" },
  { key: "camp-desert", categorie: "activites", icone: "tent", fr: "Camp dans le désert", en: "Desert camp" },
  { key: "cascades", categorie: "activites", icone: "waves", fr: "Cascades et nature", en: "Waterfalls & nature" },
  { key: "autres-excursions", categorie: "activites", icone: "compass", fr: "Autres excursions", en: "Other excursions" },
  // Expériences authentiques
  { key: "cheval", categorie: "experiences", icone: "horse", fr: "Balade à cheval", en: "Horse riding" },
  { key: "cuisine-marocaine", categorie: "experiences", icone: "chef", fr: "Cours de cuisine marocaine", en: "Moroccan cooking classes" },
  { key: "poterie", categorie: "experiences", icone: "palette", fr: "Atelier de poterie", en: "Pottery workshop" },
  { key: "hammam-spa", categorie: "experiences", icone: "spa", fr: "Hammam et spa", en: "Hammam & spa" },
  { key: "massages", categorie: "experiences", icone: "hand", fr: "Massages et bien-être", en: "Massages & well-being" },
  { key: "bougies", categorie: "experiences", icone: "flame", fr: "Atelier de fabrication de bougies", en: "Candle making workshop" },
  { key: "immersions", categorie: "experiences", icone: "map", fr: "Immersions locales", en: "Local immersions" },
  { key: "art-culture", categorie: "experiences", icone: "landmark", fr: "Art et culture", en: "Art & culture" },
  // Conciergerie
  // Pour votre arrivée
  { key: "transfert-aeroport", categorie: "arrivee", icone: "plane", fr: "Transfert aéroport", en: "Airport transfer" },
  // Kamel, 2026-12-06 : arrivée avant 15h → on récupère les bagages à l'aéroport et on les dépose à la
  // villa, les voyageurs profitent de Marrakech sans bagages ; message dès que la villa est prête.
  // Kamel, 2026-12-07 : deux formules, toujours faites par nous (jamais le chauffeur du client, risque de
  // vol ou de perte) : livraison directe à la villa, ou consigne sécurisée près de l'aéroport.
  { key: "bagages-aeroport", categorie: "arrivee", icone: "plane", fr: "Bagages livrés à la villa", en: "Luggage delivered to the villa" },
  { key: "bagages-bureau", categorie: "arrivee", icone: "plane", fr: "Bagages en consigne sécurisée", en: "Secure luggage storage" },
  // Départ (Kamel, 2026-12-08) : bagages pris à la villa, gardés au bureau à 2 min de l'aéroport.
  { key: "bagages-depart-bureau", categorie: "depart", icone: "plane", fr: "Bagages gardés, retrait au bureau", en: "Luggage kept, pick-up at our office" },
  { key: "bagages-depart-terminal", categorie: "depart", icone: "plane", fr: "Bagages gardés, livrés au terminal", en: "Luggage kept, delivered to the terminal" },
  { key: "piscine-chauffee", categorie: "arrivee", icone: "sparkles", fr: "Piscine chauffée", en: "Heated pool" },
  { key: "chauffeur", categorie: "conciergerie", icone: "car", fr: "Chauffeur privé", en: "Private driver" },
  { key: "location-voiture", categorie: "conciergerie", icone: "car", fr: "Location de voiture", en: "Car rental" },
  { key: "livraison-courses", categorie: "conciergerie", icone: "basket", fr: "Livraison de courses", en: "Grocery delivery" },
  { key: "reservation-restaurant", categorie: "conciergerie", icone: "calendar", fr: "Réservation de restaurant ou d'activité", en: "Restaurant & activities booking" },
  { key: "hammam-domicile", categorie: "conciergerie", icone: "spa", fr: "Hammam et spa à la villa", en: "Hammam & spa at home" },
  { key: "coiffeur", categorie: "conciergerie", icone: "scissors", fr: "Coiffeur à la villa", en: "Hairdresser at home" },
  // Événements et décoration
  { key: "anniversaire", categorie: "evenements", icone: "cake", fr: "Anniversaire", en: "Birthday" },
  { key: "evjf", categorie: "evenements", icone: "party", fr: "EVJF et baby shower", en: "Bridal shower & bachelorette" },
  { key: "diner-prive", categorie: "evenements", icone: "utensils", fr: "Dîner privé", en: "Private dinner" },
  { key: "decoration-villa", categorie: "evenements", icone: "flower", fr: "Décoration de la villa", en: "Villa decoration" },
  { key: "mariage", categorie: "evenements", icone: "heart", fr: "Mariage et fiançailles", en: "Marriage & engagement" },
  { key: "surprise", categorie: "evenements", icone: "gift", fr: "Demande spéciale et surprise", en: "Special request & surprise" },
  { key: "organisation", categorie: "evenements", icone: "clipboard", fr: "Organisation et coordination complète", en: "Full planning & coordination" },
  { key: "traiteur", categorie: "evenements", icone: "chef", fr: "Traiteur et chef privé", en: "Catering & private chef" },
  { key: "animation", categorie: "evenements", icone: "music", fr: "Animation (DJ, musique…)", en: "Entertainment (DJ, music…)" },
  { key: "photo-video", categorie: "evenements", icone: "camera", fr: "Photographie et vidéo", en: "Photography & videography" },
  { key: "gateaux", categorie: "evenements", icone: "cake", fr: "Gâteaux et douceurs sur mesure", en: "Cake & sweets design" },
];

// Anciens services « À la villa » (plats à l'unité, ménage…) retirés de la carte le 2026-12-05 au
// profit des deux formules de la cuisinière : gardés ici pour afficher le libellé des demandes
// passées, jamais proposés.
export const SERVICES_RETIRES: ServiceCatalogue[] = [
  { key: "formule-petit-dejeuner", categorie: "villa", icone: "coffee", fr: "Formule petit-déjeuner", en: "Breakfast formula" },
  { key: "formule-petit-dejeuner-dejeuner", categorie: "villa", icone: "utensils", fr: "Petit-déjeuner & déjeuner", en: "Breakfast & lunch" },
  { key: "petit-dejeuner", categorie: "villa", icone: "coffee", fr: "Petit-déjeuner marocain", en: "Moroccan breakfast" },
  { key: "dejeuner", categorie: "villa", icone: "utensils", fr: "Déjeuner (menu du jour)", en: "Lunch (menu of the day)" },
  { key: "couscous", categorie: "villa", icone: "chef", fr: "Couscous royal", en: "Royal couscous" },
  { key: "tajine", categorie: "villa", icone: "utensils", fr: "Tajine", en: "Tagine" },
  { key: "pastilla", categorie: "villa", icone: "utensils", fr: "Pastilla au poulet", en: "Chicken pastilla" },
  { key: "mechoui", categorie: "villa", icone: "flame", fr: "Méchoui d'agneau", en: "Roast lamb mechoui" },
  { key: "mezze", categorie: "villa", icone: "utensils", fr: "Salades marocaines et mezzés", en: "Moroccan salads & mezze" },
  { key: "patisseries", categorie: "villa", icone: "cake", fr: "Pâtisseries marocaines", en: "Moroccan pastries" },
  { key: "cuisiniere", categorie: "villa", icone: "chef", fr: "Cuisinière à la villa", en: "Private cook at the villa" },
  { key: "menage", categorie: "villa", icone: "sparkles", fr: "Ménage supplémentaire", en: "Extra housekeeping" },
  { key: "the-menthe", categorie: "villa", icone: "coffee", fr: "Thé à la menthe", en: "Mint tea" },
  { key: "boissons", categorie: "villa", icone: "wine", fr: "Jus d'orange frais pressé", en: "Fresh orange juice" },
  { key: "pack-boissons", categorie: "villa", icone: "wine", fr: "Pack eau et sodas", en: "Water & soft drinks pack" },
  { key: "cocktails", categorie: "villa", icone: "wine", fr: "Cocktails sans alcool", en: "Mocktails" },
];

// Services dont le prix est affiché au voyageur (les autres activités sont « sur demande »,
// Kamel 2026-12-05) : vrais prix seulement.
// Kamel, 2026-12-06 : aucun prix affiché, l'équipe confirme — sauf les bagages (2026-12-07).
export const PRIX_AFFICHES = new Set<string>(["bagages-aeroport", "bagages-bureau", "bagages-depart-bureau", "bagages-depart-terminal"]);

export const SERVICE_PAR_CLE = new Map([...SERVICES, ...SERVICES_RETIRES].map((s) => [s.key, s]));

// Les prix voyageurs sont fixés EN EUROS ; le dirham s'en déduit au taux de l'agence (lib/devises.ts,
// 11 pour 1 €).
export const TAUX_MAD_PAR_EUR = MAD_PAR_EUR_FIXE;
const prixEur = (euros: number) => euros * TAUX_MAD_PAR_EUR;

// Carte des repas de la cuisinière (image « carte-repas-moderna-agency », 2026-12-05) : formules
// par jour, menus, suppléments au-delà de la capacité, frais non inclus.
export const TARIF_CUISINIERE_JOUR_MAD = prixEur(30); // pour tout le groupe, par jour

// detail : une ligne qui explique le plat à qui ne le connaît pas (Kamel, 2026-12-18 : « les gens ne
// savent pas forcément ce que c'est, msemen, baghrir, harcha »). pluriel : libellé français au
// pluriel, pour la note lue par l'équipe (« 2 Verres de thé à la menthe »).
export type ArticleCarte = { key: string; fr: string; en: string; detail?: { fr: string; en: string }; pluriel?: string };

// Petit-déjeuner rangé par familles (Kamel, 2026-12-18) : le thé et le jus se commandent AU VERRE
// (pas à la théière), confiture, miel, beurre, huile d'olive et Nutella sont servis en petits pots.
export type GroupePetitDej = { key: string; fr: string; en: string; sous?: { fr: string; en: string }; articles: string[] };
export const GROUPES_PETIT_DEJ: GroupePetitDej[] = [
  { key: "crepes", fr: "Crêpes et galettes", en: "Pancakes & flatbreads", articles: ["msemen", "baghrir", "harcha", "crepes"] },
  { key: "oeufs", fr: "Œufs et fromage", en: "Eggs & cheese", articles: ["omelette", "fromage"] },
  { key: "pots", fr: "Petits pots", en: "Small pots", sous: { fr: "À tartiner ou pour tremper. 1 = un petit pot.", en: "To spread or dip. 1 = one small pot." }, articles: ["confiture", "miel", "beurre", "huile-olive", "nutella"] },
  { key: "verres", fr: "Thé et jus", en: "Tea & juice", sous: { fr: "Au verre, pas à la théière. 1 = un verre.", en: "By the glass, not by the pot. 1 = one glass." }, articles: ["the-menthe", "jus-orange"] },
];

export const CARTE_REPAS = {
  petitDejeuner: [
    { key: "msemen", fr: "Msemen", en: "Msemen", detail: { fr: "Crêpe feuilletée, dorée à la poêle", en: "Flaky square flatbread, pan-fried" } },
    { key: "baghrir", fr: "Baghrir", en: "Baghrir", detail: { fr: "Crêpe aux mille trous, moelleuse", en: "Spongy thousand-hole pancake" } },
    { key: "harcha", fr: "Harcha", en: "Harcha", detail: { fr: "Galette de semoule, dorée à la poêle", en: "Pan-fried semolina flatbread" } },
    { key: "crepes", fr: "Crêpes ou pancakes", en: "Crêpes or pancakes" },
    { key: "omelette", fr: "Omelette", en: "Omelette" },
    { key: "fromage", fr: "Fromage", en: "Cheese" },
    { key: "confiture", fr: "Confiture", en: "Jam" },
    { key: "miel", fr: "Miel", en: "Honey" },
    { key: "beurre", fr: "Beurre", en: "Butter" },
    { key: "huile-olive", fr: "Huile d'olive", en: "Olive oil" },
    { key: "nutella", fr: "Nutella", en: "Nutella" },
    { key: "the-menthe", fr: "Verre de thé", en: "Glass of tea", detail: { fr: "Thé à la menthe", en: "Mint tea" }, pluriel: "Verres de thé" },
    { key: "jus-orange", fr: "Verre de jus d'orange", en: "Glass of orange juice", detail: { fr: "Fraîchement pressé", en: "Freshly squeezed" }, pluriel: "Verres de jus d'orange" },
  ] as ArticleCarte[],
  // Un seul plat principal par jour.
  platsPrincipaux: [
    { key: "poulet-roti", fr: "Poulet rôti (Jaj Mhamar)", en: "Roast chicken (Jaj Mhamar)" },
    { key: "agneau-pruneaux", fr: "Agneau aux pruneaux (Lham Bel Barkouk)", en: "Lamb with prunes (Lham Bel Barkouk)" },
    { key: "tajine", fr: "Tajine légumes, poulet ou bœuf", en: "Vegetable, chicken or beef tagine" },
    { key: "couscous", fr: "Couscous", en: "Couscous" },
    { key: "pastilla", fr: "Pastilla poisson & poulet", en: "Fish & chicken pastilla" },
    { key: "kefta", fr: "Kefta", en: "Kefta" },
    { key: "poulet-grille", fr: "Poulet grillé", en: "Grilled chicken" },
    { key: "gratin", fr: "Gratin", en: "Gratin" },
    { key: "pates-bolognaise", fr: "Pâtes bolognaise", en: "Pasta bolognese" },
  ] as ArticleCarte[],
  // Un accompagnement par personne.
  accompagnements: [
    { key: "salade-marocaine", fr: "Salade marocaine", en: "Moroccan salad" },
    { key: "zaalouk", fr: "Zaalouk", en: "Zaalouk", detail: { fr: "Caviar d'aubergines à la tomate et à l'ail", en: "Aubergine, tomato and garlic salad" } },
    { key: "taktouka", fr: "Taktouka", en: "Taktouka", detail: { fr: "Salade cuite de poivrons et tomates", en: "Cooked pepper and tomato salad" } },
  ] as ArticleCarte[],
  boissons: [
    { key: "eau", fr: "Eau", en: "Water" },
    { key: "coca", fr: "Coca-Cola", en: "Coca-Cola" },
    { key: "fanta", fr: "Fanta", en: "Fanta" },
    { key: "hawai", fr: "Hawaï", en: "Hawaï" },
  ] as ArticleCarte[],
  // Une seule phrase, celle du logement du voyageur (Kamel, 2026-12-05 : « garder plain-pied quand
  // c'est un plain-pied, R+1 quand c'est un R+1 » — R+1 = villas 13 et 14 seulement).
  capacite: {
    "plain-pied": { fr: "Villa plain-pied : 8 personnes maximum — au-delà, 5 € (55 MAD) par personne et par séjour.", en: "Single-storey villa: up to 8 guests — beyond that, €5 (55 MAD) per extra guest per stay." },
    "r+1": { fr: "Villa R+1 : 10 personnes maximum — au-delà, 5 € (55 MAD) par personne et par jour.", en: "Two-storey villa: up to 10 guests — beyond that, €5 (55 MAD) per extra guest per day." },
  },
};

export type TypeVillaCuisine = "plain-pied" | "r+1" | null;

// R+1 = villas n°13 (Sofya) et n°14 (Lilas) ; toutes les autres villas sont de plain-pied ;
// appartements : pas de supplément de capacité affiché.
export function typeVillaCuisine(type: "villa" | "appartement" | null | undefined, numero: string | null | undefined): TypeVillaCuisine {
  if (type !== "villa") return null;
  const n = String(numero ?? "").trim();
  return n === "13" || n === "14" ? "r+1" : "plain-pied";
}

export const HEURE_FLEXIBLE = "flexible";

// Créneaux proposés : toutes les 30 minutes, de 07:00 à 23:30.
export const CRENEAUX: string[] = Array.from({ length: 34 }, (_, i) => {
  const minutes = 7 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

// ---------------------------------------------------------------------------------------------
// Tarifs indicatifs (inventés pour la simulation). mad = prix en dirhams.
// unite : "pers" (par personne, multiplié par le nombre choisi), "forfait" (prix fixe pour le
// groupe), "jour" (par jour), "offert". aPartirDe : prix minimum, le détail est confirmé sur devis.
// duree : mention affichée à côté du prix (facultatif).
// ---------------------------------------------------------------------------------------------
export type UnitePrix = "pers" | "forfait" | "jour" | "offert" | "devis";
export type Tarif = { mad: number; unite: UnitePrix; aPartirDe?: boolean; duree?: { fr: string; en: string } };


export const TARIFS: Record<string, Tarif> = {
  // À la villa (cuisinière : 30 € / jour pour tout le groupe, vrai prix)
  "cuisiniere-petit-dejeuner": { mad: prixEur(30), unite: "jour" },
  "cuisiniere-dejeuner": { mad: prixEur(30), unite: "jour" },
  "cuisiniere-complet": { mad: prixEur(30), unite: "jour" },
  // Activités et excursions
  "quad-buggy": { mad: 600, unite: "pers", duree: { fr: "2 h", en: "2 h" } },
  dromadaire: { mad: 350, unite: "pers", duree: { fr: "1 h, coucher de soleil", en: "1 h, sunset" } },
  atlas: { mad: 450, unite: "pers", duree: { fr: "journée", en: "full day" } },
  montgolfiere: { mad: 2200, unite: "pers", duree: { fr: "lever du soleil", en: "at sunrise" } },
  parapente: { mad: 1300, unite: "pers" },
  "camp-desert": { mad: 1400, unite: "pers", duree: { fr: "nuit et dîner", en: "night & dinner" } },
  cascades: { mad: 450, unite: "pers", duree: { fr: "journée", en: "full day" } },
  "autres-excursions": { mad: 0, unite: "devis" },
  // Expériences authentiques
  cheval: { mad: 500, unite: "pers", duree: { fr: "1 h 30", en: "1 h 30" } },
  "cuisine-marocaine": { mad: 550, unite: "pers", duree: { fr: "3 h, repas inclus", en: "3 h, meal included" } },
  poterie: { mad: 400, unite: "pers", duree: { fr: "2 h", en: "2 h" } },
  "hammam-spa": { mad: 450, unite: "pers" },
  massages: { mad: 600, unite: "pers", duree: { fr: "1 h", en: "1 h" } },
  bougies: { mad: 350, unite: "pers", duree: { fr: "2 h", en: "2 h" } },
  immersions: { mad: 400, unite: "pers" },
  "art-culture": { mad: 300, unite: "pers", duree: { fr: "visite guidée", en: "guided visit" } },
  // Conciergerie
  "transfert-aeroport": { mad: 250, unite: "forfait", duree: { fr: "jusqu'à 3 personnes", en: "up to 3 guests" } },
  "bagages-aeroport": { mad: prixEur(50), unite: "forfait" }, // livraison directe à la villa (4 bagages inclus)
  "bagages-bureau": { mad: prixEur(30), unite: "forfait" }, // consigne près de l'aéroport puis retour à la villa (30 €, 4 bagages inclus)
  "bagages-depart-bureau": { mad: prixEur(30), unite: "forfait" }, // prise à la villa, retrait au bureau (4 bagages inclus)
  "bagages-depart-terminal": { mad: prixEur(40), unite: "forfait" }, // + 10 € jusqu'au terminal
  "piscine-chauffee": { mad: prixEur(30), unite: "jour" }, // 30 €/jour, toutes les villas — non affiché
  chauffeur: { mad: 1200, unite: "jour", duree: { fr: "10 h, véhicule inclus", en: "10 h, vehicle included" } },
  "location-voiture": { mad: 400, unite: "jour", aPartirDe: true },
  "livraison-courses": { mad: 100, unite: "forfait", duree: { fr: "courses au prix coûtant", en: "groceries at cost" } },
  "reservation-restaurant": { mad: 0, unite: "offert" },
  "hammam-domicile": { mad: 700, unite: "pers" },
  coiffeur: { mad: 400, unite: "pers" },
  // Événements et décoration
  anniversaire: { mad: 1500, unite: "forfait", aPartirDe: true },
  evjf: { mad: 3000, unite: "forfait", aPartirDe: true },
  "diner-prive": { mad: 600, unite: "pers", aPartirDe: true },
  "decoration-villa": { mad: 1200, unite: "forfait", aPartirDe: true },
  mariage: { mad: 15000, unite: "forfait", aPartirDe: true },
  surprise: { mad: 800, unite: "forfait", aPartirDe: true },
  organisation: { mad: 0, unite: "devis" },
  traiteur: { mad: 450, unite: "pers", aPartirDe: true },
  animation: { mad: 4000, unite: "forfait", aPartirDe: true },
  "photo-video": { mad: 2500, unite: "forfait", duree: { fr: "2 h", en: "2 h" } },
  gateaux: { mad: 600, unite: "forfait", aPartirDe: true },
};

export function eurDepuisMad(mad: number): number {
  return Math.round(mad / TAUX_MAD_PAR_EUR);
}

// Montant estimé pour un service coché (null si sur devis ou sans tarif).
export function montantEstime(key: string, nbPersonnes: number): number | null {
  const t = TARIFS[key];
  if (!t || t.unite === "devis") return null;
  if (t.unite === "pers") return t.mad * nbPersonnes;
  return t.mad;
}

// Descriptions courtes, ton « carte de restaurant ». Textes de simulation, à valider par l'équipe.
export const DESCRIPTIONS: Record<string, { fr: string; en: string }> = {
  "petit-dejeuner": { fr: "Msemen, baghrir, pain chaud, miel, confitures, œufs, olives, jus d'orange et thé à la menthe.", en: "Msemen, baghrir, warm bread, honey, jams, eggs, olives, orange juice and mint tea." },
  dejeuner: { fr: "Menu du jour du chef : entrée, plat marocain de saison et dessert.", en: "The chef's menu of the day: starter, seasonal Moroccan main and dessert." },
  couscous: { fr: "Semoule fine roulée à la main, légumes du marché, pois chiches, viande tendre mijotée.", en: "Hand-rolled fine semolina, market vegetables, chickpeas and slow-cooked tender meat." },
  tajine: { fr: "Poulet-citron confit, agneau-pruneaux ou légumes de saison, mijoté lentement.", en: "Preserved lemon chicken, lamb with prunes or seasonal vegetables, slowly simmered." },
  pastilla: { fr: "Feuilleté croustillant au poulet, amandes et cannelle, saupoudré de sucre glace.", en: "Crisp flaky pastry with chicken, almonds and cinnamon, dusted with icing sugar." },
  mechoui: { fr: "Agneau entier rôti lentement aux épices, servi avec pain et cumin.", en: "Whole lamb slowly roasted with spices, served with bread and cumin." },
  mezze: { fr: "Zaalouk, taktouka, carottes au cumin, betteraves et salade de saison.", en: "Zaalouk, taktouka, cumin carrots, beetroot and seasonal salad." },
  patisseries: { fr: "Cornes de gazelle, ghriba, chebakia et fruits secs, faits maison.", en: "Gazelle horns, ghriba, chebakia and dried fruits, homemade." },
  cuisiniere: { fr: "Une cuisinière prépare vos repas à la villa, du marché à la table.", en: "A cook prepares your meals at the villa, from market to table." },
  menage: { fr: "Un passage supplémentaire de notre équipe : chambres, salles de bain, linge frais.", en: "An extra visit from our team: bedrooms, bathrooms and fresh linen." },
  "the-menthe": { fr: "Thé vert à la menthe fraîche, servi dans la théière traditionnelle.", en: "Green tea with fresh mint, served in the traditional teapot." },
  boissons: { fr: "Oranges pressées à la minute, servies bien fraîches.", en: "Oranges pressed to order, served chilled." },
  "pack-boissons": { fr: "Eau plate, eau gazeuse et sodas, livrés au frais dans la villa.", en: "Still and sparkling water and soft drinks, delivered chilled to the villa." },
  cocktails: { fr: "Mojito, fruits rouges ou agrumes : sans alcool, préparés devant vous.", en: "Mojito, red berry or citrus: alcohol-free, prepared in front of you." },
  "quad-buggy": { fr: "Pistes et dunes du désert d'Agafay, avec guide et équipement.", en: "Tracks and dunes of the Agafay desert, with guide and equipment." },
  dromadaire: { fr: "Balade dans la Palmeraie, thé offert au coucher du soleil.", en: "A ride through the Palmeraie, with tea served at sunset." },
  atlas: { fr: "Village berbère, vallée et cascades dans le Haut Atlas, déjeuner local.", en: "Berber village, valley and waterfalls in the High Atlas, local lunch." },
  montgolfiere: { fr: "Vol au lever du soleil au-dessus de Marrakech, petit-déjeuner berbère au retour.", en: "Sunrise flight over Marrakech, Berber breakfast on landing." },
  parapente: { fr: "Vol en tandem avec un pilote diplômé, vue sur l'Atlas.", en: "Tandem flight with a certified pilot, with views of the Atlas." },
  "camp-desert": { fr: "Nuit sous tente dans le désert d'Agafay : dîner, feu de camp et ciel étoilé.", en: "A night in a tent in the Agafay desert: dinner, campfire and starry sky." },
  cascades: { fr: "Les cascades d'Ouzoud : sentiers, singes et déjeuner face à l'eau.", en: "The Ouzoud waterfalls: trails, monkeys and lunch facing the water." },
  "autres-excursions": { fr: "Essaouira, Ouarzazate, Aït Ben Haddou : dites-nous ce qui vous tente.", en: "Essaouira, Ouarzazate, Aït Ben Haddou: tell us what tempts you." },
  cheval: { fr: "Promenade à cheval dans la Palmeraie ou les environs, tous niveaux.", en: "Horse ride through the Palmeraie or nearby, all levels." },
  "cuisine-marocaine": { fr: "Du marché à l'assiette : préparez tajine et salades avec un chef, puis dégustez.", en: "From market to plate: cook tagine and salads with a chef, then enjoy." },
  poterie: { fr: "Tournage de l'argile avec un maître potier, repartez avec votre pièce.", en: "Shape clay with a master potter and take your piece home." },
  "hammam-spa": { fr: "Hammam traditionnel, savon noir, gommage au gant kessa.", en: "Traditional hammam with black soap and kessa glove scrub." },
  massages: { fr: "Massage relaxant aux huiles d'argan ou d'amande douce.", en: "Relaxing massage with argan or sweet almond oils." },
  bougies: { fr: "Créez vos bougies parfumées à la cire, avec essences marocaines.", en: "Make your own scented wax candles with Moroccan essences." },
  immersions: { fr: "Souks, épices et ruelles de la médina avec un guide local.", en: "Souks, spices and medina alleys with a local guide." },
  "art-culture": { fr: "Jardin Majorelle, palais et musées, avec un guide passionné.", en: "Majorelle Garden, palaces and museums with a passionate guide." },
  "transfert-aeroport": { fr: "Accueil à l'aéroport de Marrakech et trajet direct jusqu'à la villa.", en: "Welcome at Marrakech airport and a direct ride to the villa." },
  "piscine-chauffee": {
    fr: "Le chauffage est lancé 48 h avant votre arrivée pour une eau agréable dès le premier jour. Dites-nous les jours souhaités.",
    en: "Heating is switched on 48 h before your arrival so the water is pleasant from day one. Tell us which days you would like.",
  },
  "bagages-aeroport": {
    fr: "Nous récupérons vos bagages à l'aéroport et les livrons directement à la villa, sans que vous les portiez. Vous recevez une photo de vos bagages dès leur arrivée, visible dans votre espace.",
    en: "We collect your luggage at the airport and deliver it straight to the villa, hands-free. You get a photo of your luggage as soon as it arrives, visible in your space.",
  },
  "bagages-bureau": {
    fr: "Nous récupérons vos bagages à l'aéroport et les gardons dans un bureau sécurisé à quelques minutes de l'aéroport, puis nous les ramenons à la villa. Vous recevez une photo à leur arrivée.",
    en: "We collect your luggage at the airport and keep it in a secure office a few minutes from the airport, then bring it to the villa. You get a photo when it arrives.",
  },
  "bagages-depart-bureau": {
    fr: "Nous prenons vos bagages à la villa et les gardons dans notre bureau à 2 minutes de l'aéroport. Vous les récupérez juste avant votre vol avec votre code de retrait.",
    en: "We collect your luggage at the villa and keep it in our office 2 minutes from the airport. You pick it up just before your flight with your pick-up code.",
  },
  "bagages-depart-terminal": {
    fr: "Nous prenons vos bagages à la villa, les gardons dans notre bureau, puis nous vous les remettons au terminal avant votre vol, avec votre code de retrait.",
    en: "We collect your luggage at the villa, keep it in our office, then hand it to you at the terminal before your flight, with your pick-up code.",
  },
  chauffeur: { fr: "Un chauffeur et un véhicule climatisé à votre disposition pour la journée.", en: "A driver and an air-conditioned vehicle at your disposal for the day." },
  "location-voiture": { fr: "Voiture livrée à la villa, assurance comprise.", en: "Car delivered to the villa, insurance included." },
  "livraison-courses": { fr: "Votre liste de courses, livrée au frigo avant votre arrivée.", en: "Your shopping list, delivered to the fridge before you arrive." },
  "reservation-restaurant": { fr: "Nous réservons la meilleure table, à Marrakech ou à Essaouira.", en: "We book the best table in Marrakech or Essaouira." },
  "hammam-domicile": { fr: "Gommage et soins en intimité, directement à la villa.", en: "Scrub and treatments in privacy, right at the villa." },
  coiffeur: { fr: "Coiffure et brushing par un professionnel, à domicile.", en: "Hairstyling and blow-dry by a professional, at home." },
  anniversaire: { fr: "Décor, gâteau et bougies : une célébration clés en main.", en: "Decor, cake and candles: a turnkey celebration." },
  evjf: { fr: "Ballons, ambiance, goûter et décor pour un enterrement de vie de jeune fille ou un baby shower.", en: "Balloons, ambiance, treats and decor for a bachelorette party or baby shower." },
  "diner-prive": { fr: "Table dressée aux bougies, menu en plusieurs services, au bord de la piscine.", en: "Candlelit table, multi-course menu, by the pool." },
  "decoration-villa": { fr: "Fleurs, bougies et lanternes pour sublimer la villa.", en: "Flowers, candles and lanterns to transform the villa." },
  mariage: { fr: "Cérémonie et réception de fiançailles ou de mariage, de A à Z.", en: "Engagement or wedding ceremony and reception, from A to Z." },
  surprise: { fr: "Pétales de rose, message, cadeau : on prépare la surprise pour vous.", en: "Rose petals, message, gift: we prepare the surprise for you." },
  organisation: { fr: "Un interlocuteur unique pour organiser votre événement.", en: "A single contact to organise your event." },
  traiteur: { fr: "Chef et équipe de service pour vos repas de groupe.", en: "Chef and service team for your group meals." },
  animation: { fr: "DJ, musiciens gnawa ou orchestre, selon l'ambiance voulue.", en: "DJ, Gnawa musicians or band, depending on the mood." },
  "photo-video": { fr: "Un photographe vous suit pour des souvenirs soignés, photos et vidéo.", en: "A photographer follows you for polished memories, photos and video." },
  gateaux: { fr: "Gâteaux et douceurs sur mesure, décorés selon votre thème.", en: "Custom cakes and sweets decorated to your theme." },
};


// Services bagages : toujours assurés par l'équipe, jamais par le chauffeur du voyageur (risque de vol
// ou de perte ; Kamel, 2026-12-07). Le voyageur accepte ces conditions en envoyant la demande ; le
// serveur refuse une demande sans ce marqueur dans la note.
export const SERVICES_BAGAGES_DEPART = new Set<string>(["bagages-depart-bureau", "bagages-depart-terminal"]);
export const SERVICES_BAGAGES = new Set<string>(["bagages-aeroport", "bagages-bureau", ...SERVICES_BAGAGES_DEPART]);
// Bagages qui passent par le bureau : suivis par l'équipe (pris en charge, puis remis).
export const SERVICES_CONSIGNE = new Set<string>(["bagages-bureau", ...SERVICES_BAGAGES_DEPART]);
// Code à 4 chiffres à présenter pour récupérer ses bagages, tiré de l'identifiant de la demande.
// Bureau de consigne, à 2 minutes de l'aéroport (Kamel, 2026-12-08).
export const BUREAU_BAGAGES_MAPS = "https://maps.app.goo.gl/n4kf5dDi8HvMuQ8h9";
export function codeRetrait(demandeId: string): string {
  return String((parseInt(demandeId.replace(/-/g, "").slice(0, 8), 16) % 9000) + 1000);
}
export const MARQUEUR_CONDITIONS_BAGAGES = "Conditions bagages acceptées";

// Prix des bagages (Kamel, 2026-12-07) : le forfait couvre jusqu'à 4 bagages (petit, moyen ou grand
// comptent chacun pour un), puis 5 € par bagage supplémentaire.
export const BAGAGES_INCLUS = 4;
export const SUPPLEMENT_BAGAGE_MAD = prixEur(5);
export function prixBagagesMad(key: string, nbBagages: number): number {
  const base = TARIFS[key]?.mad ?? 0;
  return base + Math.max(0, nbBagages - BAGAGES_INCLUS) * SUPPLEMENT_BAGAGE_MAD;
}
