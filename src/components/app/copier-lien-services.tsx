"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { originApp } from "@/lib/app-origin";
import { actionRapideClass, actionRapideIconeClass, pastilleOutilClass } from "@/components/app/dashboard-ui";
import { copierTexte } from "@/lib/copier";

// Copie le lien de l'espace voyageur (/sejour/[id]) pour l'envoyer au client sur WhatsApp.
export function CopierLienServices({ reservationId, variant = "pastille" }: { reservationId: string; variant?: "pastille" | "action" }) {
  const [copie, setCopie] = useState(false);
  async function copier(e: React.MouseEvent) {
    e.preventDefault();
    const lien = `${originApp()}/sejour/${reservationId}`;
    try {
      await copierTexte(lien);
    } catch {
      window.prompt("Copiez le lien :", lien);
    }
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }
  if (variant === "action") {
    return (
      <button type="button" onClick={copier} className={actionRapideClass} title="Copier le lien de l'espace voyageur (services et activités) à envoyer au voyageur">
        <span className={actionRapideIconeClass}>{copie ? <Check className="text-emerald-600 dark:text-emerald-400" /> : <Link2 />}</span>
        <span className="max-w-full truncate">{copie ? "Copié" : "Lien séjour"}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={copier}
      className={pastilleOutilClass}
      title="Copier le lien services et activités à envoyer au voyageur"
    >
      {copie ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
      {copie ? "Lien copié" : "Lien services"}
    </button>
  );
}
