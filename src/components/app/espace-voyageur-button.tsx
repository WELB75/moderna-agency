"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { originApp } from "@/lib/app-origin";
import { cn } from "@/lib/utils";
import { copierTexte } from "@/lib/copier";

// Adresse de l'espace voyageur : l'identifiant de la réservation, rien à créer au préalable
// (contrairement au lien fiche police, voir lien-client-button.tsx).
export function lienEspaceVoyageur(reservationId: string): string {
  return `${originApp()}/sejour/${reservationId}`;
}

// Le lien seul, sans message (le message tout prêt est « Message de bienvenue ») — pour l'envoyer à la main (Kamel, 2026-12-07 : "on sait jamais").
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
      await copierTexte(url);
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
