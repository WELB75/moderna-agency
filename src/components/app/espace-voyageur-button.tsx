"use client";

import { useState } from "react";
import { Check, Copy, House } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MessageLangueButton } from "@/components/app/message-langue-button";
import { buildEspaceVoyageurMessage } from "@/lib/message-templates";
import { originApp } from "@/lib/app-origin";
import { cn } from "@/lib/utils";

// Adresse de l'espace voyageur : l'identifiant de la réservation, rien à créer au préalable
// (contrairement au lien fiche police, voir lien-client-button.tsx).
export function lienEspaceVoyageur(reservationId: string): string {
  return `${originApp()}/sejour/${reservationId}`;
}

// Envoie au voyageur (WhatsApp, ou copie pour la conversation Airbnb / Booking) le message qui
// explique son espace, avec son lien. Langue déduite de ses messages, voir MessageLangueButton.
export function EspaceVoyageurButton({
  reservationId,
  phone,
  guestName,
  villaNom,
  prominent,
}: {
  reservationId: string;
  phone: string | null;
  guestName: string;
  villaNom: string;
  prominent?: boolean;
}) {
  return (
    <MessageLangueButton
      reservationId={reservationId}
      phone={phone}
      icon={House}
      label="Message espace voyageur"
      build={(lang) => buildEspaceVoyageurMessage(guestName, villaNom, lienEspaceVoyageur(reservationId), lang)}
      prominent={prominent}
      copieToast="Message copié : colle-le dans la conversation de la plateforme."
    />
  );
}

// Le lien seul, sans message — pour l'envoyer à la main (Kamel, 2026-12-07 : "on sait jamais").
export function CopierLienSejourButton({
  reservationId,
  label = "Copier le lien du séjour",
  iconOnly = false,
  className,
}: {
  reservationId: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const [copie, setCopie] = useState(false);

  async function copier() {
    const url = lienEspaceVoyageur(reservationId);
    try {
      await navigator.clipboard.writeText(url);
      setCopie(true);
      setTimeout(() => setCopie(false), 2500);
      toast.success("Lien de l'espace voyageur copié.");
    } catch {
      toast.message("Copie impossible, voici le lien :", { description: url, duration: 15000 });
    }
  }

  const icone = copie ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />;
  if (iconOnly) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={copier}
        className={cn("shrink-0 max-md:size-11", className)}
        aria-label={label}
        title={label}
      >
        {icone}
      </Button>
    );
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={copier} className={cn("max-md:h-10", className)}>
      {icone}
      {label}
    </Button>
  );
}
