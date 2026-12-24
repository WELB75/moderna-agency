"use client";

import { ShoppingBasket } from "lucide-react";
import { MessageLangueButton } from "@/components/app/message-langue-button";
import { petitDejOffert } from "@/lib/petit-dej-offert";
import { buildCuisineCoursesMessage } from "@/lib/message-templates";

// Langue automatique d'après les messages du voyageur (voir MessageLangueButton).
export function CuisineCoursesMessageButton({
  reservationId,
  phone,
  guestName,
  prominent,
  envoyeAt,
  villaId,
}: {
  reservationId: string;
  phone: string;
  guestName: string;
  prominent?: boolean;
  envoyeAt?: Date | null;
  villaId: string | null;
}) {
  return (
    <MessageLangueButton
      reservationId={reservationId}
      phone={phone}
      icon={ShoppingBasket}
      label="Message courses"
      type="cuisine"
      build={(lang) => buildCuisineCoursesMessage(guestName, lang, petitDejOffert(villaId))}
      prominent={prominent}
      envoyeAt={envoyeAt}
    />
  );
}
