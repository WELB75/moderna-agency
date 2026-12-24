"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { ChevronDown,
  Backpack, Bike, Cake, CalendarCheck, Camera, Check, ChefHat, ClipboardList, Coffee, Compass, Droplets, Flame, Flower2, Footprints, Gift, Hand, Heart, Landmark, Luggage, Map as MapIcone,
  Minus, Mountain, Music, Palette, PartyPopper, Plane, Plus, Scissors, ShieldCheck, ShoppingBasket, Sparkles, Sunrise, Tent, Utensils, Waves, Wind, Wine, X, Car,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { suivre } from "@/lib/sejour/suivi";
import { annulerDemandeVoyageur, envoyerDemandesServices, modifierDemandeVoyageur } from "@/lib/actions/services-voyageur";
import { CATEGORIES_SERVICES, CRENEAUX, DESCRIPTIONS, HEURE_FLEXIBLE, MARQUEUR_CONDITIONS_BAGAGES, BAGAGES_INCLUS, SUPPLEMENT_BAGAGE_MAD, prixBagagesMad, PRIX_AFFICHES, SERVICES, SERVICES_BAGAGES, SERVICES_BAGAGES_DEPART, SERVICES_CONSIGNE, codeRetrait, BUREAU_BAGAGES_MAPS, SERVICE_PAR_CLE, TARIFS, TARIF_CUISINIERE_JOUR_MAD, eurDepuisMad } from "@/lib/services-catalogue";
import type { TypeVillaCuisine } from "@/lib/services-catalogue";
import { LOCALE, tr, type Langue } from "@/lib/sejour/langue";
import { CARTE_DE, CARTE_ES, CARTE_IT, CARTE_PT } from "@/lib/sejour/textes-carte";
import { Prix } from "@/components/app/prix";
import { TARIFS_TEXTES } from "@/lib/sejour/textes-tarifs";
import { pourLogement, texteAppartement } from "@/lib/texte-logement";
import { CarteCuisiniere, joursFactures, lignesCommande, montantsFormules, type CommandeCuisine } from "@/components/app/carte-cuisiniere";
import { TXT_PETIT_DEJ_OFFERT } from "@/lib/petit-dej-offert";
import { cn } from "@/lib/utils";
import type { ExtraVoyageur } from "@/lib/extras-voyageur";
import { TXT_ANNULATION } from "@/lib/sejour/textes-annulation";

// La carte de l'espace voyageur, version 2 (Kamel, 2026-12-05 : « refais ça propre, revois le
// design et l'ergonomie surtout en version mobile »). Tout sur une seule page qui défile, pensée
// pour le pouce : la cuisinière en tête (deux formules par jour + menus dépliables, repris de la
// carte des repas Moderna Agency), puis les autres catégories en sections repliables, chaque
// prestation sur une ligne avec sa photo, son prix et un bouton « + » qui déplie le choix du jour,
// de l'heure et du nombre de personnes. Barre d'envoi fixe en bas. Même action serveur qu'avant
// (envoyerDemandesServices) : une ligne par prestation et par jour.

type Statut = "demandee" | "confirmee" | "refusee" | "terminee";
type DemandeExistante = { id: string; serviceKey: string; jour: string; heure: string; nbPersonnes: number; statut: Statut; photoUrl?: string | null; bagageEtape?: string | null; verrouillee?: boolean };
// La cuisinière a son propre composant (carte-cuisiniere.tsx) : une commande (repas, jours,
// composition) transformée ici en une demande par jour. Les autres prestations : un jour, une heure.
// Services bagages : en plus, numéro de vol, nombre de bagages par taille et acceptation des conditions.
type Choix = { jours: string[]; heure: string; nb: number; note: string; vol: string; heureVol: string; petits: number; moyens: number; grands: number; accepte: boolean };

// La carte met en avant la bagagerie et la cuisinière (Kamel, 2026-12-08). Transfert, piscine,
// activités, expériences, conciergerie et événements sont masqués, pas supprimés : repasser à true
// pour les réafficher.
const AUTRES_SERVICES_VISIBLES: boolean = false;

const choixVide = (jours: string[], nb: number): Choix => ({ jours, heure: "", nb, note: "", vol: "", heureVol: "", petits: 0, moyens: 0, grands: 0, accepte: false });
const nbBagages = (c: Choix) => c.petits + c.moyens + c.grands;
// Une prestation est prête quand elle a un jour et une heure ; les bagages demandent en plus le
// vol, au moins un bagage et l'acceptation des conditions.
const choixPret = (key: string, c: Choix) => c.jours.length > 0 && Boolean(c.heure) && (!SERVICES_BAGAGES.has(key) || (c.vol.trim() !== "" && (!SERVICES_BAGAGES_DEPART.has(key) || c.heureVol !== "") && nbBagages(c) > 0 && c.accepte));
function noteBagages(c: Choix, langue: Langue): string {
  const tailles = [c.petits && `${c.petits} petit(s)`, c.moyens && `${c.moyens} moyen(s)`, c.grands && `${c.grands} grand(s)`].filter(Boolean).join(", ");
  return [`Vol ${c.vol.trim()}${c.heureVol ? ` à ${c.heureVol}` : ""}`, `Bagages : ${tailles}`, `${MARQUEUR_CONDITIONS_BAGAGES} (langue ${langue})`, c.note.trim()].filter(Boolean).join(" · ");
}

