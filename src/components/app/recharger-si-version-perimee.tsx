"use client";

import { useEffect } from "react";
import { toast } from "sonner";

// Après une mise à jour de l'app, une page restée ouverte (surtout sur téléphone) garde les anciens
// identifiants d'actions serveur : le bouton échoue avec « Server Action … was not found on the
// server » (Kamel, 2026-12-15, en créant une intervention). On repère cette réponse (en-tête
// x-nextjs-action-not-found) et on recharge la page pour récupérer la nouvelle version, au lieu
// d'afficher une erreur technique. Garde-fou : un seul rechargement automatique par minute.
const CLE = "version-perimee-rechargee";

export function RechargerSiVersionPerimee() {
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const reponse = await original(...args);
      if (reponse.headers.get("x-nextjs-action-not-found") === "1") {
        const derniere = Number(sessionStorage.getItem(CLE) ?? 0);
        if (Date.now() - derniere > 60_000) {
          sessionStorage.setItem(CLE, String(Date.now()));
          toast.info("Nouvelle version de l'app : rechargement… Recommence ensuite ton action.");
          setTimeout(() => window.location.reload(), 1500);
        }
      }
      return reponse;
    };
    return () => {
      window.fetch = original;
    };
  }, []);
  return null;
}
