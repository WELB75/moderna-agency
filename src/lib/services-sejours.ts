import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personnel, personnelAffectations } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { eq } from "drizzle-orm";
import { repasDesReservations } from "@/lib/cuisine-repas";
import { LIBELLE_REPAS, REPAS } from "@/lib/cuisine-repas-format";

// « Il a pris quoi, le voyageur ? » (question des propriétaires, Kamel 2026-12-28) : ce que chaque
// séjour a pris (cuisinière, ménage pendant le séjour, piscine chauffée, autres services), sans
// aucun prix. Une source illisible est ignorée plutôt que de casser la page.
export async function servicesDesSejours(ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (ids.length === 0) return out;
  const db = getDb();
  const liste = sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `);
  const ajouter = (id: string, texte: string) => {
    const l = out.get(id) ?? [];
    if (!l.includes(texte)) out.set(id, [...l, texte]);
  };
  const lire = async <T>(requete: () => Promise<T>, defaut: T): Promise<T> => {
    try {
      return await requete();
    } catch (e) {
      console.error("[services-sejours]", e);
      return defaut;
    }
  };
  const lignesDe = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] } | null)?.rows ?? []));

  const [repas, affectations, joursMenage, lignes, demandes] = await Promise.all([
    repasDesReservations(ids),
    lire(
      () =>
        db
          .select({ id: personnelAffectations.reservationId, role: personnel.role, moment: personnelAffectations.moment })
          .from(personnelAffectations)
          .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
          .where(inArray(personnelAffectations.reservationId, ids)),
      []
    ),
    lire(async () => lignesDe(await db.execute(sql`SELECT reservation_id, count(*)::int AS n FROM menage_jours WHERE reservation_id IN (${liste}) GROUP BY 1`)) as { reservation_id: string; n: number }[], []),
    lire(async () => lignesDe(await db.execute(sql`SELECT reservation_id, categorie, libelle, quantite FROM reservation_lignes WHERE reservation_id IN (${liste}) AND categorie NOT IN ('sejour', 'menage') ORDER BY ordre`)) as { reservation_id: string; categorie: string; libelle: string; quantite: string }[], []),
    lire(() => db.select({ id: demandesServices.reservationId, libelle: demandesServices.serviceLabel, statut: demandesServices.statut }).from(demandesServices).where(inArray(demandesServices.reservationId, ids)), []),
  ]);

  for (const id of ids) {
    const siens = repas.get(id) ?? [];
    const detail = REPAS.map((r) => ({ r, n: siens.filter((l) => l.repas === r).length }))
      .filter((x) => x.n > 0)
      .map((x) => `${x.n} ${LIBELLE_REPAS[x.r].toLowerCase()}${x.n > 1 && x.r !== "petit_dejeuner" ? "s" : ""}`);
    if (detail.length) ajouter(id, `Cuisinière (${detail.join(", ")})`);
    else if (affectations.some((a) => a.id === id && a.role === "cuisine") || lignes.some((l) => l.reservation_id === id && l.categorie === "cuisine")) ajouter(id, "Cuisinière");

    const jours = joursMenage.find((j) => j.reservation_id === id)?.n ?? 0;
    if (jours > 0) ajouter(id, `Ménage pendant le séjour (${jours} jour${jours > 1 ? "s" : ""})`);
    else if (affectations.some((a) => a.id === id && a.role === "menage" && a.moment === "sejour") || lignes.some((l) => l.reservation_id === id && l.categorie === "menage_journalier")) ajouter(id, "Ménage pendant le séjour");
  }
  for (const l of lignes) {
    if (l.categorie === "cuisine" || l.categorie === "menage_journalier") continue;
    if (l.categorie === "piscine") ajouter(l.reservation_id, "Piscine chauffée");
    else if (l.libelle.trim()) ajouter(l.reservation_id, l.libelle.trim());
  }
  for (const d of demandes) {
    if (d.statut === "confirmee" || d.statut === "terminee") ajouter(d.id, d.libelle);
  }
  return out;
}
