// Espace hébergements public (/hebergements) : règles pures, sans base ni réseau, testées dans
// hebergement-regles.test.ts. Kamel, 2026-12-23 : « un mini site dans l'app », réservation en
// direct, -20 % d'office puisqu'il n'y a ni frais Airbnb ni frais Booking.

export const REMISE_DIRECT_POURCENTAGE = 20;
export const REMISE_MAX_TOTALE_POURCENTAGE = 40; // plafond de sécurité : -20 % direct + code promo
export const NUITS_MAX = 60;

export const OPTIONS_HEBERGEMENT = [
  { id: "piscine", libelle: "Piscine" },
  { id: "piscine_privee", libelle: "Piscine privée" },
  { id: "piscine_chauffee", libelle: "Piscine chauffée" },
  { id: "climatisation", libelle: "Climatisation" },
  { id: "wifi", libelle: "Wifi" },
  { id: "hammam", libelle: "Hammam" },
  { id: "jacuzzi", libelle: "Jacuzzi" },
  { id: "spa", libelle: "Espace spa" },
  { id: "sans_vis_a_vis", libelle: "Sans vis-à-vis" },
  { id: "jardin", libelle: "Jardin" },
  { id: "terrasse", libelle: "Terrasse" },
  { id: "parking", libelle: "Parking" },
  { id: "cuisiniere", libelle: "Cuisinière" },
  { id: "salle_sport", libelle: "Salle de sport" },
  { id: "enfants", libelle: "Adapté aux enfants" },
] as const;

export type OptionId = (typeof OPTIONS_HEBERGEMENT)[number]["id"];

const IDS_OPTIONS = new Set<string>(OPTIONS_HEBERGEMENT.map((o) => o.id));

export function optionsValides(valeurs: unknown): OptionId[] {
  if (!Array.isArray(valeurs)) return [];
  return [...new Set(valeurs.filter((v): v is OptionId => typeof v === "string" && IDS_OPTIONS.has(v)))];
}

export type Hebergement = {
  id: string;
  type: "villa" | "appartement";
  nom: string;
  resume: string;
  chambres: number;
  capacite: number;
  options: OptionId[];
};

export type Filtres = {
  type?: "villa" | "appartement" | null;
  chambresMin?: number | null;
  voyageurs?: number | null;
  options?: OptionId[];
};

// Un logement correspond si toutes les options demandées sont présentes (ET, pas OU : le voyageur
// qui coche « piscine » et « hammam » veut les deux).
export function correspond(h: Hebergement, f: Filtres): boolean {
  if (f.type && h.type !== f.type) return false;
  if (f.chambresMin && h.chambres < f.chambresMin) return false;
  if (f.voyageurs && h.capacite < f.voyageurs) return false;
  for (const o of f.options ?? []) if (!h.options.includes(o)) return false;
  return true;
}

