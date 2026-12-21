import { startOfMonth, subMonths, format } from "date-fns";

// Le mois comptable convenu avec la comptable ne suit pas le mois calendaire : il court
// du 11 au 10 du mois suivant (ex. "juillet" = 11 juillet → 10 août inclus).
export const JOUR_DEBUT_PERIODE = 11;

export function moisHref(base: string, date: Date): string {
  return `${base}?mois=${format(date, "yyyy-MM")}`;
}

// Valeur de ?mois= pour afficher tout l'historique d'un coup, sans découpage par période (Kamel,
// 2026-12-21 : « il faut tout montrer, tout détailler »).
export const MOIS_TOUT = "tout";

export function estToutHistorique(mois?: string): boolean {
  return mois === MOIS_TOUT;
}

// Bornes très larges : tout mouvement, présent ou futur, y tient.
export function boundsToutHistorique(): { debut: Date; finExclusive: Date } {
  return { debut: new Date(2000, 0, 1), finExclusive: new Date(2100, 0, 1) };
}

export function periodeAncre(mois?: string): Date {
  if (mois && /^\d{4}-\d{2}$/.test(mois)) return new Date(`${mois}-01T00:00:00`);
  const now = new Date();
  return startOfMonth(now.getDate() >= JOUR_DEBUT_PERIODE ? now : subMonths(now, 1));
}

export function periodeBounds(ancre: Date): { debut: Date; finExclusive: Date; finAffichee: Date } {
  const debut = new Date(ancre.getFullYear(), ancre.getMonth(), JOUR_DEBUT_PERIODE);
  const finExclusive = new Date(ancre.getFullYear(), ancre.getMonth() + 1, JOUR_DEBUT_PERIODE);
  const finAffichee = new Date(ancre.getFullYear(), ancre.getMonth() + 1, JOUR_DEBUT_PERIODE - 1);
  return { debut, finExclusive, finAffichee };
}

// Périodes proposées dans le sélecteur : de `moisDepuis` mois avant la période en cours jusqu'à la suivante.
export function optionsPeriodes(courant: Date, libelle: (d: Date) => string, moisDepuis = 24): { valeur: string; libelle: string }[] {
  const out: { valeur: string; libelle: string }[] = [];
  for (let i = -moisDepuis; i <= 1; i++) {
    const d = new Date(courant.getFullYear(), courant.getMonth() + i, 1);
    out.push({ valeur: format(d, "yyyy-MM"), libelle: libelle(d) });
  }
  return out.reverse();
}