const T = {
  fr: {
    titre: "La carte",
    intro: "Choisissez, nous confirmons chaque demande sur WhatsApp.",
    mesDemandes: "Mes demandes",
    modifier: "Modifier",
    annuler: "Annuler",
    annulerConfirm: "Annuler cette demande ?",
    enregistrer: "Enregistrer",
    fermer: "Fermer",
    modifiee: "Demande modifiée, nous la reconfirmons.",
    annulee: "Demande annulée.",
    statuts: { demandee: "En attente", confirmee: "Confirmée", refusee: "Indisponible", terminee: "Terminée" } as Record<Statut, string>,
    parJour: "par jour",
    parPers: "/ pers.",
    des: "dès",
    offert: "Offert",
    devis: "Sur devis",
    quelsJours: "Quels jours ?",
    tousLesJours: "Tout le séjour",
    jour: "Jour",
    heure: "Heure",
    flexible: "Flexible",
    personnes: "Personnes",
    note: "Une précision ? (facultatif)",
    vol: "Numéro de vol (ex. AT 801)",
    taillePetit: "Petit",
    tailleMoyen: "Moyens",
    tailleGrand: "Grands",
    tailleNote: "Combien de bagages ? Petit : sac, cabine. Les valises doivent être fermées.",
    conditionsTitre: "Conditions du service bagages",
    conditions: [
      "Ce service est assuré uniquement par notre équipe. Votre propre chauffeur ne peut pas venir chercher les bagages : c'est notre condition, pour éviter tout vol ou perte.",
      "Nous ne les ouvrons jamais à l'aéroport. Gardez avec vous vos objets de valeur : papiers, argent, bijoux, ordinateur, médicaments.",
      "Chaque bagage est compté, étiqueté et photographié à la prise en charge et à l'arrivée. Vous voyez la photo dans votre espace.",
    ],
    conditionsResume: "Notre équipe s'occupe de tout : pas de chauffeur extérieur, rien n'est ouvert à l'aéroport. Gardez vos objets de valeur sur vous.",
    conditionsLire: "Lire les conditions",
    conditionsAccepte: "J'ai lu et j'accepte ces conditions",
    manqueBagages: "Pour les bagages : numéro de vol, nombre de bagages et acceptation des conditions.",
    photoBagages: "Photo de vos bagages",
    heureVol: "Heure de votre vol",
    heurePrise: "Heure de prise en charge à la villa",
    codeRetrait: "Code de retrait",
    auBureau: "Vos bagages sont à notre bureau",
    voirBureau: "Voir le bureau sur la carte",
    remis: "Bagages remis",
    conditionsDepart: [
      "Ce service est assuré uniquement par notre équipe.",
      "Gardez avec vous vos objets de valeur : papiers, billets, argent, bijoux, ordinateur, médicaments.",
      "Chaque bagage est compté, étiqueté et photographié à la prise en charge. Il n'est remis que sur présentation de votre code de retrait.",
    ],
    conditionsDepartResume: "Bagages étiquetés, photographiés et rendus sur code. Gardez vos objets de valeur sur vous.",
    manqueDepart: "Pour les bagages : numéro et heure du vol, nombre de bagages et acceptation des conditions.",
    bagagesInclus: `${BAGAGES_INCLUS} bagages inclus · +${SUPPLEMENT_BAGAGE_MAD} MAD par bagage en plus`,
    ajouter: "Ajouter",
    retirer: "Retirer",
    ajoute: "Ajouté",
    selection: (n: number) => (n > 1 ? `${n} demandes` : `${n} demande`),
    envoyer: "Envoyer",
    envoi: "Envoi…",
    manque: "Choisissez au moins un jour pour chaque prestation.",
    recu: "Demande envoyée",
    recuTexte: "Merci ! Nous revenons vers vous sur WhatsApp pour confirmer.",
    autre: "Faire une autre demande",
    erreur: "Une erreur est survenue, réessayez.",
    prixNote: "Activités et prestations sur demande : nous vous envoyons le tarif et les disponibilités sur WhatsApp.",
    surDemande: "Tarif sur demande",
    pers: (n: number) => `${n} pers.`,
    nbJours: (n: number) => `${n} jour${n > 1 ? "s" : ""}`,
  },
  en: {
    titre: "The menu",
    intro: "Pick what you like, we confirm every request on WhatsApp.",
    mesDemandes: "My requests",
    modifier: "Edit",
    annuler: "Cancel",
    annulerConfirm: "Cancel this request?",
    enregistrer: "Save",
    fermer: "Close",
    modifiee: "Request updated, we will reconfirm it.",
    annulee: "Request cancelled.",
    statuts: { demandee: "Pending", confirmee: "Confirmed", refusee: "Unavailable", terminee: "Done" } as Record<Statut, string>,
    parJour: "per day",
    parPers: "/ guest",
    des: "from",
    offert: "Free",
    devis: "On request",
    quelsJours: "Which days?",
    tousLesJours: "Whole stay",
    jour: "Day",
    heure: "Time",
    flexible: "Flexible",
    personnes: "Guests",
    note: "Anything to add? (optional)",
    vol: "Flight number (e.g. AT 801)",
    taillePetit: "Small",
    tailleMoyen: "Medium",
    tailleGrand: "Large",
    tailleNote: "How many bags? Small: bag, cabin size. Suitcases must be closed.",
    conditionsTitre: "Luggage service conditions",
    conditions: [
      "This service is provided by our team only. Your own driver cannot collect the luggage: this is our condition, to avoid any theft or loss.",
      "We never open bags at the airport. Keep your valuables with you: documents, cash, jewellery, laptop, medication.",
      "Every bag is counted, tagged and photographed when we take it and when it arrives. You can see the photo in your space.",
    ],
    conditionsResume: "Our team takes care of everything: no outside driver, nothing is opened at the airport. Keep your valuables with you.",
    conditionsLire: "Read the conditions",
    conditionsAccepte: "I have read and accept these conditions",
    manqueBagages: "For luggage: flight number, number of bags and acceptance of the conditions.",
    photoBagages: "Photo of your luggage",
    heureVol: "Your flight time",
    heurePrise: "Pick-up time at the villa",
    codeRetrait: "Pick-up code",
    auBureau: "Your luggage is at our office",
    voirBureau: "See our office on the map",
    remis: "Luggage handed back",
    conditionsDepart: [
      "This service is provided by our team only.",
      "Keep your valuables with you: passport, tickets, money, jewellery, laptop, medication.",
      "Each bag is counted, tagged and photographed at pick-up. It is only handed back against your pick-up code.",
    ],
    conditionsDepartResume: "Bags tagged, photographed and handed back against your code. Keep valuables with you.",
    manqueDepart: "For luggage: flight number and time, number of bags and acceptance of the conditions.",
    bagagesInclus: `${BAGAGES_INCLUS} bags included · +${SUPPLEMENT_BAGAGE_MAD} MAD per extra bag`,
    ajouter: "Add",
    retirer: "Remove",
    ajoute: "Added",
    selection: (n: number) => (n > 1 ? `${n} requests` : `${n} request`),
    envoyer: "Send",
    envoi: "Sending…",
    manque: "Choose at least one day for each service.",
    recu: "Request sent",
    recuTexte: "Thank you! We will get back to you on WhatsApp to confirm.",
    autre: "Make another request",
    erreur: "Something went wrong, please try again.",
    prixNote: "Activities and services on request: we send you the price and availability on WhatsApp.",
    surDemande: "Price on request",
    pers: (n: number) => `${n} guest${n > 1 ? "s" : ""}`,
    nbJours: (n: number) => `${n} day${n > 1 ? "s" : ""}`,
  },
  es: CARTE_ES,
  de: CARTE_DE,
  it: CARTE_IT,
  pt: CARTE_PT,
};
type Textes = (typeof T)["fr"];

const CRENEAUX_RAPIDES: { h: string; fr: string; en: string }[] = [
  { h: "09:00", fr: "Matin", en: "Morning" },
  { h: "12:30", fr: "Midi", en: "Noon" },
  { h: "15:00", fr: "Après-midi", en: "Afternoon" },
  { h: "20:00", fr: "Soir", en: "Evening" },
];

