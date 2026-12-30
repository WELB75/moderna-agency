// Revenus Airbnb / Booking.com d'une réservation, ventilés comme le demande la comptable
// (2026-11-03) : le montant affiché jusqu'ici est ce que le voyageur a payé au total, alors que le
// suivi comptable a besoin de quatre chiffres distincts :
// 1. frais de chambre : les nuitées seules, ménage exclu ("tarif par nuit" sur Booking) ;
// 2. frais de ménage facturés au voyageur ;
// 3. frais de service hôte : la commission de la plateforme ("commission et frais" sur Booking) ;
// 4. prix net des nuitées : Booking.com = frais de chambre − frais de service hôte − frais de ménage
// (sa formule) ; Airbnb = frais de chambre − frais de service hôte, sans retirer le ménage (Sanaa,
// 2026-11-04 : « pour Airbnb seulement »).
// Exemple Airbnb : 102,00 de chambre, 20,00 de ménage, 22,69 de frais de service => 79,31 net.
//
// Les données viennent des lignes de facture et de la commission renvoyées par Beds24, gardées dans
// raw_data.beds24Prix à chaque synchro. Fichier sans import : testé avec node --test.
//
// Booking.com (Sanaa, 2026-11-05, résa Keltoum Devaux, Villa Azur) : le voyageur paie 1 652 € =
// 4 nuits à 378 € (1 512 €) + ménage 60 € + 80 € de taxes non commissionnées. Calculer la chambre
// en « total − ménage » donnait 1 592 € (taxes comptées comme nuitées). Les nuitées sont désormais
// lues dans le détail des tarifs par nuit de Beds24 (rateDescription), puis dans le champ taxe ;
// ce qui reste (taxes, autres frais) est affiché à part, sans fausser la chambre.

export type PrixBeds24 = {
  price?: number | null;
  commission?: number | null;
  tax?: number | null;
  rateDescription?: string | null; // "2026-10-19 (50754861 Standard Rate) EUR 378 genius", une ligne par nuit
  invoiceItems?: { type?: string | null; description?: string | null; qty?: number | null; amount?: number | null; lineTotal?: number | null }[] | null;
};

export type RevenusPlateforme = {
  fraisChambre: number;
  fraisMenage: number;
  autresFrais: number; // taxes de séjour et autres frais payés par le voyageur, ni nuitées ni ménage
  fraisServiceHote: number | null; // null : la plateforme n'a pas transmis de commission
  prixNetNuitees: number | null;
  netSansMenage: boolean; // vrai pour Airbnb : le ménage n'est pas retiré du prix net
  totalVoyageur: number; // ce que le voyageur a payé (loyer total)
  origineMenage: "plateforme" | "reservation" | "aucun";
  origineChambre: "tarifs" | "lignes" | "calcule";
};

const MOT_MENAGE = /m[eé]nage|cleaning|nettoyage/i;
const MOT_CHAMBRE = /chambre|nuit|night|room|accommodation|h[eé]bergement|s[eé]jour|rate/i;
const MOT_FRAIS_SERVICE = /frais de service|service fee|commission|host fee|frais h[oô]te/i;

const arrondir = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Somme des tarifs par nuit du détail Beds24 : chaque ligne commence par la date de la nuit et
// porte le montant après le code devise ("2026-10-19 (50754861 Standard Rate) EUR 378 genius").
// null si aucune ligne datée n'est lisible.
export function nuiteesDeRateDescription(texte: string | null | undefined): number | null {
  if (!texte) return null;
  let somme = 0;
  let trouve = false;
  for (const ligne of texte.split(/\r?\n/)) {
    const m = ligne.match(/^\s*\d{4}-\d{2}-\d{2}\b.*?\b[A-Z]{3}\s*(-?\d[\d\s,.]*)/);
    if (!m) continue;
    let brut = m[1].replace(/\s/g, "");
    // "1,234.50" ou "1234,50" : la virgule est un séparateur de milliers s'il y a aussi un point.
    brut = brut.includes(".") ? brut.replace(/,/g, "") : brut.replace(",", ".");
    const n = Number.parseFloat(brut);
    if (!Number.isFinite(n)) continue;
    somme += n;
    trouve = true;
  }
  return trouve && somme > 0 ? somme : null;
}

