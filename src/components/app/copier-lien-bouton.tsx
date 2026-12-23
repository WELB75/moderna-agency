"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

// Copie l'adresse de la page (ou celle donnée) pour la partager aux futurs clients.
export function CopierLienBouton({ chemin, libelle = "Copier le lien" }: { chemin?: string; libelle?: string }) {
  const [fait, setFait] = useState(false);
  async function copier() {
    const url = chemin ? new URL(chemin, window.location.origin).toString() : window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Copiez ce lien :", url);
    }
    setFait(true);
    setTimeout(() => setFait(false), 2000);
  }
  return (
    <button type="button" onClick={copier} aria-label={libelle} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#dddddd] bg-white px-3.5 text-sm font-medium text-[#222222] active:bg-[#f7f7f7]">
      {fait ? <Check className="size-4 text-[#660033]" /> : <Link2 className="size-4" />}
      {fait ? "Lien copié" : libelle}
    </button>
  );
}