export function lireFiltres(params: Record<string, string | string[] | undefined>): Filtres {
  const un = (k: string) => (Array.isArray(params[k]) ? params[k]![0] : params[k]) as string | undefined;
  const entier = (v: string | undefined) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 && n < 100 ? n : null;
  };
  const type = un("type");
  // Cases à cocher du formulaire : ?opt=piscine&opt=hammam (ou ?options=piscine,hammam).
  const multiples = ([] as (string | undefined)[]).concat(params.opt ?? []).filter((v): v is string => typeof v === "string");
  const options = optionsValides([...multiples, ...(un("options") ? un("options")!.split(",") : [])]);
  return {
    type: type === "villa" || type === "appartement" ? type : null,
    chambresMin: entier(un("chambres")),
    voyageurs: entier(un("voyageurs")),
    options,
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function dateValide(s: string | undefined | null): s is string {
  if (!s || !DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function nuitsEntre(arrivee: string, depart: string): number {
  return Math.round((Date.parse(`${depart}T00:00:00Z`) - Date.parse(`${arrivee}T00:00:00Z`)) / 86_400_000);
}

export type VerifSejour = { ok: true; nuits: number } | { ok: false; raison: "dates" | "passe" | "trop_long" };

// `aujourdhui` : YYYY-MM-DD (heure du Maroc, voir lib/now.ts).
export function verifierSejour(arrivee: string | undefined, depart: string | undefined, aujourdhui: string): VerifSejour {
  if (!dateValide(arrivee) || !dateValide(depart)) return { ok: false, raison: "dates" };
  const nuits = nuitsEntre(arrivee, depart);
  if (nuits < 1) return { ok: false, raison: "dates" };
  if (arrivee < aujourdhui) return { ok: false, raison: "passe" };
  if (nuits > NUITS_MAX) return { ok: false, raison: "trop_long" };
  return { ok: true, nuits };
}

export type PrixAffiche = {
  plateforme: number; // prix Airbnb / Booking de référence (PriceLabs), barré à l'écran
  direct: number; // après -20 %
  promoPourcentage: number;
  promo: number; // montant retiré par le code promo
  total: number;
  economie: number;
};

// Le prix direct part du prix de la plateforme, moins 20 %. Si le logement a une fourchette de
// prix direct réglée à la main (villas.prix_direct), `directFixe` la remplace : on affiche alors
// la vraie économie, jamais un « -20 % » que le prix ne vaut pas. Le code promo s'applique sur
// le prix direct, le cumul est plafonné.
export function calculerPrix(plateforme: number, opts: { directFixe?: number | null; promoPourcentage?: number } = {}): PrixAffiche {
  const base = Math.max(0, Math.round(plateforme));
  const direct = opts.directFixe != null && opts.directFixe > 0 ? Math.round(opts.directFixe) : Math.round((base * (100 - REMISE_DIRECT_POURCENTAGE)) / 100);
  const demande = Math.max(0, Math.min(100, opts.promoPourcentage ?? 0));
  // Remise totale = écart avec la plateforme + promo : plafonnée à REMISE_MAX_TOTALE_POURCENTAGE.
  const promoBrute = Math.round((direct * demande) / 100);
  const plancher = Math.round((base * (100 - REMISE_MAX_TOTALE_POURCENTAGE)) / 100);
  const total = Math.max(direct - promoBrute, Math.min(direct, plancher));
  return { plateforme: base, direct, promoPourcentage: demande, promo: direct - total, total, economie: Math.max(0, base - total) };
}

export function pourcentageEconomie(p: PrixAffiche): number {
  return p.plateforme > 0 ? Math.round(((p.plateforme - p.direct) / p.plateforme) * 100) : 0;
}

export type DemandeSaisie = { nom: string; telephone: string; email: string; voyageurs: number; message: string };

// Coordonnées demandées au voyageur (Kamel, 2026-12-23) : nom, téléphone avec l'indicatif du pays,
// e-mail ; le message est facultatif. Le téléphone est gardé au format international (« +33… »).
export function verifierDemande(d: Partial<Record<keyof DemandeSaisie, unknown>>): { ok: true; valeur: DemandeSaisie } | { ok: false; champ: keyof DemandeSaisie } {
  const nom = String(d.nom ?? "").trim().slice(0, 120);
  const saisie = String(d.telephone ?? "").trim().slice(0, 40);
  const chiffres = saisie.replace(/\D/g, "");
  const telephone = saisie.startsWith("+") ? `+${chiffres}` : saisie.startsWith("00") ? `+${chiffres.slice(2)}` : chiffres;
  const email = String(d.email ?? "").trim().toLowerCase().slice(0, 200);
  const message = String(d.message ?? "").trim().slice(0, 1000);
  const voyageurs = Number(d.voyageurs);
  if (nom.length < 2) return { ok: false, champ: "nom" };
  if (!/^\+\d{8,15}$/.test(telephone)) return { ok: false, champ: "telephone" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, champ: "email" };
  if (!Number.isInteger(voyageurs) || voyageurs < 1 || voyageurs > 40) return { ok: false, champ: "voyageurs" };
  return { ok: true, valeur: { nom, telephone, email, voyageurs, message } };
}

// « paiement » : le voyageur est sur la page de paiement Stripe (ou l'a quittée sans payer).
export type StatutDemande = "nouvelle" | "acceptee" | "refusee" | "paiement";

export const SUIVI_DEMANDE: { id: StatutDemande; libelle: string }[] = [
  { id: "nouvelle", libelle: "En attente de l'équipe" },
  { id: "acceptee", libelle: "Acceptée" },
  { id: "refusee", libelle: "Refusée" },
  { id: "paiement", libelle: "Paiement en cours" },
];

// Libellé affiché à l'équipe, paiement en ligne compris.
export function libelleDemande(d: { statut: StatutDemande; paiement: string | null; expire: boolean; reservationId: string | null }): string {
  if (d.statut === "paiement") return d.expire ? "Paiement non terminé : à relancer" : "Paiement en cours";
  if (d.statut === "acceptee" && d.paiement === "paye") return "Payée en ligne";
  if (d.statut === "acceptee" && d.paiement === "echec_capture") return "Réservée, paiement à encaisser dans Stripe";
  if (d.statut === "acceptee" && d.paiement === "autorise" && !d.reservationId) return "Carte autorisée, réservation non créée : à vérifier";
  if (d.statut === "refusee" && d.paiement === "annule") return "Dates prises pendant le paiement : carte non débitée";
  return SUIVI_DEMANDE.find((s) => s.id === d.statut)?.libelle ?? d.statut;
}
