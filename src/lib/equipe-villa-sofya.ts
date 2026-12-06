import { and, eq, inArray } from "drizzle-orm";
import type { getDb } from "@/db";
import { personnelAffectations } from "@/db/schema";

// Villa Sofya (n°13) : l'équipe de la villa est fixe, décision de Kamel du 2026-12-01.
// - Par défaut, Khaoula est la femme de ménage du séjour. Gratuit : le ménage pendant le séjour est
//   compris dans l'offre (voir VILLAS_MENAGE_INCLUS, compta-reservation.ts), ni facturé au client
//   ni payé en plus par l'agence.
// - Dès que le client demande une cuisinière (Khaoula, payée, supplément cuisine facturé),
//   Ghizlaine prend le ménage du séjour pour tout le séjour, toujours compris dans l'offre.
// Première version du jour avec les deux rôles inversés, corrigée par Kamel le même jour.
// Les ids sont ceux de la table personnel : chaque personne y a une fiche ménage ET une fiche
// cuisine, d'où quatre ids pour deux personnes.
export const VILLA_SOFYA_ID = "bf33c8ba-2f65-4a09-bedd-870646fcdd08";
const KHAOULA_MENAGE = "5c021a5d-a7fe-4767-b23b-8e44715801f3";
const KHAOULA_CUISINE = "adee8607-ab51-409f-98f9-1354a45b5d92";
const GHIZLAINE_MENAGE = "615a71d6-ef29-4eb1-8c93-14588c9027fe";
const GHIZLAINE_CUISINE = "ab768c2a-63ea-4dcd-a525-2043e5f86be8";

type Db = ReturnType<typeof getDb>;

// Remet l'équipe de la villa en accord avec la règle ci-dessus, pour chaque séjour donné.
// Idempotent, et ne touche jamais une affectation déjà confirmée faite ou payée.
export async function synchroniserEquipeSofya(db: Db, reservationIds: string[]): Promise<boolean> {
  if (reservationIds.length === 0) return false;
  const lignes = await db
    .select({
      id: personnelAffectations.id,
      reservationId: personnelAffectations.reservationId,
      personnelId: personnelAffectations.personnelId,
      moment: personnelAffectations.moment,
      faitAt: personnelAffectations.faitAt,
      payeAt: personnelAffectations.payeAt,
    })
    .from(personnelAffectations)
    .where(inArray(personnelAffectations.reservationId, reservationIds));

  let modifie = false;
  for (const reservationId of reservationIds) {
    const siennes = lignes.filter((l) => l.reservationId === reservationId);
    const menageSejour = siennes.filter((l) => l.moment === "sejour");
    const cuisine = siennes.filter((l) => l.personnelId === KHAOULA_CUISINE || l.personnelId === GHIZLAINE_CUISINE || l.moment === "unique");
    const aCuisiniere = cuisine.length > 0;

    if (!aCuisiniere) {
      if (menageSejour.length === 0) {
        await db.insert(personnelAffectations).values({ reservationId, personnelId: KHAOULA_MENAGE, moment: "sejour" }).onConflictDoNothing();
        modifie = true;
      }
      continue;
    }

    // Une cuisinière est demandée : si c'est Khaoula, elle quitte le ménage et Ghizlaine le reprend.
    if (!cuisine.some((l) => l.personnelId === KHAOULA_CUISINE)) continue;
    const khaoulaMenage = menageSejour.find((l) => l.personnelId === KHAOULA_MENAGE);
    if (khaoulaMenage && !khaoulaMenage.faitAt && !khaoulaMenage.payeAt) {
      await db.delete(personnelAffectations).where(and(eq(personnelAffectations.id, khaoulaMenage.id)));
      modifie = true;
    }
    if (!menageSejour.some((l) => l.personnelId === GHIZLAINE_MENAGE)) {
      await db.insert(personnelAffectations).values({ reservationId, personnelId: GHIZLAINE_MENAGE, moment: "sejour" }).onConflictDoNothing();
      modifie = true;
    }
  }
  return modifie;
}

// Ménage pendant le séjour à la Villa Sofya : compris dans l'offre, donc ni facturé au client ni
// payé en plus par l'agence (règle ci-dessus). Règle unique, utilisée partout où ce ménage ne doit
// pas peser sur la caisse : cash à prévoir (fiche réservation, dashboard) et coûts du séjour
// (« Où va l'argent », rapport compta). Le ménage de départ, lui, reste payé normalement.
export function menageInclusDansOffre(a: { villaId: string | null; role: string; moment: string }): boolean {
  return a.villaId === VILLA_SOFYA_ID && a.role === "menage" && a.moment === "sejour";
}
