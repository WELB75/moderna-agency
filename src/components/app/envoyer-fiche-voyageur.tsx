"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { createGendarmerieForm } from "@/lib/actions/gendarmerie";
import { buildEspaceMessage } from "@/lib/message-templates";
import { CopierLienSejourButton, lienEspaceVoyageur } from "@/components/app/espace-voyageur-button";
import { MessageLangueButton } from "@/components/app/message-langue-button";

// Envoyer ou copier la fiche voyageur (espace séjour) depuis le bloc « Espace voyageur » de la
// réservation (Kamel, 2026-12-24). Message court avec le lien, dans la langue du voyageur : WhatsApp
// si on a son numéro, sinon copié pour la conversation Airbnb / Booking.
export function EnvoyerFicheVoyageur({
  reservationId,
  villaId,
  phone,
  guestName,
  ficheId,
  appartement,
}: {
  reservationId: string;
  villaId: string | null;
  phone: string | null;
  guestName: string;
  ficheId: string | null;
  appartement: boolean;
}) {
  const [fiche, setFiche] = useState(ficheId);

  // La fiche police doit exister pour apparaître dans l'espace voyageur.
  async function preparer() {
    if (fiche || !villaId) return;
    const creee = await createGendarmerieForm(reservationId, villaId);
    setFiche(creee.id);
  }

  return (
    <div className="flex flex-wrap gap-2 max-md:[&_button]:h-10">
      <MessageLangueButton
        reservationId={reservationId}
        phone={phone}
        icon={Send}
        label={phone ? "Envoyer sur WhatsApp" : "Copier le message"}
        avant={preparer}
        build={(lang) => buildEspaceMessage(guestName, lienEspaceVoyageur(reservationId), lang, appartement)}
      />
      <CopierLienSejourButton reservationId={reservationId} label="Copier le lien" />
    </div>
  );
}
