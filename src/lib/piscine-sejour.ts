// Prix de la piscine chauffée demandée « tout le séjour » (Kamel, 2026-12-22) : le jour d'arrivée est
// compté, pas le jour de départ (du 23 au 27 = 4 jours). Fichier sans import : testé avec node --test.

const JOUR_MS = 24 * 60 * 60 * 1000;

export function joursFacturesSejour(checkIn: Date | string, checkOut: Date | string): number {
  const jour = (d: Date | string) => Date.parse(`${new Date(d).toISOString().slice(0, 10)}T00:00:00Z`);
  const n = Math.round((jour(checkOut) - jour(checkIn)) / JOUR_MS);
  return Number.isFinite(n) ? Math.max(1, n) : 1;
}

// Une demande « tout le séjour » porte la note posée par l'espace voyageur (piscineNote, toujours en
// français). Les anciennes demandes, une ligne par jour, n'en ont pas : elles restent à un jour chacune.
export function piscineToutLeSejour(serviceKey: string, note: string | null | undefined): boolean {
  return serviceKey === "piscine-chauffee" && /tout le séjour/i.test(note ?? "");
}