// Détail transmis par Airbnb via Beds24 : « Base Price 127 EUR », « Cleaning fee 30.00 EUR »,
// « Host Fee -29.21 EUR ». C'est lui qui fait foi (Fouad, 2026-12-30, résa Taoufik Mesbahi : l'app
// affichait 137 € de chambre et les 20 € de ménage de la fiche, au lieu de 127 € et 30 €).
// null si le prix de base n'y est pas.
export function detailAirbnb(texte: string | null | undefined): { chambre: number; menage: number | null; frais: number | null } | null {
  const lire = (intitule: string): number | null => {
    const m = (texte ?? "").match(new RegExp(`^\\s*${intitule}\\s*:?\\s*(-?\\d[\\d,.]*)`, "im"));
    if (!m) return null;
    const n = Number.parseFloat(m[1].includes(".") ? m[1].replace(/,/g, "") : m[1].replace(",", "."));
    return Number.isFinite(n) ? Math.abs(n) : null;
  };
  const chambre = lire("base price");
  return chambre ? { chambre, menage: lire("cleaning fee"), frais: lire("host fee") } : null;
}

// Tarif de chaque nuit du détail Booking.com / Beds24 ("2026-10-19 (50754861 Standard Rate) EUR 378 genius").
// Liste vide si rien de lisible (Airbnb ne transmet que des totaux, pas le prix de chaque nuit).
export function tarifsParNuit(texte: string | null | undefined): { date: string; montant: number }[] {
  if (!texte) return [];
  const out: { date: string; montant: number }[] = [];
  for (const ligne of texte.split(/\r?\n/)) {
    const m = ligne.match(/^\s*(\d{4}-\d{2}-\d{2})\b.*?\b[A-Z]{3}\s*(-?\d[\d\s,.]*)/);
    if (!m) continue;
    let brut = m[2].replace(/\s/g, "");
    brut = brut.includes(".") ? brut.replace(/,/g, "") : brut.replace(",", ".");
    const n = Number.parseFloat(brut);
    if (Number.isFinite(n)) out.push({ date: m[1], montant: n });
  }
  return out;
}

function totalLigne(i: { qty?: number | null; amount?: number | null; lineTotal?: number | null }): number {
  if (typeof i.lineTotal === "number" && Number.isFinite(i.lineTotal)) return i.lineTotal;
  const q = typeof i.qty === "number" && i.qty > 0 ? i.qty : 1;
  return (typeof i.amount === "number" && Number.isFinite(i.amount) ? i.amount : 0) * q;
}

