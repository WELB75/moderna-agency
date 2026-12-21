import { phonesMatch } from "./phone.ts";

// Prolongation d'un séjour reconnue d'après les dates (Fouad, 2026-12-21, devant une arrivée qui
// était en fait la suite du séjour d'un client déjà sur place : « faut pas remettre fiche police,
// tout ça […] un petit bouton spécial qui sort quand c'est une prolongation »).
//
// Une réservation est une prolongation PROBABLE quand, dans le même logement, un autre séjour du
// même voyageur se termine le jour même où elle commence. Ce n'est qu'une proposition : l'équipe
// confirme d'un toucher (« C'est une prolongation »), car deux voyageurs différents peuvent se
// succéder le même jour dans un logement — d'où l'exigence du même numéro ou d'un nom en commun.
// Module pur (pas d'accès base) : partagé entre serveur et tests.

export type SejourComparable = {
  id: string;
  villaId: string | null;
  checkIn: Date;
  checkOut: Date;
  guestName: string;
  guestPhone: string | null;
};

// Les dates sont stockées en heure marocaine posée telle quelle en UTC (voir now.ts) : le jour se
// lit donc sur les composants UTC.
const jourUtc = (d: Date) => new Date(d).toISOString().slice(0, 10);

const MOTS_IGNORES = new Set(["mr", "mme", "mlle", "dr", "monsieur", "madame", "de", "du", "la", "le", "el", "al", "ben", "bin", "and", "et", "famille", "family"]);

function motsDuNom(nom: string | null | undefined): Set<string> {
  return new Set(
    (nom ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length >= 3 && !MOTS_IGNORES.has(m))
  );
}

// Même voyageur : même numéro, ou au moins un mot du nom en commun (« Sarah Martin » et
// « S. Martin », « Martin Sarah »). Une plateforme écrit parfois le nom autrement que l'app.
export function memeVoyageur(a: Pick<SejourComparable, "guestName" | "guestPhone">, b: Pick<SejourComparable, "guestName" | "guestPhone">): boolean {
  if (phonesMatch(a.guestPhone, b.guestPhone)) return true;
  const motsA = motsDuNom(a.guestName);
  for (const m of motsDuNom(b.guestName)) if (motsA.has(m)) return true;
  return false;
}

// Séjour qui précède `r` sans interruption (même logement, départ le jour de son arrivée, même
// voyageur), ou null.
export function sejourPrecedent<T extends SejourComparable>(r: SejourComparable, candidats: T[]): T | null {
  if (!r.villaId) return null;
  const arrivee = jourUtc(r.checkIn);
  return candidats.find((c) => c.id !== r.id && c.villaId === r.villaId && jourUtc(c.checkOut) === arrivee && memeVoyageur(r, c)) ?? null;
}
