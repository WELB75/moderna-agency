"use server";

import { auth } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { domaines, gendarmerieForms, reservations, villas } from "@/db/schema";
import { createGendarmerieForm } from "@/lib/actions/gendarmerie";
import { marquerMessageEnvoye } from "@/lib/actions/reservations";
import { buildArrivalMessage } from "@/lib/message-templates";
import { nowInMorocco } from "@/lib/now";
import { toWhatsAppUrl } from "@/lib/phone";
import { originApp } from "@/lib/app-origin";

// Lien WhatsApp du message de bienvenue, ouvert dès la validation d'une réservation directe
// (Kamel, 2027-01-02). Même texte que le bouton « Message de bienvenue » de la réservation.
export async function preparerBienvenue(reservationId: string): Promise<string | null> {
  await auth.protect();
  const [r] = await getDb()
    .select({
      guestName: reservations.guestName,
      phone: reservations.guestPhone,
      checkIn: reservations.checkIn,
      villaId: reservations.villaId,
      type: villas.type,
      repas: villas.repasInclusDansLoyer,
      maps: domaines.mapsUrl,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .leftJoin(domaines, eq(villas.domaineId, domaines.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r?.phone) return null;

  // La fiche doit exister pour apparaître dans l'espace voyageur.
  const [fiche] = await getDb()
    .select({ statut: gendarmerieForms.statut })
    .from(gendarmerieForms)
    .where(eq(gendarmerieForms.reservationId, reservationId))
    .orderBy(desc(gendarmerieForms.createdAt))
    .limit(1);
  if (!fiche) await createGendarmerieForm(reservationId, r.villaId);

  const message = buildArrivalMessage(r.guestName, r.checkIn, nowInMorocco(), `${originApp()}/sejour/${reservationId}`, fiche?.statut !== "complete", "fr", r.repas ?? false, r.type === "appartement", Boolean(r.maps));
  await marquerMessageEnvoye(reservationId, "arrivee");
  return toWhatsAppUrl(r.phone, message);
}