// `loyerTotal` : loyer enregistré dans l'app (en euros). Beds24 peut renvoyer un prix dans une
// autre devise (annonce en dirhams) : tous les montants sont ramenés à l'échelle du loyer enregistré.
// `fraisMenageReservation` : repli quand Beds24 ne détaille pas le ménage.
export function calculerRevenusPlateforme(
  prix: PrixBeds24 | null | undefined,
  loyerTotal: number | null,
  fraisMenageReservation: number | null,
  canal: string | null = null
): RevenusPlateforme | null {
  if (!prix) return null;
  const prixBeds24 = Number(prix.price) || 0;
  const total = loyerTotal && loyerTotal > 0 ? loyerTotal : prixBeds24;
  if (total <= 0) return null;
  const echelle = prixBeds24 > 0 && loyerTotal && loyerTotal > 0 ? loyerTotal / prixBeds24 : 1;

  const lignes = (prix.invoiceItems ?? []).filter((i) => (i.type ?? "charge").toLowerCase() !== "payment");
  const somme = (garde: (d: string) => boolean) =>
    lignes.filter((i) => garde(i.description ?? "")).reduce((s, i) => s + totalLigne(i), 0) * echelle;

  const menageLignes = lignes.filter((i) => MOT_MENAGE.test(i.description ?? ""));
  const airbnb = /airbnb/i.test(canal ?? "") ? detailAirbnb(prix.rateDescription) : null;
  const menagePlateforme = airbnb?.menage != null ? airbnb.menage * echelle : menageLignes.length > 0 ? Math.abs(somme((d) => MOT_MENAGE.test(d))) : 0;
  let fraisMenage = menagePlateforme;
  let origineMenage: RevenusPlateforme["origineMenage"] = menagePlateforme > 0 ? "plateforme" : "aucun";
  if (menagePlateforme === 0 && fraisMenageReservation && fraisMenageReservation > 0 && fraisMenageReservation < total) {
    fraisMenage = fraisMenageReservation;
    origineMenage = "reservation";
  }

  // Commission : le champ dédié de Beds24 en priorité, sinon une ligne négative "frais de service".
  let commission: number | null = null;
  if (typeof prix.commission === "number" && Math.abs(prix.commission) > 0) commission = Math.abs(prix.commission) * echelle;
  else {
    const lignesFrais = lignes.filter((i) => MOT_FRAIS_SERVICE.test(i.description ?? ""));
    if (airbnb?.frais) commission = airbnb.frais * echelle;
    else if (lignesFrais.length > 0) commission = Math.abs(lignesFrais.reduce((s, i) => s + totalLigne(i), 0)) * echelle;
  }

  const chambreLignes = lignes.filter((i) => MOT_CHAMBRE.test(i.description ?? "") && !MOT_MENAGE.test(i.description ?? "") && !MOT_FRAIS_SERVICE.test(i.description ?? "") && totalLigne(i) > 0);
  let fraisChambre: number;
  let origineChambre: RevenusPlateforme["origineChambre"];
  // Airbnb : Beds24 renvoie parfois une seule ligne égale au prix voyageur moins la commission
  // (278 − 51,71 = 226,29), c'est-à-dire ce que touche l'hôte, pas le prix de la chambre (258).
  // Cette ligne n'est alors pas un tarif de nuitées : on retombe sur total − ménage.
  const totalLignes = lignes.reduce((s, i) => s + totalLigne(i), 0) * echelle;
  const lignesNetCommission = commission !== null && Math.abs(totalLignes - (total - commission)) < 0.05;
  // Booking.com : le tarif par nuit transmis par Booking fait foi. Pas pour Airbnb, dont les
  // montants Beds24 sont souvent nets de commission (voir ci-dessus).
  const nuitees = /airbnb/i.test(canal ?? "") ? null : nuiteesDeRateDescription(prix.rateDescription);
  const nuiteesEchelle = nuitees === null ? null : nuitees * echelle;
  const taxe = typeof prix.tax === "number" && prix.tax > 0 ? prix.tax * echelle : 0;
  if (airbnb) {
    // Remise accordée après coup : la chambre ne dépasse pas ce qui reste du total sans le ménage.
    fraisChambre = Math.min(airbnb.chambre * echelle, menagePlateforme < total ? total - menagePlateforme : total);
    origineChambre = "tarifs";
  } else if (nuiteesEchelle !== null && nuiteesEchelle <= total + 0.05) {
    fraisChambre = nuiteesEchelle;
    origineChambre = "tarifs";
  } else if (chambreLignes.length > 0 && !lignesNetCommission) {
    fraisChambre = chambreLignes.reduce((s, i) => s + totalLigne(i), 0) * echelle;
    origineChambre = "lignes";
  } else {
    // Les taxes connues (taxe de séjour) ne sont pas des nuitées.
    fraisChambre = total - fraisMenage - (taxe < total - fraisMenage ? taxe : 0);
    origineChambre = "calcule";
  }
  // Ménage pris sur la fiche alors que les nuitées sont connues : il ne peut pas dépasser ce qui
  // reste du total une fois les nuitées retirées.
  if (origineChambre === "tarifs" && origineMenage === "reservation" && fraisMenage > total - fraisChambre + 0.05) {
    fraisMenage = Math.max(0, total - fraisChambre);
    if (fraisMenage === 0) origineMenage = "aucun";
  }
  const reste = total - fraisChambre - fraisMenage;
  const autresFrais = reste > 0.05 ? reste : 0;

  const netSansMenage = /airbnb/i.test(canal ?? "");
  const net = commission === null ? null : fraisChambre - commission - (netSansMenage ? 0 : fraisMenage);
  return {
    fraisChambre: arrondir(fraisChambre),
    fraisMenage: arrondir(fraisMenage),
    autresFrais: arrondir(autresFrais),
    fraisServiceHote: commission === null ? null : arrondir(commission),
    prixNetNuitees: net === null ? null : arrondir(net),
    netSansMenage,
    totalVoyageur: arrondir(total),
    origineMenage,
    origineChambre,
  };
}