// « Pour votre arrivée » : une icône (pas de photo) et une phrase courte par prestation, pour qu'on
// s'y retrouve d'un coup d'œil (Kamel, 2026-12-07 : « je préfère des icônes, plus fluide, plus clair »).
const ARRIVEE: Record<string, { icone: typeof Plane; court: { fr: string; en: string } }> = {
  "transfert-aeroport": { icone: Plane, court: { fr: "Accueil à l'aéroport et trajet direct jusqu'à la villa.", en: "Welcome at the airport and a direct ride to the villa." } },
  "bagages-aeroport": { icone: Luggage, court: { fr: "Nous récupérons vos bagages et les livrons à la villa. Photo à l'arrivée.", en: "We collect your luggage and deliver it to the villa. Photo on arrival." } },
  "bagages-bureau": { icone: ShieldCheck, court: { fr: "Gardés dans un bureau sécurisé près de l'aéroport, puis ramenés à la villa.", en: "Kept in a secure office near the airport, then brought to the villa." } },
  "bagages-depart-bureau": { icone: ShieldCheck, court: { fr: "Pris à la villa, vous les récupérez au bureau à 2 min de l'aéroport.", en: "Collected at the villa, picked up at our office 2 min from the airport." } },
  "bagages-depart-terminal": { icone: Luggage, court: { fr: "Pris à la villa, remis au terminal avant votre vol.", en: "Collected at the villa, handed to you at the terminal." } },
  "piscine-chauffee": { icone: Waves, court: { fr: "Pompe à chaleur activée pour tout le séjour, lancée 72 h avant votre arrivée.", en: "Heat pump on for the whole stay, started 72 h before you arrive." } },
};

// Une icône par prestation (champ `icone` du catalogue), à la place des photos.
const ICONES: Record<string, typeof Plane> = {
  basket: ShoppingBasket, bike: Bike, cake: Cake, calendar: CalendarCheck, camera: Camera, car: Car, chef: ChefHat, clipboard: ClipboardList, coffee: Coffee, compass: Compass, flame: Flame,
  flower: Flower2, footprints: Footprints, gift: Gift, hand: Hand, heart: Heart, horse: Compass, landmark: Landmark, map: MapIcone, mountain: Mountain, music: Music, palette: Palette, party: PartyPopper,
  plane: Plane, scissors: Scissors, spa: Droplets, sparkles: Sparkles, sunrise: Sunrise, tent: Tent, utensils: Utensils, waves: Waves, wind: Wind, wine: Wine,
};


// Icônes minimalistes des catégories du catalogue, choisies d'après le nom (le catalogue est libre :
// une catégorie nouvelle retombe sur l'étincelle).
function iconeCategorie(nom: string): typeof Plane {
  const n = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/agafay|desert|camp/.test(n)) return Tent;
  if (/atelier/.test(n)) return Palette;
  if (/voiture|location/.test(n)) return Car;
  if (/massage|hammam|spa|bien-etre/.test(n)) return Droplets;
  if (/montgolfi/.test(n)) return Sunrise;
  if (/parapente/.test(n)) return Wind;
  if (/quad|buggy|dromadaire/.test(n)) return Bike;
  if (/transfert|chauffeur|aeroport/.test(n)) return Plane;
  if (/equitation|cheval/.test(n)) return Footprints;
  return Sparkles;
}
const CATEGORIES_EN: Record<string, string> = {
  Agafay: "Agafay desert", Ateliers: "Workshops", "Location de voiture": "Car rental", "Massage & hammam": "Massage & hammam", "Montgolfière": "Hot air balloon",
  Parapente: "Paragliding", "Quad, buggy & dromadaire": "Quad, buggy & camel", Transferts: "Transfers", "Équitation": "Horse riding", Autres: "Other",
};
const TXT_EXTRAS: Record<Langue, { onglet: string; intro: string; retour: string }> = {
  fr: { onglet: "Extras", intro: "Choisissez une catégorie, puis la prestation, le jour et l'heure. Nous confirmons chaque demande.", retour: "Toutes les catégories" },
  en: { onglet: "Extras", intro: "Pick a category, then the activity, day and time. We confirm every request.", retour: "All categories" },
  de: { onglet: "Extras", intro: "Wählen Sie eine Kategorie, dann Aktivität, Tag und Uhrzeit. Wir bestätigen jede Anfrage.", retour: "Alle Kategorien" },
  es: { onglet: "Extras", intro: "Elija una categoría, luego la actividad, el día y la hora. Confirmamos cada solicitud.", retour: "Todas las categorías" },
  it: { onglet: "Extra", intro: "Scegliete una categoria, poi l'attività, il giorno e l'orario. Confermiamo ogni richiesta.", retour: "Tutte le categorie" },
  pt: { onglet: "Extras", intro: "Escolha uma categoria, depois a atividade, o dia e a hora. Confirmamos cada pedido.", retour: "Todas as categorias" },
};

function joursDuSejour(arrivee: string, depart: string): string[] {
  const jours: string[] = [];
  const fin = Date.parse(`${depart}T00:00:00Z`);
  for (let t = Date.parse(`${arrivee}T00:00:00Z`); t <= fin && jours.length < 31; t += 86400000) jours.push(new Date(t).toISOString().slice(0, 10));
  return jours;
}

const jourCourtFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
function jourCourt(iso: string, langue: Langue): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(LOCALE[langue], { weekday: "short", day: "numeric", timeZone: "UTC" });
}


