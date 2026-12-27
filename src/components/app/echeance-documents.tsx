"use client";

import { useEffect, useState } from "react";
import { FileClock, FileCheck2, FileWarning } from "lucide-react";
import { cn } from "@/lib/utils";
import { nowInMorocco } from "@/lib/now";
import { calculerEcheance, type Echeance } from "@/lib/echeance-documents";
import { libelleProgression } from "@/lib/libelle-progression";

// Compte à rebours « fiche police + contrat à régler 24 h avant l'arrivée » (voir
// lib/echeance-documents.ts). Client pour que le temps restant avance tout seul sans recharger
// la page (même mécanique que Countdown : tic toutes les 30 s, suppressHydrationWarning parce
// que la seconde de rendu diffère entre serveur et navigateur).
//
// Deux présentations :
// - "ligne" : texte compact dans la ligne de résumé d'une carte d'agenda ("Fiche police + contrat
//   · 9 h restantes").
// - "pastille" : badge arrondi avec icône, pour le suivi des arrivées.
export function EcheanceDocuments({
  checkIn,
  ficheStatut,
  contratStatut,
  progression = null,
  variant = "ligne",
  className,
}: {
  checkIn: Date;
  ficheStatut: "complete" | "en_attente" | null;
  contratStatut: "signe" | "en_attente" | null;
  // « 5/6 passeports » : remplace alors « Fiche police » dans ce qui manque, comme dans la liste
  // « Avant l'arrivée » (une seule façon de le dire sur l'accueil).
  progression?: string | null;
  // "tuile" : deux lignes courtes pour une tuile étroite de l'agenda (ce qui manque, puis le délai).
  variant?: "ligne" | "pastille" | "tuile";
  className?: string;
}) {
  const [now, setNow] = useState(() => nowInMorocco());
  useEffect(() => {
    const interval = setInterval(() => setNow(nowInMorocco()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const e = calculerEcheance({ checkIn, ficheStatut, contratStatut }, now);
  const manquants = progression ? e.manquants.map((m) => (m === "Fiche police" ? libelleProgression(progression) : m)) : e.manquants;

  if (variant === "tuile") {
    const ton = cn(
      e.tone === "ok" && "text-emerald-700 dark:text-emerald-400",
      e.tone === "attente" && "text-amber-700 dark:text-amber-400",
      e.tone === "urgent" && "font-medium text-red-600 dark:text-red-400",
      e.tone === "neutre" && "text-muted-foreground"
    );
    // Limite J-1 dépassée (ou voyageur déjà là) : un bloc rouge plein, pas une ligne de texte parmi
    // les autres (Kamel, 2026-12-21 : « faut vraiment mettre l'urgence en valeur, faut qu'il
    // relance le client »). Même rouge que la bande « Relancer » de « Avant l'arrivée ».
    const enRetard = e.etat === "retard" || e.etat === "arrive";
    return (
      <span className={cn("flex min-w-0 max-w-full items-start gap-1", enRetard
          ? // Sur ordinateur (ligne par séjour), une pastille légère d'une seule ligne au lieu du pavé
            // rouge (Kamel, 2026-12-27) ; sur téléphone la tuile garde son bloc plein.
            "rounded-lg bg-red-600 px-2 py-1.5 font-semibold text-white @min-[44rem]:items-center @min-[44rem]:rounded-full @min-[44rem]:bg-red-500/10 @min-[44rem]:px-2.5 @min-[44rem]:py-1 @min-[44rem]:font-medium @min-[44rem]:text-red-700 @min-[44rem]:dark:text-red-400"
          : ton, className)} title={e.detail} suppressHydrationWarning>
        {icone(e, "mt-px h-3.5 w-3.5 shrink-0")}
        <span className="min-w-0 leading-tight">
          <span className={cn("line-clamp-2", enRetard && "@min-[44rem]:inline")} suppressHydrationWarning>
            {manquants.length > 0 ? manquants.join(" + ") : e.label}
          </span>
          {manquants.length > 0 ? (
            <span className={enRetard ? "block font-medium @min-[44rem]:inline @min-[44rem]:font-normal @min-[44rem]:before:content-['_·_']" : "block truncate font-normal opacity-80"} suppressHydrationWarning>
              {e.etat === "arrive" ? "Voyageur arrivé · à relancer" : enRetard ? `${e.label} · à relancer` : e.label}
            </span>
          ) : null}
        </span>
      </span>
    );
  }

  if (variant === "pastille") {
    return (
      <span
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
          e.tone === "ok" && "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400",
          e.tone === "attente" && "border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-400",
          e.tone === "urgent" && "border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-400",
          e.tone === "neutre" && "border-border bg-muted/40 text-foreground",
          className
        )}
        title={e.detail}
        suppressHydrationWarning
      >
        {icone(e, "h-3.5 w-3.5 shrink-0")}
        <span className="truncate" suppressHydrationWarning>
          {manquants.length > 0 ? `${manquants.join(" + ")} · ` : ""}
          {e.label}
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1",
        e.tone === "ok" && "text-emerald-700 dark:text-emerald-400",
        e.tone === "attente" && "text-amber-700 dark:text-amber-400",
        e.tone === "urgent" && "font-medium text-red-600 dark:text-red-400",
        e.tone === "neutre" && "text-muted-foreground",
        className
      )}
      title={e.detail}
      suppressHydrationWarning
    >
      {icone(e, "h-3 w-3 shrink-0")}
      <span className="truncate" suppressHydrationWarning>
        {manquants.length > 0 ? `${manquants.join(" + ")} · ` : ""}
        {e.label}
      </span>
    </span>
  );
}

function icone(e: Echeance, className: string) {
  if (e.etat === "ok") return <FileCheck2 className={className} />;
  if (e.tone === "urgent") return <FileWarning className={className} />;
  return <FileClock className={className} />;
}