export function prixBeds24DeRawData(rawData: unknown): PrixBeds24 | null {
  const p = (rawData as { beds24Prix?: PrixBeds24 } | null)?.beds24Prix;
  return p && typeof p === "object" ? p : null;
}

// Ce que la plateforme a écrit, tel quel (Kamel, 2026-12-05 : « il faut détailler et récupérer
// tout ce que Booking écrit comme infos ») : le tarif nuit par nuit, chaque ligne de facture, et
// les remarques du voyageur. Rien n'est recalculé ici, c'est la pièce justificative du détail.
export type InfosBeds24 = { commentaire?: string | null; message?: string | null; notes?: string | null; heureArrivee?: string | null; pays?: string | null; langue?: string | null; reference?: string | null };

export type TransmisPlateforme = {
  nuits: { date: string; texte: string }[];
  lignes: { description: string; quantite: number; montant: number; paiement: boolean }[];
  taxe: number | null;
  commission: number | null;
  infos: { label: string; valeur: string }[];
};

export function transmisParPlateforme(rawData: unknown): TransmisPlateforme | null {
  const brut = rawData as { beds24Prix?: PrixBeds24; beds24Infos?: InfosBeds24; beds24ApiReference?: string | null } | null;
  const prix = brut?.beds24Prix;
  if (!prix || typeof prix !== "object") return null;
  const nuits = (prix.rateDescription ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
      return m ? { date: m[1], texte: m[2] } : { date: "", texte: l };
    });
  const lignes = (prix.invoiceItems ?? [])
    .filter((i) => (i.description ?? "").trim() || totalLigne(i) !== 0)
    .map((i) => ({
      description: (i.description ?? "").trim() || "Ligne sans intitulé",
      quantite: typeof i.qty === "number" && i.qty > 0 ? i.qty : 1,
      montant: arrondir(totalLigne(i)),
      paiement: (i.type ?? "").toLowerCase() === "payment",
    }));
  const b = brut?.beds24Infos ?? {};
  const propre = (v: string | null | undefined) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const infos = [
    { label: "Référence", valeur: propre(b.reference) ?? propre(brut?.beds24ApiReference) },
    { label: "Heure d'arrivée annoncée", valeur: propre(b.heureArrivee) },
    { label: "Pays", valeur: propre(b.pays) },
    { label: "Langue", valeur: propre(b.langue) },
    { label: "Remarques du voyageur", valeur: propre(b.commentaire) },
    { label: "Message", valeur: propre(b.message) },
    { label: "Notes du canal", valeur: propre(b.notes) },
  ].filter((i): i is { label: string; valeur: string } => i.valeur !== null);
  const taxe = typeof prix.tax === "number" && prix.tax > 0 ? arrondir(prix.tax) : null;
  const commission = typeof prix.commission === "number" && Math.abs(prix.commission) > 0 ? arrondir(Math.abs(prix.commission)) : null;
  if (nuits.length === 0 && lignes.length === 0 && infos.length === 0 && taxe === null && commission === null) return null;
  return { nuits, lignes, taxe, commission, infos };
}

export function estCanalPlateforme(canal: string | null | undefined): boolean {
  return /airbnb|booking/i.test(canal ?? "");
}

// ===== Texte des détails pour Telegram =====

// Texte des détails d'une réservation pour les messages Telegram (rappels, notifications, agenda,
// recherche) — Kamel, 2026-11-16 : "ajoute les infos liées aux appartements pour les notifs et ces
// détails dans chaque résa" (frais de chambre, ménage, frais de service hôte, total, comme l'écran
// "Revenus" d'Airbnb). Fonctions pures, sans accès base : testées avec node --test.
//
// Limite connue : Beds24 ne transmet pas le prix de chaque nuit d'Airbnb (seulement base, ménage,
// frais de service, net). Pour Airbnb on donne donc la moyenne par nuit ; pour Booking.com les
// vrais tarifs par nuit sont dans le détail Beds24.