export function CarteVoyageur({
  reservationId,
  arrivee,
  depart,
  personnesParDefaut,
  demandes,
  langue,
  cuisiniereIncluse,
  petitDejOffert = false,
  typeVilla,
  ouvrirDepart = false,
  appartement = false,
  catalogueExtras = [],
}: {
  reservationId: string;
  arrivee: string;
  depart: string;
  personnesParDefaut: number;
  demandes: DemandeExistante[];
  langue: Langue;
  cuisiniereIncluse: boolean;
  petitDejOffert?: boolean;
  typeVilla: TypeVillaCuisine;
  // Arrivée depuis la proposition « votre vol est plus tard ? » : la rubrique départ est dépliée.
  ouvrirDepart?: boolean;
  // Appartement : ni cuisinière ni piscine chauffée, et on ne parle pas de « villa ».
  appartement?: boolean;
  // Extras du catalogue commun (/extras/catalogue), sans prix : nom et catégorie seulement.
  catalogueExtras?: ExtraVoyageur[];
}) {
  const t = pourLogement(T[langue], appartement, langue);
  const txt = (s: string | undefined) => (s && appartement ? texteAppartement(s, langue) : s);
  const jours = useMemo(() => joursDuSejour(arrivee, depart), [arrivee, depart]);
  const [choix, setChoix] = useState<Record<string, Choix>>({});
  const [cuisine, setCuisine] = useState<CommandeCuisine | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null); // prestation dépliée
  // Deux volets seulement : la bagagerie et la cuisinière.
  const [volet, setVolet] = useState<"bagages" | "cuisine" | "extras">(ouvrirDepart || catalogueExtras.length === 0 ? "bagages" : "extras");
  const [categorieExtras, setCategorieExtras] = useState<string | null>(null);
  const tx = TXT_EXTRAS[langue];
  const tt = TARIFS_TEXTES[langue];
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const [enCours, startTransition] = useTransition();

  // Les choix en cours restent enregistrés sur cet appareil (Kamel, 2026-12-18 : « quand le client choisit
  // ça reste enregistré ») : fermer la page ou recharger ne les efface pas. Envoyés, ils deviennent des
  // demandes de la réservation (« Mes demandes »).
  const cleBrouillon = `extras-brouillon-${reservationId}`;
  const [brouillonLu, setBrouillonLu] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const brut = JSON.parse(localStorage.getItem(cleBrouillon) ?? "{}") as Record<string, Choix>;
        const valides: Record<string, Choix> = {};
        for (const [k, c] of Object.entries(brut)) {
          const connu = k.startsWith("extra-") ? catalogueExtras.some((e) => e.key === k) : SERVICE_PAR_CLE.has(k);
          if (connu && c && Array.isArray(c.jours)) valides[k] = { ...c, jours: c.jours.filter((j) => jours.includes(j)) };
        }
        if (Object.keys(valides).length > 0) setChoix((actuel) => ({ ...valides, ...actuel }));
      } catch {
        /* brouillon illisible : on repart de zéro */
      }
      setBrouillonLu(true);
    }, 0);
    return () => clearTimeout(id);
  }, [cleBrouillon, catalogueExtras, jours]);
  useEffect(() => {
    if (!brouillonLu) return;
    try {
      if (Object.keys(choix).length > 0) localStorage.setItem(cleBrouillon, JSON.stringify(choix));
      else localStorage.removeItem(cleBrouillon);
    } catch {
      /* stockage indisponible (navigation privée) : pas de brouillon, rien de bloquant */
    }
  }, [choix, brouillonLu, cleBrouillon]);

  function ouvrir(key: string) {
    if (ouvert !== key) suivre(reservationId, "service", key, langue);
    setOuvert((o) => (o === key ? null : key));
    // Bagages au départ : le dernier jour à 11h (heure du check-out), modifiable.
    const depart = SERVICES_BAGAGES_DEPART.has(key);
    const vide = choixVide(depart ? [jours[jours.length - 1]] : jours.length === 1 || key === "piscine-chauffee" ? [jours[0]] : [], personnesParDefaut);
    // Piscine chauffée : tout le séjour, un seul choix (pas de jours ni d'heure à donner).
    setChoix((c) => (c[key] ? c : { ...c, [key]: key === "piscine-chauffee" ? { ...vide, heure: HEURE_FLEXIBLE } : depart && CRENEAUX.includes("11:00") ? { ...vide, heure: "11:00" } : vide }));
  }
  function retirer(key: string) {
    setChoix((c) => {
      const n = { ...c };
      delete n[key];
      return n;
    });
    setOuvert((o) => (o === key ? null : o));
  }
  function maj(key: string, patch: Partial<Choix>) {
    setChoix((c) => ({ ...c, [key]: { ...c[key], ...patch } }));
  }
  function basculerJour(key: string, jour: string) {
    maj(key, { jours: [jour] });
  }

  // Demandes prêtes (au moins un jour et une heure) + la commande cuisinière (une ligne par jour).
  const pretes = Object.entries(choix).filter(([k, c]) => choixPret(k, c));
  const nbDemandes = pretes.length + (cuisine ? lignesCommande(cuisine, petitDejOffert).length : 0);
  const nbSelection = Object.keys(choix).length + (cuisine ? 1 : 0);
  const nbExtrasChoisis = Object.keys(choix).filter((k) => k.startsWith("extra-")).length;
  const nbBagagesChoisis = Object.keys(choix).length - nbExtrasChoisis;
  // Activités, expériences, conciergerie, événements : sans prix affiché (Kamel, 2026-12-05 : « mets
  // juste les titres avec la description [...] ça nous contactera directement ») — seul le total de
  // la cuisinière est chiffré.
  const montants = [
    ...(cuisine && !cuisiniereIncluse ? Array<number>(joursFactures(cuisine, petitDejOffert)).fill(TARIF_CUISINIERE_JOUR_MAD) : []),
    ...(cuisine ? montantsFormules(cuisine, petitDejOffert) : []),
    ...Object.entries(choix).map(([k, c]) => (SERVICES_BAGAGES.has(k) ? prixBagagesMad(k, nbBagages(c)) : PRIX_AFFICHES.has(k) ? (TARIFS[k]?.mad ?? 0) : 0)),
  ];
  const total = montants.reduce((s, m) => s + m, 0);
  const totalEur = montants.reduce((s, m) => s + eurDepuisMad(m), 0);

  function envoyer() {
    const incomplets = Object.entries(choix).filter(([k, c]) => !choixPret(k, c));
    if (incomplets.length > 0) {
      setErreur(SERVICES_BAGAGES_DEPART.has(incomplets[0][0]) ? t.manqueDepart : SERVICES_BAGAGES.has(incomplets[0][0]) ? t.manqueBagages : t.manque);
      setOuvert(incomplets[0][0]);
      setVolet(incomplets[0][0].startsWith("extra-") ? "extras" : "bagages");
      setTimeout(() => document.getElementById(`presta-${incomplets[0][0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
      return;
    }
    setErreur(null);
    startTransition(async () => {
      try {
        const lignes = [
          ...(cuisine ? lignesCommande(cuisine, petitDejOffert) : []),
          ...pretes.map(([serviceKey, c]) => ({ serviceKey, jour: c.jours[0], heure: c.heure, nbPersonnes: c.nb, note: SERVICES_BAGAGES.has(serviceKey) ? noteBagages(c, langue) : serviceKey === "piscine-chauffee" ? [TXT_ANNULATION.fr.piscineNote(jourCourtFr(jours[0]), jourCourtFr(jours[jours.length - 1])), c.note.trim()].filter(Boolean).join(" · ") : c.note, ...(SERVICES_BAGAGES.has(serviceKey) ? { nbBagages: nbBagages(c) } : {}) })),
        ];
        const res = await envoyerDemandesServices(reservationId, lignes);
        if (!res.ok) {
          setErreur(res.erreur);
          return;
        }
        for (const l of lignes) suivre(reservationId, "demande", l.serviceKey, langue);
        setEnvoye(true);
        setChoix({});
        setCuisine(null);
        setOuvert(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        setErreur(t.erreur);
      }
    });
  }

  const categoriesAutres = CATEGORIES_SERVICES.filter((c) => c.key !== "villa" && c.key !== "arrivee" && c.key !== "depart");

  const sectionCategorie = (cat: (typeof CATEGORIES_SERVICES)[number]) => {
    const services = SERVICES.filter((s) => s.categorie === cat.key && !(appartement && s.key === "piscine-chauffee") && (AUTRES_SERVICES_VISIBLES || SERVICES_BAGAGES.has(s.key)));
    return (
      <section key={cat.key} className="mx-5 mt-7">
        <h2 className="text-[1.0625rem] font-semibold tracking-tight">{cat.key === "arrivee" ? tt.aLArrivee : cat.key === "depart" ? tt.auDepart : tr(cat, langue)}</h2>
        <ul className="mt-3 space-y-3">
          {services.map((s) => {
            const sel = Boolean(choix[s.key]);
            const estOuvert = ouvert === s.key;
            const Icone = ARRIVEE[s.key]?.icone ?? ICONES[s.icone] ?? Sparkles;
            return (
              <li key={s.key} id={`presta-${s.key}`} className={cn("scroll-mt-32 overflow-hidden rounded-2xl border bg-white", sel ? "border-neutral-900 ring-1 ring-neutral-900" : "border-neutral-200 shadow-sm")}>
                <button type="button" onClick={() => ouvrir(s.key)} aria-expanded={sel && estOuvert} className="block w-full p-4 text-left active:bg-neutral-50">
                  <span className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100">
                      <Icone className="h-5 w-5" strokeWidth={1.6} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.9375rem] font-semibold leading-snug">{txt(tr(s, langue))}</span>
                      <span className="mt-0.5 block text-[0.8125rem] leading-snug text-neutral-500">{txt(ARRIVEE[s.key] ? tr(ARRIVEE[s.key].court, langue) : DESCRIPTIONS[s.key] ? tr(DESCRIPTIONS[s.key], langue) : undefined)}</span>
                    </span>
                  </span>
                  <span className="mt-3 flex items-center justify-between gap-3 border-t border-neutral-100 pt-3">
                    {PRIX_AFFICHES.has(s.key) && TARIFS[s.key] ? <Prix mad={TARIFS[s.key].mad} /> : <span />}
                    <span className={cn("inline-flex h-10 min-w-28 items-center justify-center gap-1.5 rounded-full px-4 text-[0.8125rem] font-semibold", sel ? "bg-neutral-900 text-white" : "border border-neutral-900")}>
                      {sel ? <Check className="h-4 w-4" /> : null}
                      {sel ? tt.choisi : tt.choisir}
                    </span>
                  </span>
                </button>
                {sel && estOuvert ? (
                  <ChoixPanneau serviceKey={s.key} choix={choix[s.key]} jours={jours} langue={langue} t={t} onJour={(j) => basculerJour(s.key, j)} onHeure={(h) => maj(s.key, { heure: h })} onNb={(n) => maj(s.key, { nb: n })} onNote={(n) => maj(s.key, { note: n })} onPatch={(p) => maj(s.key, p)} onRetirer={() => retirer(s.key)} onValider={() => setOuvert(null)} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
  const sectionExtras = () => {
    const categories = [...new Set(catalogueExtras.map((e) => e.categorie))];
    const nomCategorie = (c: string) => (langue === "fr" ? c : (CATEGORIES_EN[c] ?? c));
    const choisis = (c: string) => catalogueExtras.filter((e) => e.categorie === c && choix[e.key]).length;
    if (categorieExtras === null || !categories.includes(categorieExtras)) {
      return (
        <section className="mx-5 mt-2">
          <p className="rounded-xl bg-neutral-100 px-4 py-3 text-[0.8125rem] leading-snug text-neutral-700">{tx.intro}</p>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {categories.map((c) => {
              const Icone = iconeCategorie(c);
              const n = choisis(c);
              return (
                <li key={c}>
                  <button type="button" onClick={() => { suivre(reservationId, "volet", `extras-${c}`, langue); setCategorieExtras(c); }} className="relative flex h-full min-h-28 w-full flex-col items-center justify-center gap-2.5 rounded-2xl border border-neutral-200 bg-white px-3 py-5 text-center shadow-sm active:bg-neutral-50">
                    <Icone className="h-7 w-7 text-neutral-900" strokeWidth={1.3} />
                    <span className="text-[0.8125rem] font-semibold leading-snug">{nomCategorie(c)}</span>
                    {n > 0 ? <span className="absolute right-2.5 top-2.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-900 px-1 text-[0.6875rem] font-bold text-white">{n}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      );
    }
    const Icone = iconeCategorie(categorieExtras);
    const prestations = catalogueExtras.filter((e) => e.categorie === categorieExtras);
    return (
      <section className="mx-5 mt-2">
        <button type="button" onClick={() => { setCategorieExtras(null); setOuvert(null); }} className="inline-flex h-10 items-center gap-1.5 text-[0.8125rem] font-medium text-neutral-600">
          <ChevronDown className="h-4 w-4 rotate-90" />
          {tx.retour}
        </button>
        <h2 className="mt-1 flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
          <Icone className="h-5 w-5" strokeWidth={1.4} />
          {nomCategorie(categorieExtras)}
        </h2>
        <ul className="mt-3 space-y-3">
          {prestations.map((e) => {
            const sel = Boolean(choix[e.key]);
            const estOuvert = ouvert === e.key;
            return (
              <li key={e.key} id={`presta-${e.key}`} className={cn("scroll-mt-32 overflow-hidden rounded-2xl border bg-white", sel ? "border-neutral-900 ring-1 ring-neutral-900" : "border-neutral-200 shadow-sm")}>
                <button type="button" onClick={() => ouvrir(e.key)} aria-expanded={sel && estOuvert} className="flex w-full items-center justify-between gap-3 p-4 text-left active:bg-neutral-50">
                  <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold leading-snug">{e.nom}</span>
                  <span className={cn("inline-flex h-10 min-w-28 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[0.8125rem] font-semibold", sel ? "bg-neutral-900 text-white" : "border border-neutral-900")}>
                    {sel ? <Check className="h-4 w-4" /> : null}
                    {sel ? tt.choisi : tt.choisir}
                  </span>
                </button>
                {sel && estOuvert ? (
                  <ChoixPanneau serviceKey={e.key} choix={choix[e.key]} jours={jours} langue={langue} t={t} onJour={(j) => basculerJour(e.key, j)} onHeure={(h) => maj(e.key, { heure: h })} onNb={(n) => maj(e.key, { nb: n })} onNote={(n) => maj(e.key, { note: n })} onPatch={(p) => maj(e.key, p)} onRetirer={() => retirer(e.key)} onValider={() => setOuvert(null)} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
  const groupes = ouvrirDepart ? ["depart", "arrivee"] : ["arrivee", "depart"];

  return (
    <div className={cn("pb-6", nbSelection > 0 && "pb-44")}>
      <div className="px-6 pb-5 pt-8 text-center">
        <h1 className="text-3xl font-semibold tracking-tight leading-none tracking-tight">{tt.titre}</h1>
        <p className="mx-auto mt-3 max-w-[20rem] text-[0.875rem] leading-relaxed text-neutral-600">{t.intro}</p>
      </div>

      {envoye ? (
        <div className="mx-6 mb-5 border border-neutral-900 p-5 text-center">
          <p className="text-xl font-semibold tracking-tight">{t.recu}</p>
          <p className="mt-2 text-sm text-neutral-600">{t.recuTexte}</p>
          <button type="button" onClick={() => setEnvoye(false)} className="mt-4 text-xs font-medium uppercase tracking-[0.18em] underline underline-offset-4">
            {t.autre}
          </button>
        </div>
      ) : null}

      {demandes.length > 0 ? <MesDemandes reservationId={reservationId} demandes={demandes} jours={jours} langue={langue} t={t} appartement={appartement} extras={catalogueExtras} /> : null}

      {appartement ? null : (
        <div role="tablist" className="mx-5 grid grid-cols-3 gap-1 rounded-2xl bg-neutral-100 p-1">
          {([["extras", tx.onglet, Sparkles, nbExtrasChoisis], ["bagages", tt.bagagerie, Luggage, nbBagagesChoisis], ["cuisine", tt.cuisine, ChefHat, cuisine ? 1 : 0]] as const).map(([cle, libelle, Icone, nb]) => (
            <button key={cle} type="button" role="tab" aria-selected={volet === cle} onClick={() => { suivre(reservationId, "volet", cle, langue); setVolet(cle); }} className={cn("flex h-12 items-center justify-center gap-1.5 rounded-xl text-[0.8125rem] font-semibold", volet === cle ? "bg-white shadow-sm" : "text-neutral-500")}>
              <Icone className="h-4 w-4" />
              {libelle}
              {nb > 0 ? <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-900 px-1 text-[0.6875rem] font-bold text-white">{nb}</span> : null}
            </button>
          ))}
        </div>
      )}

      <div className={cn(volet !== "bagages" && !appartement && "hidden")}>
        <p className="mx-5 mt-4 rounded-xl bg-neutral-100 px-4 py-3 text-[0.8125rem] leading-snug text-neutral-700">{tt.regle}</p>
        {groupes.map((g) => sectionCategorie(CATEGORIES_SERVICES.find((c) => c.key === g)!))}
      </div>

      {/* La cuisinière : masquée plutôt que démontée, pour garder la saisie en cours. */}
      {appartement ? null : (
        <div className={cn("mt-4", volet !== "cuisine" && "hidden")}>
          <CarteCuisiniere jours={jours} langue={langue} nbDefaut={personnesParDefaut} inclus={cuisiniereIncluse} petitDejOffert={petitDejOffert} typeVilla={typeVilla} commande={cuisine} onChange={setCuisine} />
        </div>
      )}

      {/* Extras du catalogue : icônes par catégorie, puis les prestations. Masqué plutôt que démonté. */}
      <div className={cn("mt-4", volet !== "extras" && !appartement && "hidden", appartement && catalogueExtras.length === 0 && "hidden")}>
        {catalogueExtras.length > 0 ? sectionExtras() : null}
      </div>

      {/* Autres catégories */}
      {AUTRES_SERVICES_VISIBLES ? (
        <>
          {categoriesAutres.map((cat) => sectionCategorie(cat))}
          <p className="px-6 pt-6 text-center text-xs text-neutral-500">{t.prixNote}</p>
        </>
      ) : null}

      {nbSelection > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto max-w-xl">
            {erreur ? <p className="bg-red-700 px-4 py-2 text-center text-sm text-white">{erreur}</p> : null}
            <div className="rounded-t-3xl bg-neutral-900 px-5 pb-3 pt-4 text-white">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[0.75rem] text-neutral-400">{tt.total} · {t.selection(Math.max(nbDemandes, nbSelection))}</p>
                  {total > 0 ? <Prix mad={total} eur={totalEur} clair /> : <p className="text-lg font-semibold">{cuisine && cuisiniereIncluse ? tt.inclus : cuisine && petitDejOffert ? TXT_PETIT_DEJ_OFFERT[langue].offert : "—"}</p>}
                </div>
                <button type="button" onClick={envoyer} disabled={enCours} className="h-12 shrink-0 rounded-full bg-white px-5 text-[0.875rem] font-semibold text-neutral-900 disabled:opacity-60">
                  {enCours ? t.envoi : tt.envoyer}
                </button>
              </div>
              <p className="mt-2 text-center text-[0.6875rem] leading-snug text-neutral-400">{tt.rienMaintenant}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function LienBureau({ libelle }: { libelle: string }) {
  return (
    <a href={BUREAU_BAGAGES_MAPS} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-neutral-900 bg-white py-3 text-[0.8125rem] font-semibold">
      <MapIcone className="h-4 w-4" /> {libelle}
    </a>
  );
}

function ChoixPanneau({
  serviceKey,
  choix,
  jours,
  langue,
  t,
  onJour,
  onHeure,
  onNb,
  onNote,
  onPatch,
  onRetirer,
  onValider,
}: {
  serviceKey: string;
  choix: Choix;
  jours: string[];
  langue: Langue;
  t: Textes;
  onJour: (j: string) => void;
  onHeure: (h: string) => void;
  onNb: (n: number) => void;
  onNote: (n: string) => void;
  onPatch: (p: Partial<Choix>) => void;
  onRetirer: () => void;
  onValider: () => void;
}) {
  const [autreHeure, setAutreHeure] = useState(false);
  const pret = choixPret(serviceKey, choix);
  const bagages = SERVICES_BAGAGES.has(serviceKey);
  const auDepart = SERVICES_BAGAGES_DEPART.has(serviceKey);
  const sejourEntier = serviceKey === "piscine-chauffee";
  const ta = TXT_ANNULATION[langue];
  return (
    <div className="space-y-4 border-t border-neutral-200 bg-neutral-50 px-4 py-4">
      <div className="-mb-2 flex justify-end">
        <button type="button" onClick={onRetirer} className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-neutral-500 underline underline-offset-4">
          <X className="h-3.5 w-3.5" /> {t.retirer}
        </button>
      </div>

      {sejourEntier ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-3 text-[0.8125rem] leading-snug text-neutral-700">
          <p className="font-medium text-neutral-900">{ta.piscineSejour(jourCourtFr(jours[0]), jourCourtFr(jours[jours.length - 1]))}</p>
          <p className="mt-2 text-neutral-600">{ta.piscineRegle}</p>
        </div>
      ) : null}

      {sejourEntier ? null : (
      <div>
        <div className="flex items-center justify-between">
          <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.jour}</p>
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {jours.map((j) => {
            const sel = choix.jours.includes(j);
            return (
              <button key={j} type="button" onClick={() => onJour(j)} className={cn("h-9 shrink-0 rounded-full border px-3.5 text-xs capitalize", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                {jourCourt(j, langue)}
              </button>
            );
          })}
        </div>
      </div>
      )}

      {sejourEntier ? null : (
        <div>
          <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{auDepart ? t.heurePrise : t.heure}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {auDepart && choix.heure === "11:00" && !autreHeure ? <span className="inline-flex h-9 items-center rounded-full border border-neutral-900 bg-neutral-900 px-3.5 text-xs text-white">11:00</span> : null}
            {CRENEAUX_RAPIDES.map((c) => (
              <button key={c.h} type="button" onClick={() => { onHeure(c.h); setAutreHeure(false); }} className={cn("h-9 rounded-full border px-3.5 text-xs", choix.heure === c.h && !autreHeure ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                {tr(c, langue)} · {c.h}
              </button>
            ))}
            <button type="button" onClick={() => { onHeure(HEURE_FLEXIBLE); setAutreHeure(false); }} className={cn("h-9 rounded-full border px-3.5 text-xs", choix.heure === HEURE_FLEXIBLE ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
              {t.flexible}
            </button>
            {autreHeure ? (
              <select value={CRENEAUX.includes(choix.heure) ? choix.heure : ""} onChange={(e) => onHeure(e.target.value)} className="h-9 rounded-full border border-neutral-900 bg-white px-2 text-xs">
                <option value="">--:--</option>
                {CRENEAUX.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            ) : (
              <button type="button" onClick={() => setAutreHeure(true)} className="h-9 rounded-full border border-neutral-300 bg-white px-3 text-xs">
                …
              </button>
            )}
          </div>
        </div>
      )}

      {bagages ? (
        <div className="space-y-4">
          {serviceKey === "bagages-depart-bureau" ? <LienBureau libelle={t.voirBureau} /> : null}
          <div className="flex items-center justify-between rounded-2xl bg-neutral-900 px-4 py-3 text-white">
            <span className="text-[0.875rem] font-semibold">{TARIFS_TEXTES[langue].total}</span>
            <Prix mad={prixBagagesMad(serviceKey, nbBagages(choix))} droite clair />
          </div>
          <div className="relative">
            <Plane className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input value={choix.vol} onChange={(e) => onPatch({ vol: e.target.value.toUpperCase() })} maxLength={20} placeholder={t.vol} className="h-11 w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-3 text-sm placeholder:text-neutral-400" />
          </div>
          {auDepart ? (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-sm">
              {t.heureVol}
              <input type="time" value={choix.heureVol} onChange={(e) => onPatch({ heureVol: e.target.value })} className="h-8 bg-white text-base text-neutral-900" />
            </label>
          ) : null}
          <div>
            <p className="text-[0.75rem] leading-snug text-neutral-500">{t.tailleNote}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {([["petits", t.taillePetit, Backpack, "h-5 w-5"], ["moyens", t.tailleMoyen, Luggage, "h-6 w-6"], ["grands", t.tailleGrand, Luggage, "h-8 w-8"]] as const).map(([champ, libelle, Icone, taille]) => (
                <div key={champ} className={cn("flex flex-col items-center rounded-2xl border px-2 py-3 transition-colors", choix[champ] > 0 ? "border-neutral-900 bg-white" : "border-neutral-200 bg-white")}>
                  <span className="flex h-9 items-center"><Icone className={taille} strokeWidth={1.5} /></span>
                  <span className="mt-1 text-[0.75rem] font-medium">{libelle}</span>
                  <span className="mt-2 inline-flex items-center gap-1">
                    <button type="button" onClick={() => onPatch({ [champ]: Math.max(0, choix[champ] - 1) })} className="flex h-8 w-8 items-center justify-center rounded-full border border-neutral-300" aria-label="-">
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center text-base font-semibold tabular-nums">{choix[champ]}</span>
                    <button type="button" onClick={() => onPatch({ [champ]: Math.min(20, choix[champ] + 1) })} className="flex h-8 w-8 items-center justify-center rounded-full border border-neutral-900 bg-neutral-900 text-white" aria-label="+">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.6} />
              <p className="text-[0.8125rem] leading-snug text-neutral-700">{auDepart ? t.conditionsDepartResume : t.conditionsResume}</p>
            </div>
            <details className="mt-2 pl-8">
              <summary className="cursor-pointer text-[0.75rem] font-medium underline underline-offset-4">{t.conditionsLire}</summary>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[0.8125rem] leading-snug text-neutral-600">
                {(auDepart ? t.conditionsDepart : t.conditions).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </details>
            <label className={cn("mt-3 flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[0.8125rem] font-medium", choix.accepte ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300")}>
              <input type="checkbox" checked={choix.accepte} onChange={(e) => onPatch({ accepte: e.target.checked })} className="h-4 w-4 accent-white" />
              {t.conditionsAccepte}
            </label>
          </div>
        </div>
      ) : null}

      {sejourEntier ? null : (
      <div className="flex items-center justify-between">
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.personnes}</p>
        <div className="inline-flex items-center rounded-full border border-neutral-300 bg-white">
          <button type="button" onClick={() => onNb(Math.max(1, choix.nb - 1))} className="flex h-9 w-9 items-center justify-center" aria-label="-">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-8 text-center text-sm tabular-nums">{choix.nb}</span>
          <button type="button" onClick={() => onNb(Math.min(30, choix.nb + 1))} className="flex h-9 w-9 items-center justify-center" aria-label="+">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      )}

      <input value={choix.note} onChange={(e) => onNote(e.target.value)} maxLength={300} placeholder={t.note} className="h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm placeholder:text-neutral-400" />

      <button type="button" onClick={onValider} disabled={!pret} className="h-12 w-full rounded-2xl bg-neutral-900 text-[0.75rem] font-semibold uppercase tracking-[0.16em] text-white transition-opacity disabled:opacity-30">
        {t.ajouter}
      </button>
    </div>
  );
}

// Mes demandes : chaque ligne se modifie (jour, heure, personnes) ou s'annule directement depuis
// l'espace tant qu'elle n'est pas terminée ; une demande confirmée modifiée repasse en attente.
function MesDemandes({ reservationId, demandes, jours, langue, t, appartement, extras }: { reservationId: string; demandes: DemandeExistante[]; jours: string[]; langue: Langue; t: Textes; appartement: boolean; extras: ExtraVoyageur[] }) {
  const txt = (s: string) => (appartement ? texteAppartement(s, langue) : s);
  const router = useRouter();
  const [edition, setEdition] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState<{ jour: string; heure: string; nb: number }>({ jour: "", heure: HEURE_FLEXIBLE, nb: 1 });
  const [info, setInfo] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();

  function ouvrirEdition(d: DemandeExistante) {
    setEdition(d.id);
    setBrouillon({ jour: d.jour, heure: d.heure, nb: d.nbPersonnes });
    setInfo(null);
  }
  function enregistrer(d: DemandeExistante) {
    startTransition(async () => {
      const r = await modifierDemandeVoyageur(reservationId, d.id, { jour: brouillon.jour, heure: brouillon.heure, nbPersonnes: brouillon.nb });
      if (!r.ok) return setInfo(r.erreur);
      setEdition(null);
      setInfo(r.nb > 0 ? t.modifiee : null);
      router.refresh();
    });
  }
  function annuler(d: DemandeExistante) {
    if (!window.confirm(t.annulerConfirm)) return;
    startTransition(async () => {
      const r = await annulerDemandeVoyageur(reservationId, d.id);
      if (!r.ok) return setInfo(r.erreur);
      setEdition(null);
      setInfo(t.annulee);
      router.refresh();
    });
  }

  return (
    <details open className="group mx-6 mb-5 border border-neutral-200">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium uppercase tracking-[0.18em]">
        <span>
          {t.mesDemandes} ({demandes.length})
        </span>
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      {info ? <p className="border-t border-neutral-200 bg-neutral-50 px-4 py-2 text-xs text-neutral-700">{info}</p> : null}
      <ul className="divide-y divide-neutral-200 border-t border-neutral-200 text-sm">
        {demandes.map((d) => {
          const sv = SERVICE_PAR_CLE.get(d.serviceKey);
          const verrou = Boolean(d.verrouillee);
          const modifiable = (d.statut === "demandee" || d.statut === "confirmee") && !verrou;
          const enEdition = edition === d.id;
          return (
            <li key={d.id} className="px-4 py-2.5">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-medium">{sv ? txt(tr(sv, langue)) : (extras.find((e) => e.key === d.serviceKey)?.nom ?? d.serviceKey)}</span>
                  <span className="block text-xs text-neutral-500">
                    {jourCourt(d.jour, langue)} · {d.heure === HEURE_FLEXIBLE ? t.flexible : d.heure} · {t.pers(d.nbPersonnes)}
                  </span>
                </span>
                <span className={cn("shrink-0 text-[0.625rem] font-semibold uppercase tracking-[0.14em]", d.statut === "confirmee" ? "text-emerald-700" : d.statut === "refusee" ? "text-red-700" : "text-neutral-500")}>{t.statuts[d.statut]}</span>
              </div>
              {SERVICES_CONSIGNE.has(d.serviceKey) && d.statut !== "refusee" ? (
                <p className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-neutral-900 px-3 py-2 text-xs">
                  <span>
                    {t.codeRetrait} <strong className="ml-1 text-base tabular-nums tracking-[0.2em]">{codeRetrait(d.id)}</strong>
                  </span>
                  {d.bagageEtape ? <span className="font-semibold text-emerald-700">{d.bagageEtape === "rendu" ? t.remis : t.auBureau}</span> : null}
                </p>
              ) : null}
              {d.serviceKey === "bagages-depart-bureau" && d.statut !== "refusee" && d.bagageEtape !== "rendu" ? <LienBureau libelle={t.voirBureau} /> : null}
              {d.photoUrl ? (
                <a href={d.photoUrl} target="_blank" rel="noopener noreferrer" className="mt-2 block">
                  <span className="block text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-neutral-500">{t.photoBagages}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.photoUrl} alt={t.photoBagages} loading="lazy" className="mt-1 max-h-56 w-full border border-neutral-200 object-cover" />
                </a>
              ) : null}
              {verrou && (d.statut === "demandee" || d.statut === "confirmee") ? <p className="mt-1.5 text-[0.75rem] leading-snug text-neutral-500">{TXT_ANNULATION[langue].verrou}</p> : null}
              {modifiable ? (
                <div className="mt-1.5 flex gap-3 text-[0.6875rem] font-medium uppercase tracking-[0.14em]">
                  <button type="button" disabled={enCours} onClick={() => (enEdition ? setEdition(null) : ouvrirEdition(d))} className="underline underline-offset-4">
                    {enEdition ? t.fermer : t.modifier}
                  </button>
                  <button type="button" disabled={enCours} onClick={() => annuler(d)} className="text-red-700 underline underline-offset-4">
                    {t.annuler}
                  </button>
                </div>
              ) : null}
              {enEdition ? (
                <div className="mt-3 space-y-3 border border-neutral-200 bg-neutral-50 p-3">
                  <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {jours.map((j) => (
                      <button key={j} type="button" onClick={() => setBrouillon((b) => ({ ...b, jour: j }))} className={cn("h-9 shrink-0 rounded-full border px-3.5 text-xs capitalize", brouillon.jour === j ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                        {jourCourt(j, langue)}
                      </button>
                    ))}
                  </div>
                  {!d.serviceKey.startsWith("cuisiniere-") ? (
                    <div className="flex flex-wrap gap-1.5">
                      {CRENEAUX_RAPIDES.map((c) => (
                        <button key={c.h} type="button" onClick={() => setBrouillon((b) => ({ ...b, heure: c.h }))} className={cn("h-9 rounded-full border px-3.5 text-xs", brouillon.heure === c.h ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                          {tr(c, langue)} · {c.h}
                        </button>
                      ))}
                      <button type="button" onClick={() => setBrouillon((b) => ({ ...b, heure: HEURE_FLEXIBLE }))} className={cn("h-9 rounded-full border px-3.5 text-xs", brouillon.heure === HEURE_FLEXIBLE ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                        {t.flexible}
                      </button>
                      <select value={CRENEAUX.includes(brouillon.heure) && !CRENEAUX_RAPIDES.some((c) => c.h === brouillon.heure) ? brouillon.heure : ""} onChange={(e) => e.target.value && setBrouillon((b) => ({ ...b, heure: e.target.value }))} className="h-9 border border-neutral-300 bg-white px-2 text-xs">
                        <option value="">…</option>
                        {CRENEAUX.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between">
                    <span className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.personnes}</span>
                    <span className="inline-flex items-center border border-neutral-300 bg-white">
                      <button type="button" onClick={() => setBrouillon((b) => ({ ...b, nb: Math.max(1, b.nb - 1) }))} className="flex h-9 w-9 items-center justify-center" aria-label="-">
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm tabular-nums">{brouillon.nb}</span>
                      <button type="button" onClick={() => setBrouillon((b) => ({ ...b, nb: Math.min(30, b.nb + 1) }))} className="flex h-9 w-9 items-center justify-center" aria-label="+">
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>
                  <button type="button" disabled={enCours} onClick={() => enregistrer(d)} className="h-10 w-full bg-neutral-900 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-50">
                    {t.enregistrer}
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
