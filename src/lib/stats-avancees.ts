import { addMonths, differenceInCalendarDays, max as maxDate, min as minDate, startOfMonth } from "date-fns";

export type CanalKey = "airbnb" | "booking" | "direct" | "autre" | "bloque";

// Indicateurs avancés de la page Statistiques (2026-12-05, sur le modèle des « 22+ statistiques »
// SuperHote) : CA brut et net, commissions des plateformes, ménage facturé, extras, taux
// d'occupation, prix moyen par nuit (ADR), RevPAR, durée moyenne de séjour, délai de réservation —
// pour l'année, mois par mois, et jusqu'à la réservation (drill-down).
//
// CA brut = loyer total payé par le voyageur (loyer_total). Commission = frais de service hôte
// transmis par Beds24 (raw_data.beds24Prix, calculés par l'appelant avec revenus-plateforme.ts et
// passés ici tout faits) ; une réservation sans commission connue (direct, ancienne Superhote)
// compte 0 de commission : le net est alors égal au brut, et `resasSansCommission` dit combien de
// réservations sont dans ce cas. Tout en euros (taux passé par l'appelant). Fichier sans accès
// base ni alias "@/" : testé avec node --test.

export type ReservationStats = {
  id: string;
  guestName: string;
  villaId: string;
  villaNom: string;
  checkIn: Date;
  checkOut: Date;
  createdAt: Date | null;
  loyerTotal: number | null;
  devisePaiement: string;
  canal: CanalKey;
  // Dans la devise de la réservation : commission de la plateforme (null = inconnue) et ménage
  // facturé au voyageur, tels que calculés par revenus-plateforme.ts.
  commission: number | null;
  menageFacture: number;
  extrasMad?: number; // extras confirmés / payés (demandes_services), en dirhams
};

export type LigneReservation = {
  id: string;
  guestName: string;
  villaNom: string;
  canal: CanalKey;
  checkIn: string; // AAAA-MM-JJ
  checkOut: string;
  nuits: number;
  brut: number;
  commission: number | null;
  net: number;
  menage: number;
  extras: number;
  delai: number | null; // jours entre la réservation et l'arrivée
};

export type MoisIndicateurs = {
  mois: number; // 0-11
  nuitees: number;
  nuitsDisponibles: number;
  occupation: number; // %
  brut: number;
  commissions: number;
  net: number;
  adr: number;
  revpar: number;
  resas: number; // arrivées du mois
  reservations: LigneReservation[]; // arrivées du mois, pour le drill-down
};

export type Indicateurs = {
  brut: number;
  commissions: number;
  net: number;
  menage: number;
  extras: number;
  nuitees: number;
  nuitsDisponibles: number;
  occupation: number;
  adr: number;
  revpar: number;
  resas: number;
  resasSansCommission: number;
  dureeMoyenne: number;
  delaiMoyen: number | null;
  tauxCommission: number | null; // commissions / brut des résas où la commission est connue
  mois: MoisIndicateurs[];
};

// Mêmes règles que lib/logement-stats.ts (nuits et prorata par mois, conversion en euros), reprises
// ici en imports relatifs pour que le fichier reste testable avec node --test (pas d'alias "@/").
function nuiteesDansLeMois(checkIn: Date, checkOut: Date, year: number, monthIndex: number): number {
  const debutMois = startOfMonth(new Date(year, monthIndex, 1));
  const finMoisExclusive = startOfMonth(addMonths(debutMois, 1));
  return Math.max(0, differenceInCalendarDays(minDate([checkOut, finMoisExclusive]), maxDate([checkIn, debutMois])));
}

function montantProrata(montantTotal: number, checkIn: Date, checkOut: Date, year: number, monthIndex: number): number {
  const totalNuits = differenceInCalendarDays(checkOut, checkIn);
  if (totalNuits <= 0) return 0;
  return montantTotal * (nuiteesDansLeMois(checkIn, checkOut, year, monthIndex) / totalNuits);
}

function versEuros(montant: number, devise: string, madParEur: number): number {
  const d = (devise ?? "").trim().toUpperCase();
  return d === "MAD" || d === "DH" || d === "DHS" ? montant / madParEur : montant;
}

