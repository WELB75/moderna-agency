import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { differenceInCalendarDays } from "date-fns";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { assurerTableLignes, chargerContexteOptions, lignesDeLaReservation } from "@/lib/compta-reservation";
import { cleLigneExtra, deviseDeLigne, montantLigne, suggererLignes, type LigneFacture } from "@/lib/compta-reservation-format";
import { assurerTableEncaissements, paiementsExtrasDeLaReservation } from "@/lib/encaissements-db";
import { synchroniserVentesExtras } from "@/lib/extras-ventes-db";
import { assurerColonnesExtras } from "@/lib/extras-paiement";
import { eurDepuisMad, madDepuisEur } from "@/lib/services-catalogue";
import { grouperDemandes, ligneDuGroupe, quantiteEtPrix } from "@/lib/extras-demandes-regles";

// Met la fiche d'un séjour en accord avec les demandes du voyageur (règles dans
// extras-demandes-regles.ts). Rejouable sans risque : chaque paiement Stripe n'est noté qu'une fois.
// - demande confirmée avec un prix : la ligne d'extra existe (créée ici, sauf si l'équipe l'a déjà
//   saisie : sa saisie n'est jamais modifiée) ;
// - payée par Stripe : encaissement « carte », à l'heure du paiement ;
// - réglée sur place : le voyageur n'a plus de bouton de paiement (pas de double paiement).
// Ne lève jamais : une fiche en retard ne doit pas faire échouer le paiement du voyageur.
export async function synchroniserExtrasDemandes(reservationId: string): Promise<void> {
  try {
    await Promise.all([assurerColonnesExtras(), assurerTableLignes(), assurerTableEncaissements()]);
    const db = getDb();
    const demandes = await db.select().from(demandesServices).where(eq(demandesServices.reservationId, reservationId));
    const [resa] = await db.select({ checkIn: reservations.checkIn, checkOut: reservations.checkOut }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
    if (!resa) return;
    const nuits = Math.max(1, differenceInCalendarDays(new Date(resa.checkOut), new Date(resa.checkIn)));
    const groupes = grouperDemandes(demandes);
    let lignes = await lignesDeLaReservation(reservationId);
    let change = false;

    // Lignes créées par une demande qui n'existe plus (annulée, refusée) et sans rien d'encaissé.
    const paiements = await paiementsExtrasDeLaReservation(reservationId);
    for (const l of lignes.filter((x) => x.demandeAuto)) {
      const encore = groupes.some((g) => ligneDuGroupe(lignes, g) === l);
      if (encore || paiements.some((p) => p.cle === cleLigneExtra(l))) continue;
      await db.execute(sql`DELETE FROM reservation_lignes WHERE id = ${l.id}`);
      change = true;
    }

    for (const g of groupes) {
      const ligne = ligneDuGroupe(lignes, g);
      const { quantite, prixUnitaire } = quantiteEtPrix(g.totalMad, g.categorie === "piscine" ? nuits : g.jours);
      if (!ligne) {
        // Première ligne d'un séjour : on pose d'abord le loyer, sinon le total facturé le perdrait.
        if (lignes.length === 0) {
          const ctx = await chargerContexteOptions(reservationId);
          const base: LigneFacture[] = ctx ? suggererLignes({ loyerTotal: ctx.loyerTotal, fraisMenage: ctx.fraisMenage, nuits: ctx.nuits }) : [];
          for (const [i, b] of base.entries()) {
            await db.execute(sql`INSERT INTO reservation_lignes (reservation_id, categorie, libelle, quantite, prix_unitaire, ordre, devise) VALUES (${reservationId}, ${b.categorie}, ${b.libelle}, ${b.quantite}, ${b.prixUnitaire}, ${i}, ${b.devise ?? null})`);
          }
        }
        await db.execute(sql`
          INSERT INTO reservation_lignes (reservation_id, categorie, libelle, quantite, prix_unitaire, ordre, devise, demande_auto)
          VALUES (${reservationId}, ${g.categorie}, ${g.libelle}, ${quantite}, ${prixUnitaire}, 100, 'MAD', true)
        `);
        change = true;
      } else if (ligne.demandeAuto && montantLigne(ligne) !== g.totalMad) {
        await db.execute(sql`UPDATE reservation_lignes SET quantite = ${quantite}, prix_unitaire = ${prixUnitaire} WHERE id = ${ligne.id}`);
        change = true;
      }
    }
    if (change) lignes = await lignesDeLaReservation(reservationId);

    const [devises] = await db.select({ devise: reservations.devisePaiement }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
    for (const g of groupes) {
      const ligne = ligneDuGroupe(lignes, g);
      if (!ligne) continue;
      const devise = deviseDeLigne(ligne, devises?.devise || "EUR");
      const cle = cleLigneExtra(ligne);
      for (const d of g.demandes.filter((x) => x.paiementStatut === "payee")) {
        const montant = devise === "EUR" ? eurDepuisMad(d.montantMad!) : d.montantMad!;
        const payeeAt = demandes.find((x) => x.id === d.id)?.payeeAt ?? new Date();
        await db.execute(sql`
          INSERT INTO reservation_encaissements (reservation_id, montant, devise, moyen, montant_devise_resa, devise_comptee, objet, cle_ligne, par, created_at, demande_id)
          VALUES (${reservationId}, ${montant}, ${devise}, 'carte', ${montant}, ${devise}, 'extra', ${cle}, 'Stripe', ${new Date(payeeAt).toISOString()}, ${d.id})
          ON CONFLICT (demande_id) WHERE demande_id IS NOT NULL DO NOTHING
        `);
      }

      // Espèces ou virement déjà reçus en entier : plus de paiement en ligne (et l'inverse si on les retire).
      const surPlace = paiements.filter((p) => p.cle === cle && p.par !== "Stripe").reduce((s, p) => s + (p.devise === "EUR" ? madDepuisEur(p.montant) : p.montant), 0);
      const totalLigneMad = devise === "EUR" ? madDepuisEur(montantLigne(ligne)) : montantLigne(ligne);
      const reglee = surPlace > 0 && surPlace >= Math.min(totalLigneMad, g.totalMad);
      const ids = g.demandes.filter((x) => x.paiementStatut === (reglee ? "a_payer" : "non_demande")).map((x) => x.id);
      if (ids.length > 0) {
        await db.update(demandesServices).set({ paiementStatut: reglee ? "non_demande" : "a_payer" }).where(and(inArray(demandesServices.id, ids), eq(demandesServices.reservationId, reservationId)));
      }
    }
    if (change) await synchroniserVentesExtras(reservationId, { sansVendeur: true });
  } catch (e) {
    console.error("[extras-demandes] fiche non mise à jour :", reservationId, e);
  }
}
