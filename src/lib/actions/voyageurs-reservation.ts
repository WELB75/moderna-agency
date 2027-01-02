"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { gendarmerieForms, gendarmerieOccupants, reservations } from "@/db/schema";
import { createGendarmerieForm, type OccupantInput } from "@/lib/actions/gendarmerie";
import { ajouterPhotosEnfantsPublic, enregistrerOccupantPublic } from "@/lib/actions/gendarmerie-progressif";
import { assurerTableLignes, chargerContexteOptions, lignesDeLaReservation } from "@/lib/compta-reservation";
import { suggererLignes } from "@/lib/compta-reservation-format";
import { synchroniserVentesExtras } from "@/lib/extras-ventes-db";
import { estMineur } from "@/lib/voyageurs-age";
import { tracer } from "@/lib/journal";

// Voyageurs ajoutés par l'équipe depuis la réservation (Kamel, 2027-01-02 : « facile pour Mohamed
// et Imane ») : nombre de personnes, supplément à encaisser, puis photo de chaque pièce.

async function ficheDeLaReservation(reservationId: string) {
  const [f] = await getDb()
    .select({ id: gendarmerieForms.id, statut: gendarmerieForms.statut })
    .from(gendarmerieForms)
    .where(eq(gendarmerieForms.reservationId, reservationId))
    .orderBy(desc(gendarmerieForms.createdAt))
    .limit(1);
  return f ?? null;
}

function entier(v: number, min: number): number {
  return Math.min(30, Math.max(min, Math.floor(Number(v) || 0)));
}

export async function modifierVoyageurs(
  reservationId: string,
  saisie: { adultes: number; enfants: number; supplement: string; devise: string }
): Promise<void> {
  await auth.protect();
  const user = await currentUser();
  const adultes = entier(saisie.adultes, 1);
  const enfants = entier(saisie.enfants, 0);
  const supplement = Number(String(saisie.supplement).replace(",", ".")) || 0;
  if (supplement < 0 || supplement > 100_000) throw new Error("Supplément invalide.");
  const devise = saisie.devise === "EUR" ? "EUR" : "MAD";

  const db = getDb();
  const [r] = await db
    .select({ nom: reservations.guestName, villaId: reservations.villaId, adultes: reservations.nbAdultes, enfants: reservations.nbEnfants })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) throw new Error("Réservation introuvable.");
  await db
    .update(reservations)
    .set({ nbAdultes: adultes, nbEnfants: enfants, guestsCount: adultes + enfants, updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));

  // La fiche police suit : plus d'adultes qu'enregistrés, elle redevient à compléter.
  const fiche = await ficheDeLaReservation(reservationId);
  if (fiche) {
    const occupants = await db.select({ id: gendarmerieOccupants.id }).from(gendarmerieOccupants).where(eq(gendarmerieOccupants.formId, fiche.id));
    await db
      .update(gendarmerieForms)
      .set({
        nbAdultesPrevu: adultes,
        nbEnfantsPrevu: enfants,
        ...(fiche.statut === "complete" && occupants.length < adultes ? { statut: "en_attente", completedAt: null } : {}),
      })
      .where(eq(gendarmerieForms.id, fiche.id));
  }

  if (supplement > 0) {
    await assurerTableLignes();
    // Rien de détaillé encore : la ligne du séjour d'abord, pour que le total reste juste.
    if ((await lignesDeLaReservation(reservationId)).length === 0) {
      const ctx = await chargerContexteOptions(reservationId);
      const base = ctx ? suggererLignes({ loyerTotal: ctx.loyerTotal, fraisMenage: ctx.fraisMenage, nuits: ctx.nuits }) : [];
      for (const [i, b] of base.entries()) {
        await db.execute(sql`INSERT INTO reservation_lignes (reservation_id, categorie, libelle, quantite, prix_unitaire, ordre, devise) VALUES (${reservationId}, ${b.categorie}, ${b.libelle}, ${b.quantite}, ${b.prixUnitaire}, ${i}, ${b.devise ?? null})`);
      }
    }
    await db.execute(sql`
      INSERT INTO reservation_lignes (reservation_id, categorie, libelle, quantite, prix_unitaire, ordre, devise)
      VALUES (${reservationId}, 'autre', ${"Supplément voyageurs"}, 1, ${supplement}, 100, ${devise})
    `);
    await synchroniserVentesExtras(reservationId);
  }

  await tracer({
    categorie: "reservation",
    action: "voyageurs_modifies",
    libelle: "Voyageurs modifiés",
    resume: `${r.nom} : ${r.adultes ?? 0} adulte(s) et ${r.enfants ?? 0} enfant(s) → ${adultes} et ${enfants}${supplement > 0 ? `, supplément ${supplement} ${devise === "EUR" ? "€" : "DH"}` : ""}`,
    villaId: r.villaId,
    reservationId,
    auteur: { type: "humain" as const, id: user?.id ?? null, nom: user?.fullName ?? "Équipe", email: null },
  });
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/dashboard");
}

export async function ajouterPiece(reservationId: string, occupant: OccupantInput): Promise<{ nom: string; enfant: boolean }> {
  await auth.protect();
  const [r] = await getDb()
    .select({ villaId: reservations.villaId, checkIn: reservations.checkIn })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) throw new Error("Réservation introuvable.");
  const fiche = (await ficheDeLaReservation(reservationId)) ?? (await createGendarmerieForm(reservationId, r.villaId));
  const nom = `${occupant.prenom} ${occupant.nom}`.trim();
  const enfant = estMineur(occupant.dateNaissance, new Date(r.checkIn));
  if (enfant) {
    await ajouterPhotosEnfantsPublic(fiche.id, [occupant.photoPieceUrl]);
  } else {
    if (!nom) throw new Error("Nom illisible : reprenez la photo, ou ouvrez la fiche pour saisir à la main.");
    await enregistrerOccupantPublic(fiche.id, "fr", { ...occupant, signatureNom: "", signatureImage: "" });
  }
  revalidatePath(`/reservations/${reservationId}`);
  return { nom: nom || "Enfant", enfant };
}