export function montantTexte(n: number, devise: string | null | undefined = "EUR"): string {
  const dh = /^(mad|dh|dhs)$/i.test((devise ?? "").trim());
  const nombre = n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).replace(/[  ]/g, " ");
  return `${nombre} ${dh ? "MAD" : "€"}`;
}

export function nombreDeNuits(checkIn: Date, checkOut: Date): number {
  const jour = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.max(0, Math.round((jour(checkOut) - jour(checkIn)) / 86_400_000));
}

// "11 nuits à 486 €" quand toutes les nuits ont le même tarif, sinon "486 € x 3, 520 € x 2".
function nuitsBooking(tarifs: { montant: number }[], devise: string | null | undefined): string {
  const groupes = new Map<number, number>();
  for (const t of tarifs) groupes.set(t.montant, (groupes.get(t.montant) ?? 0) + 1);
  if (groupes.size === 1) {
    const [[montant, nb]] = [...groupes.entries()];
    return `${nb} nuit${nb > 1 ? "s" : ""} à ${montantTexte(montant, devise)}`;
  }
  return [...groupes.entries()].map(([m, nb]) => `${montantTexte(m, devise)} x ${nb}`).join(", ");
}

export type EntreeRevenus = {
  rawData: unknown;
  loyerTotal: string | number | null;
  fraisMenage: string | number | null;
  canal: string | null;
  devise: string | null;
  checkIn: Date;
  checkOut: Date;
};

// null pour une réservation directe / sans montant : rien à afficher.
export function revenusTexte(e: EntreeRevenus): string | null {
  if (!estCanalPlateforme(e.canal)) return null;
  const num = (v: string | number | null) => (v === null || v === "" ? null : Number(v));
  const prix = prixBeds24DeRawData(e.rawData);
  const r = calculerRevenusPlateforme(prix, num(e.loyerTotal), num(e.fraisMenage), e.canal);
  if (!r) return null;
  const nuits = nombreDeNuits(e.checkIn, e.checkOut);
  const airbnb = /airbnb/i.test(e.canal ?? "");
  const d = e.devise;

  const parNuit = airbnb ? [] : tarifsParNuit(prix?.rateDescription);
  let chambre = `Chambre ${montantTexte(r.fraisChambre, d)}`;
  if (parNuit.length > 0) chambre += ` (${nuitsBooking(parNuit, d)})`;
  else if (nuits > 0) chambre += ` (${nuits} nuit${nuits > 1 ? "s" : ""}, moy. ${montantTexte(Math.round((r.fraisChambre / nuits) * 100) / 100, d)}/nuit)`;

  const parties = [chambre];
  if (r.fraisMenage > 0) parties.push(`ménage ${montantTexte(r.fraisMenage, d)}`);
  if (r.autresFrais > 0) parties.push(`taxes et autres frais ${montantTexte(r.autresFrais, d)}`);
  let texte = parties.join(" + ");
  if (r.fraisServiceHote !== null) {
    const net = Math.round((r.totalVoyageur - r.fraisServiceHote) * 100) / 100;
    texte += ` - frais de service hôte ${montantTexte(r.fraisServiceHote, d)} = ${montantTexte(net, d)}`;
  } else {
    texte += ` = ${montantTexte(r.totalVoyageur, d)} (frais de service non transmis)`;
  }
  return `${airbnb ? "Airbnb" : "Booking.com"} : ${texte}`;
}

export type EntreeLogement = { type: string | null; adresse: string | null; numeroImmeuble: string | null; nbChambres: number | null };

// "Appartement - immeuble 4 - 12 rue X - 2 chambres" ; null si rien n'est renseigné.
export function logementTexte(l: EntreeLogement): string | null {
  const parts = [
    l.type === "appartement" ? "Appartement" : null,
    l.numeroImmeuble ? `immeuble ${l.numeroImmeuble}` : null,
    l.adresse ? l.adresse.replace(/\s+/g, " ").trim() : null,
    l.nbChambres ? `${l.nbChambres} chambre${l.nbChambres > 1 ? "s" : ""}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" - ") : null;
}
