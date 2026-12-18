import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableVols } from "@/lib/vols-db";
import { chercherVol, type VolDonnees } from "@/lib/flightaware";
import { arriveeMs, departMs, etatVol, retardArriveeMin } from "@/lib/vol-etat";
import { notifierRetardVol } from "@/lib/notifications-evenements";

export type VolReservation = { reservationId: string; numero: string; donnees: VolDonnees | null; erreur: string | null; majLe: string | null };

type Ligne = { reservation_id: string; numero: string; donnees: VolDonnees | null; erreur: string | null; maj_le: string | null };
const vers = (l: Ligne): VolReservation => ({ reservationId: l.reservation_id, numero: l.numero, donnees: l.donnees, erreur: l.erreur, majLe: l.maj_le ? new Date(l.maj_le).toISOString() : null });

export async function volDeLaReservation(reservationId: string): Promise<VolReservation | null> {
  await assurerTableVols();
  const r = await getDb().execute(sql`SELECT reservation_id, numero, donnees, erreur, maj_le FROM vols_reservation WHERE reservation_id = ${reservationId}`);
  const l = (r.rows as Ligne[])[0];
  return l ? vers(l) : null;
}

export async function volsParReservation(ids: string[]): Promise<Map<string, VolReservation>> {
  const m = new Map<string, VolReservation>();
  if (!ids.length) return m;
  await assurerTableVols();
  const r = await getDb().execute(sql`SELECT reservation_id, numero, donnees, erreur, maj_le FROM vols_reservation WHERE reservation_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  for (const l of r.rows as Ligne[]) m.set(l.reservation_id, vers(l));
  return m;
}

// Combien de temps on peut garder la dernière réponse avant de réinterroger FlightAware (économie
// de requêtes payantes). null = ne plus jamais interroger.
export function delaiAvantRelance(vol: VolReservation | null, arriveeResaMs: number, maintenant: number): number | null {
  if (!vol) return null;
  const MIN = 60_000;
  const d = vol.donnees;
  if (!d) {
    if (arriveeResaMs - maintenant > 48 * 3600_000) return null; // trop tôt : FlightAware ne publie pas encore
    if (maintenant - arriveeResaMs > 12 * 3600_000) return null; // arrivée largement passée
    return arriveeResaMs - maintenant < 6 * 3600_000 ? 15 * MIN : 60 * MIN;
  }
  const e = etatVol(d);
  if (e === "atterri") return maintenant - arriveeMs(d) > 30 * MIN ? null : 10 * MIN;
  if (e === "annule") return 60 * MIN;
  if (e === "en_vol" || e === "decolle" || e === "deroute") return 3 * MIN;
  const avantDepart = departMs(d) - maintenant;
  return avantDepart < 90 * MIN ? 5 * MIN : 20 * MIN;
}

export async function actualiserVol(reservationId: string, arriveeResa: Date, forcer = false): Promise<VolReservation | null> {
  const actuel = await volDeLaReservation(reservationId);
  if (!actuel) return null;
  const maintenant = Date.now();
  const delai = delaiAvantRelance(actuel, arriveeResa.getTime(), maintenant);
  const age = actuel.majLe ? maintenant - new Date(actuel.majLe).getTime() : Infinity;
  if (!forcer && (delai === null || age < delai)) return actuel;
  const { donnees, erreur } = await chercherVol(actuel.numero, arriveeResa.toISOString().slice(0, 10));
  const garde = donnees ?? actuel.donnees; // une erreur passagère ne fait pas disparaître le dernier état connu
  await getDb().execute(sql`UPDATE vols_reservation SET donnees = ${garde ? JSON.stringify(garde) : null}::jsonb, erreur = ${erreur}, maj_le = now() WHERE reservation_id = ${reservationId}`);
  // Retard d'au moins 30 min ou annulation, tant que l'avion n'a pas atterri : notification de l'app
  // (une par palier de retard, voir notifications-regles.ts).
  if (donnees && etatVol(donnees) !== "atterri") await notifierRetardVol(reservationId, actuel.numero, retardArriveeMin(donnees), donnees.annule);
  return { ...actuel, donnees: garde, erreur, majLe: new Date().toISOString() };
}

