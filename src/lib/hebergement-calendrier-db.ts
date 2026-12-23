import { unstable_cache } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { estDirham, getMadParEur, madVersEur } from "@/lib/devises";
import { assurerTablesHebergement } from "@/lib/hebergement-db";
import { ajouterJours, HORIZON_JOURS, indexJour, type CalendrierLogement, type CalendrierPublic } from "@/lib/hebergement-calendrier";
import { REMISE_DIRECT_POURCENTAGE } from "@/lib/hebergement-regles";
import { nowInMorocco } from "@/lib/now";
import { prixDirect, type Fourchette } from "@/lib/prix-direct";

// Calendrier des logements publiés, sur un an : prix direct de chaque nuit et nuits prises.
//
// Tout vient de la base (cache PriceLabs de l'onglet Tarification + réservations de l'app) : deux
// requêtes, aucun appel à Beds24 ni à PriceLabs, et le résultat est gardé 10 minutes. Le calendrier
// sert à choisir ; la disponibilité et le prix exacts sont revérifiés en direct dès que le
// voyageur valide ses dates (voir lib/hebergement-recherche.ts).

type Jour = { date: string; price: number | null; unbookable: boolean };
type Ligne = Record<string, unknown>;

async function construire(debut: string): Promise<CalendrierPublic> {
  await assurerTablesHebergement();
  const db = getDb();
  const fin = ajouterJours(debut, HORIZON_JOURS);
  const [logements, resas, madParEur] = await Promise.all([
    db.execute(sql`
      SELECT v.id, v.prix_direct, c.days, c.currency, c.min_price, c.base_price, c.max_price
      FROM hebergement_fiches f JOIN villas v ON v.id = f.villa_id
      LEFT JOIN pricelabs_price_cache c ON c.villa_id = v.id
      WHERE f.publie = true
    `),
    db.execute(sql`
      SELECT r.villa_id, (r.check_in AT TIME ZONE 'UTC')::date::text AS arrivee, (r.check_out AT TIME ZONE 'UTC')::date::text AS depart
      FROM reservations r JOIN hebergement_fiches f ON f.villa_id = r.villa_id AND f.publie = true
      WHERE r.status <> 'annulee' AND r.check_out > ${debut}::date - 2 AND r.check_in < ${fin}::date + 2
    `),
    getMadParEur(),
  ]);

  const prisParVilla = new Map<string, Set<number>>();
  for (const r of resas.rows as Ligne[]) {
    const set = prisParVilla.get(String(r.villa_id)) ?? new Set<number>();
    // Une nuit = du jour d'arrivée à la veille du départ. On garde la veille du calendrier (index -1)
    // pour reconnaître une nuit isolée dès aujourd'hui.
    for (let i = Math.max(-1, indexJour(debut, String(r.arrivee))); i < Math.min(HORIZON_JOURS + 1, indexJour(debut, String(r.depart))); i++) set.add(i);
    prisParVilla.set(String(r.villa_id), set);
  }

  const out: CalendrierLogement[] = (logements.rows as Ligne[]).map((l) => {
    const id = String(l.id);
    const pris = prisParVilla.get(id) ?? new Set<number>();
    const prix: (number | null)[] = Array.from({ length: HORIZON_JOURS }, () => null);
    const enDirhams = estDirham(l.currency as string | null);
    const plateforme: Fourchette | null = !enDirhams && l.min_price != null && l.base_price != null && l.max_price != null ? { min: Number(l.min_price), base: Number(l.base_price), max: Number(l.max_price) } : null;
    const direct = (l.prix_direct as Fourchette | null) ?? null;
    for (const j of (Array.isArray(l.days) ? (l.days as Jour[]) : [])) {
      const i = indexJour(debut, j.date);
      if (i < -1 || i > HORIZON_JOURS) continue;
      if (j.unbookable) pris.add(i);
      if (i < 0 || i >= HORIZON_JOURS || j.price == null) continue;
      const euros = enDirhams ? madVersEur(Number(j.price), madParEur) : Number(j.price);
      // Même règle que le prix du séjour : fourchette directe du logement si elle existe, sinon -20 %.
      const fixe = prixDirect(euros, plateforme, direct);
      prix[i] = fixe !== euros ? Math.round(fixe) : Math.round((euros * (100 - REMISE_DIRECT_POURCENTAGE)) / 100);
    }
    return { id, prix, pris: [...pris].filter((i) => i >= -1 && i <= HORIZON_JOURS).sort((a, b) => a - b) };
  });
  return { debut, jours: HORIZON_JOURS, logements: out };
}

const enCache = unstable_cache(construire, ["hebergement-calendrier-v1"], { revalidate: 600, tags: ["hebergement-calendrier"] });

export async function calendrierPublic(): Promise<CalendrierPublic> {
  const debut = nowInMorocco().toISOString().slice(0, 10);
  try {
    return await enCache(debut);
  } catch (e) {
    // Sans calendrier, la recherche marche quand même : les dates restent vérifiées en direct.
    console.error("[hebergement] calendrier indisponible :", e instanceof Error ? e.message : e);
    return { debut, jours: HORIZON_JOURS, logements: [] };
  }
}
