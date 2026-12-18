import { arrondir, codeDeviseLigne, formaterMontant, formaterTotaux, montantLigne, totauxParDevise, type LigneFacture, type TotalDevise } from "./compta-reservation-format.ts";

// Devis complet (Kamel, 2026-12-15 : « outil de création de devis plus performant, style outil de
// facturation, tarif des nuitées + extras, suivre la validation des devis »). Fonctions PURES
// (testées avec node --test), sans accès base : le calcul des totaux par devise, la validité, le
// numéro lisible et le message WhatsApp.

export type TypeLigneDevis = "nuits" | "menage" | "extra" | "libre";

export type LigneDevis = {
  type: TypeLigneDevis;
  libelle: string;
  quantite: number;
  prixUnitaire: number;
  devise: string;
};

export type StatutDevis = "brouillon" | "envoye" | "accepte" | "refuse" | "expire";

export const STATUTS_DEVIS: { id: StatutDevis; label: string }[] = [
  { id: "brouillon", label: "Brouillon" },
  { id: "envoye", label: "Envoyé" },
  { id: "accepte", label: "Accepté" },
  { id: "refuse", label: "Refusé" },
  { id: "expire", label: "Expiré" },
];

export function libelleStatutDevis(s: StatutDevis): string {
  return STATUTS_DEVIS.find((x) => x.id === s)?.label ?? s;
}

function enLigneFacture(l: LigneDevis): LigneFacture {
  return { categorie: "autre", libelle: l.libelle, quantite: l.quantite, prixUnitaire: l.prixUnitaire, devise: l.devise };
}

export type Remise = { pourcentage: number; code?: string | null };

export type TotauxDevis = {
  sousTotaux: TotalDevise[]; // avant remise, par devise
  remises: TotalDevise[]; // montants retirés (positifs), par devise
  totaux: TotalDevise[]; // à payer, par devise
};

// La remise (code de fidélité ou pourcentage libre) s'applique aux NUITÉES seulement : c'est le
// sens du code (« -10 % sur la réservation »), pas des prestations de tiers ni du ménage. Les
// devises ne sont jamais additionnées entre elles.
export function calculerTotauxDevis(lignes: LigneDevis[], deviseDevis: string, remise?: Remise | null): TotauxDevis {
  const factures = lignes.map(enLigneFacture);
  const sousTotaux = totauxParDevise(factures, deviseDevis);
  const pct = remise && remise.pourcentage > 0 ? Math.min(100, remise.pourcentage) : 0;
  const parDevise = new Map<string, number>();
  if (pct > 0) {
    for (const l of lignes) {
      if (l.type !== "nuits") continue;
      const d = codeDeviseLigne(l.devise);
      parDevise.set(d, (parDevise.get(d) ?? 0) + montantLigne(l));
    }
  }
  const remises = [...parDevise.entries()].map(([devise, base]) => ({ devise, montant: Math.round((base * pct) / 100) }));
  const totaux = sousTotaux.map((t) => ({ devise: t.devise, montant: arrondir(t.montant - (remises.find((r) => r.devise === t.devise)?.montant ?? 0)) }));
  return { sousTotaux, remises, totaux };
}

// Un devis « envoyé » ou « brouillon » dont la date de validité est passée est considéré expiré.
export function statutEffectif(statut: StatutDevis, valideJusqu: string | null, aujourdhui: string): StatutDevis {
  if ((statut === "brouillon" || statut === "envoye") && valideJusqu && valideJusqu < aujourdhui) return "expire";
  return statut;
}

// D-2026-0042 : année de création + numéro séquentiel sur 4 chiffres.
export function numeroLisible(numero: number, annee: number): string {
  return `D-${annee}-${String(numero).padStart(4, "0")}`;
}

export const STATUTS_SUIVANTS: Record<StatutDevis, StatutDevis[]> = {
  brouillon: ["envoye", "accepte", "refuse"],
  envoye: ["accepte", "refuse", "brouillon"],
  accepte: ["envoye"],
  refuse: ["envoye"],
  expire: ["envoye", "accepte", "refuse"],
};

export type DevisPourMessage = {
  numero: string;
  clientNom: string;
  villaNom: string | null;
  debut: string | null; // yyyy-MM-dd
  fin: string | null;
  nuits: number;
  lignes: LigneDevis[];
  devise: string;
  remise: Remise | null;
  valideJusqu: string | null;
  // Pour le futur client : annonce Airbnb (photos, description) et position du logement.
  lienAnnonce?: string | null;
  lienPosition?: string | null;
};

function dateLongue(iso: string, lang: "fr" | "en"): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// Message prêt à envoyer sur WhatsApp (fr/en, comme les autres modèles).
export function messageDevis(d: DevisPourMessage, lang: "fr" | "en"): string {
  const prenom = d.clientNom.trim().split(/\s+/)[0] ?? "";
  const t = calculerTotauxDevis(d.lignes, d.devise, d.remise);
  const detail = d.lignes
    .map((l) => `- ${l.libelle}${l.quantite !== 1 ? ` × ${l.quantite}` : ""} : ${formaterMontant(montantLigne(l), l.devise)}`)
    .join("\n");
  const remise = t.remises.length
    ? `${lang === "fr" ? "Remise" : "Discount"}${d.remise?.code ? ` ${d.remise.code}` : ""} (-${d.remise?.pourcentage} %) : -${formaterTotaux(t.remises, d.devise)}\n`
    : "";
  const total = formaterTotaux(t.totaux, d.devise);
  const sejour =
    d.debut && d.fin
      ? lang === "fr"
        ? `du ${dateLongue(d.debut, "fr")} au ${dateLongue(d.fin, "fr")} (${d.nuits} nuit${d.nuits > 1 ? "s" : ""})`
        : `from ${dateLongue(d.debut, "en")} to ${dateLongue(d.fin, "en")} (${d.nuits} night${d.nuits > 1 ? "s" : ""})`
      : "";
  const lieu = d.villaNom ? (lang === "fr" ? ` à ${d.villaNom}` : ` at ${d.villaNom}`) : "";
  const validite = d.valideJusqu ? (lang === "fr" ? `Ce devis est valable jusqu'au ${dateLongue(d.valideJusqu, "fr")}.\n\n` : `This quote is valid until ${dateLongue(d.valideJusqu, "en")}.\n\n`) : "";
  const liens =
    d.lienAnnonce || d.lienPosition
      ? `${d.lienAnnonce ? `${lang === "fr" ? "Photos et description du logement" : "Photos and description"} : ${d.lienAnnonce}\n` : ""}${d.lienPosition ? `${lang === "fr" ? "Localisation" : "Location"} : ${d.lienPosition}\n` : ""}\n`
      : "";
  if (lang === "en") {
    return `Hello ${prenom},\n\nHere is your quote ${d.numero}${lieu}${sejour ? `, ${sejour}` : ""}:\n\n${detail}\n${remise}\nTotal: ${total}\n\n${liens}${validite}Just reply here to confirm and we take care of the rest.\n\nModerna Agency`;
  }
  return `Bonjour ${prenom},\n\nVoici votre devis ${d.numero}${lieu}${sejour ? `, ${sejour}` : ""} :\n\n${detail}\n${remise}\nTotal : ${total}\n\n${liens}${validite}Il suffit de répondre ici pour confirmer, et on s'occupe du reste.\n\nModerna Agency`;
}
