"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { auteurConnecte, journaliser } from "@/lib/journal";
import { assurerTableProlongations, transfererMenageDepart, trouverOrigine } from "@/lib/prolongations";

// Bouton « C'est une prolongation » de la fiche d'une arrivée (Fouad, 2026-12-21). Marquer suffit :
// plus de fiche police, de contrat, de compte à rebours ni de message de bienvenue pour ce séjour,
// et le ménage de fin de séjour du premier départ passe au nouveau départ (un seul ménage, rien de
// refacturé au client). « Ce n'est pas une prolongation » retire le marqueur.

const jjmm = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export async function marquerProlongation(reservationId: string): Promise<{ message: string }> {
  await auth.protect();
  if (!/^[0-9a-f-]{36}$/i.test(reservationId)) throw new Error("Réservation inconnue.");
  const db = getDb();
  const [r] = await db
    .select({
      id: reservations.id,
      villaId: reservations.villaId,
      villaNom: villas.nom,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      guestName: reservations.guestName,
      guestPhone: reservations.guestPhone,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) throw new Error("Réservation introuvable.");

  await assurerTableProlongations();
  const origine = await trouverOrigine(r);
  const auteur = await auteurConnecte();
  await db.execute(sql`
    INSERT INTO prolongations_marquees (reservation_id, origine_id, marque_par)
    VALUES (${r.id}, ${origine?.id ?? null}, ${auteur.nom})
    ON CONFLICT (reservation_id) DO UPDATE SET origine_id = EXCLUDED.origine_id, marque_par = EXCLUDED.marque_par, marque_le = now()
  `);

  let menage = "";
  if (origine) {
    try {
      const { deplaces, retires } = await transfererMenageDepart(origine.id, r.id);
      if (deplaces > 0) menage = ` Le ménage du ${jjmm(origine.checkOut)} passe au ${jjmm(r.checkOut)} : préviens-la du nouveau jour.`;
      else if (retires > 0) menage = ` Le ménage du ${jjmm(origine.checkOut)} est retiré : un seul ménage, au ${jjmm(r.checkOut)}.`;
    } catch (err) {
      console.error("Prolongation : ménage du premier départ non déplacé", err);
      menage = " Attention : le ménage du premier départ n'a pas pu être retiré, vérifie-le.";
    }
  }

  await journaliser({
    action: "prolongation_marquee",
    libelle: "Marquée comme prolongation",
    auteur,
    reservationId: r.id,
    villaId: r.villaId,
    villaNom: r.villaNom,
    resume: `${r.guestName} · prolongation${origine ? ` du séjour terminé le ${jjmm(origine.checkOut)}` : ""} : ni fiche police, ni contrat, un seul ménage de fin de séjour.${menage}`,
  });
  revaliderTout();
  return { message: `Prolongation enregistrée : plus de documents ni de compte à rebours.${menage}` };
}

export async function retirerProlongation(reservationId: string): Promise<void> {
  await auth.protect();
  if (!/^[0-9a-f-]{36}$/i.test(reservationId)) throw new Error("Réservation inconnue.");
  await assurerTableProlongations();
  const db = getDb();
  await db.execute(sql`DELETE FROM prolongations_marquees WHERE reservation_id = ${reservationId}`);
  const [r] = await db
    .select({ guestName: reservations.guestName, villaId: reservations.villaId, villaNom: villas.nom })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  await journaliser({
    action: "prolongation_retiree",
    libelle: "N'est plus une prolongation",
    auteur: await auteurConnecte(),
    reservationId,
    villaId: r?.villaId ?? null,
    villaNom: r?.villaNom ?? null,
    resume: `${r?.guestName ?? "Séjour"} : redevient une arrivée normale (documents et compte à rebours).`,
  });
  revaliderTout();
}

function revaliderTout() {
  revalidatePath("/dashboard");
  revalidatePath("/reservations");
  revalidatePath("/personnel");
}
