import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { libelleEnDirect } from "@/lib/actualite-regles";

// « Actualité » du tableau de bord : qui est dans son espace voyageur en ce moment (un clic ou une
// page ouverte depuis moins de 5 minutes), et une signature qui change dès qu'il se passe quelque
// chose, pour que la page se mette à jour seule (components/app/actualite-direct.tsx).

export type VoyageurEnLigne = { reservationId: string; guestName: string; villaNom: string | null; quoi: string; derniere: string };
export type EtatActualite = { signature: string; enLigne: VoyageurEnLigne[] };

const lignes = (res: unknown) => (Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? [])) as Record<string, unknown>[];

export async function etatActualite(): Promise<EtatActualite> {
  const db = getDb();
  try {
    const [direct, nouveautes, demandes] = await Promise.all([
      db.execute(sql`
        WITH ev AS (
          SELECT reservation_id::text AS rid, type, cible, derniere FROM sejour_evenements WHERE derniere > now() - interval '5 minutes'
          UNION ALL
          SELECT reservation_id::text, 'ouverture', cible, derniere_vue FROM consultations_lien WHERE robot = false AND derniere_vue > now() - interval '5 minutes'
        ), d AS (SELECT DISTINCT ON (rid) * FROM ev ORDER BY rid, derniere DESC)
        SELECT d.rid, d.type, d.cible, d.derniere, r.guest_name, v.nom AS villa_nom
        FROM d JOIN reservations r ON r.id::text = d.rid LEFT JOIN villas v ON v.id = r.villa_id
        WHERE r.status <> 'annulee' ORDER BY d.derniere DESC LIMIT 8
      `),
      db.execute(sql`SELECT count(*)::int AS n, max(a.created_at) AS dernier FROM activite_voyageur a JOIN reservations r ON r.id = a.reservation_id WHERE a.vu_at IS NULL AND r.status <> 'annulee'`),
      db.execute(sql`SELECT count(*)::int AS n, max(updated_at) AS dernier FROM demandes_services`),
    ]);
    const enLigne = lignes(direct).map((l) => ({
      reservationId: String(l.rid),
      guestName: String(l.guest_name),
      villaNom: (l.villa_nom as string | null) ?? null,
      quoi: libelleEnDirect(String(l.type), String(l.cible)),
      derniere: new Date(l.derniere as string).toISOString(),
    }));
    const n = lignes(nouveautes)[0] ?? {};
    const d = lignes(demandes)[0] ?? {};
    const signature = [n.n, n.dernier ? new Date(n.dernier as string).getTime() : 0, d.n, d.dernier ? new Date(d.dernier as string).getTime() : 0, enLigne.map((v) => `${v.reservationId}:${v.quoi}`).join(",")].join("|");
    return { signature, enLigne };
  } catch (e) {
    console.error("[actualite]", e instanceof Error ? e.message : e);
    return { signature: "", enLigne: [] };
  }
}

// Réservations dont le client a choisi au moins un extra : une demande de l'espace voyageur (ni
// refusée ni annulée) ou une ligne d'extra sur la fiche.
export async function reservationsAvecExtras(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const liste = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  try {
    const res = await getDb().execute(sql`
      SELECT reservation_id::text AS rid FROM demandes_services WHERE reservation_id::text IN (${liste}) AND statut IN ('demandee', 'confirmee', 'terminee')
      UNION
      SELECT reservation_id::text FROM reservation_lignes WHERE reservation_id::text IN (${liste}) AND categorie IN ('piscine', 'cuisine', 'autre', 'menage_journalier')
    `);
    return new Set(lignes(res).map((l) => String(l.rid)));
  } catch (e) {
    console.error("[actualite] extras", e instanceof Error ? e.message : e);
    return new Set();
  }
}