export function dateIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function ligneReservation(r: ReservationStats, madParEur: number): LigneReservation {
  const nuits = Math.max(0, differenceInCalendarDays(r.checkOut, r.checkIn));
  const loyer = r.loyerTotal && r.loyerTotal > 0 ? r.loyerTotal : 0;
  const brut = versEuros(loyer, r.devisePaiement, madParEur);
  const commission = loyer > 0 && r.commission !== null ? versEuros(r.commission, r.devisePaiement, madParEur) : null;
  const menage = loyer > 0 ? versEuros(r.menageFacture, r.devisePaiement, madParEur) : 0;
  const delai = r.createdAt ? Math.max(0, differenceInCalendarDays(r.checkIn, r.createdAt)) : null;
  return {
    id: r.id,
    guestName: r.guestName,
    villaNom: r.villaNom,
    canal: r.canal,
    checkIn: dateIso(r.checkIn),
    checkOut: dateIso(r.checkOut),
    nuits,
    brut,
    commission,
    net: brut - (commission ?? 0),
    menage,
    extras: r.extrasMad ? r.extrasMad / madParEur : 0,
    delai,
  };
}

export function calculerIndicateurs(reservations: ReservationStats[], year: number, nbLogements: number, madParEur: number): Indicateurs {
  const mois: MoisIndicateurs[] = Array.from({ length: 12 }, (_, m) => ({
    mois: m,
    nuitees: 0,
    nuitsDisponibles: nbLogements * new Date(year, m + 1, 0).getDate(),
    occupation: 0,
    brut: 0,
    commissions: 0,
    net: 0,
    adr: 0,
    revpar: 0,
    resas: 0,
    reservations: [],
  }));

  let brut = 0;
  let commissions = 0;
  let brutAvecCommission = 0;
  let menage = 0;
  let extras = 0;
  let nuitees = 0;
  let resas = 0;
  let resasSansCommission = 0;
  let sommeDurees = 0;
  let sommeDelais = 0;
  let nbDelais = 0;

  for (const r of reservations) {
    const ligne = ligneReservation(r, madParEur);
    const loyer = r.loyerTotal && r.loyerTotal > 0 ? r.loyerTotal : 0;
    let nuitsAnnee = 0;
    for (let m = 0; m < 12; m++) {
      const n = nuiteesDansLeMois(r.checkIn, r.checkOut, year, m);
      if (n <= 0) continue;
      nuitsAnnee += n;
      mois[m].nuitees += n;
      if (loyer > 0) {
        const part = versEuros(montantProrata(loyer, r.checkIn, r.checkOut, year, m), r.devisePaiement, madParEur);
        const partCommission = ligne.commission !== null && ligne.brut > 0 ? part * (ligne.commission / ligne.brut) : 0;
        mois[m].brut += part;
        mois[m].commissions += partCommission;
        mois[m].net += part - partCommission;
      }
    }
    if (nuitsAnnee <= 0) continue;
    nuitees += nuitsAnnee;
    // Les totaux annuels ne comptent que la part de la réservation qui tombe dans l'année (à
    // cheval sur décembre/janvier), comme les mois.
    const partAnnee = ligne.nuits > 0 ? nuitsAnnee / ligne.nuits : 1;
    brut += ligne.brut * partAnnee;
    if (ligne.commission !== null) {
      commissions += ligne.commission * partAnnee;
      brutAvecCommission += ligne.brut * partAnnee;
    } else if (ligne.brut > 0) resasSansCommission += 1;
    menage += ligne.menage * partAnnee;
    extras += ligne.extras;
    resas += 1;
    sommeDurees += ligne.nuits;
    if (ligne.delai !== null) {
      sommeDelais += ligne.delai;
      nbDelais += 1;
    }
    if (r.checkIn.getUTCFullYear() === year) {
      const m = r.checkIn.getUTCMonth();
      mois[m].resas += 1;
      mois[m].reservations.push(ligne);
    }
  }

  for (const m of mois) {
    m.occupation = m.nuitsDisponibles > 0 ? (m.nuitees / m.nuitsDisponibles) * 100 : 0;
    m.adr = m.nuitees > 0 ? m.brut / m.nuitees : 0;
    m.revpar = m.nuitsDisponibles > 0 ? m.brut / m.nuitsDisponibles : 0;
    m.reservations.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  }

  const nuitsDisponibles = mois.reduce((s, m) => s + m.nuitsDisponibles, 0);
  return {
    brut,
    commissions,
    net: brut - commissions,
    menage,
    extras,
    nuitees,
    nuitsDisponibles,
    occupation: nuitsDisponibles > 0 ? (nuitees / nuitsDisponibles) * 100 : 0,
    adr: nuitees > 0 ? brut / nuitees : 0,
    revpar: nuitsDisponibles > 0 ? brut / nuitsDisponibles : 0,
    resas,
    resasSansCommission,
    dureeMoyenne: resas > 0 ? sommeDurees / resas : 0,
    delaiMoyen: nbDelais > 0 ? sommeDelais / nbDelais : null,
    tauxCommission: brutAvecCommission > 0 ? (commissions / brutAvecCommission) * 100 : null,
    mois,
  };
}
