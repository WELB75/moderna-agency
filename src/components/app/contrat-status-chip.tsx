"use client";

import Link from "@/components/app/link";
import { useState } from "react";
import { ChevronRight, Copy, FileSignature } from "lucide-react";
import { ligneBlocClass } from "@/components/app/dashboard-ui";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { copierLienClient } from "@/components/app/lien-client-button";

// Conditions de séjour d'une réservation. Signées : ouvre le contrat. Pas encore signées : un clic
// copie le lien unique du client (/g/[fiche]), qui fait remplir la fiche police si besoin puis
// signer les conditions déjà pré-remplies — plus aucun formulaire à remplir à la main (Kamel,
// 2026-10-23 : « tout doit se remplir seul et ils ont juste à signer »).
export function ContratStatusChip({
  contratId,
  contratStatut,
  reservationId,
  ficheId = null,
  variant = "chip",
}: {
  // "ligne" : ligne d'un bloc groupé de la fiche d'un séjour (libellé à gauche, état à droite).
  variant?: "chip" | "ligne";
  contratId: string | null;
  contratStatut: "signe" | "en_attente" | null;
  villaId?: string | null;
  reservationId: string;
  ficheId?: string | null;
}) {
  const [enCours, setEnCours] = useState(false);
  const done = contratStatut === "signe";
  const ligne = variant === "ligne";
  const contenuLigne = (
    <>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", done ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400")}>
        <FileSignature className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">Conditions de séjour</span>
        {done ? null : <span className="block truncate text-xs text-muted-foreground">Toucher pour copier le lien du client</span>}
      </span>
      <span className={cn("shrink-0 text-[0.8125rem]", done ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400")}>{done ? "Signé" : "À signer"}</span>
      {done ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden /> : <Copy className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />}
    </>
  );
  const classes = ligne ? ligneBlocClass : cn(
    "flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
    done
      ? "border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 dark:border-emerald-500/20"
      : "border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10 dark:border-amber-500/20"
  );
  const contenu = (
    <>
      <FileSignature className={cn("h-3.5 w-3.5 shrink-0", done ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")} />
      <span className="min-w-0 truncate">
        <span className="text-muted-foreground">Conditions · </span>
        <span className="font-medium text-foreground">{done ? "Signé" : "À signer"}</span>
        {done ? null : <span className="text-muted-foreground"> · copier le lien</span>}
      </span>
    </>
  );

  if (done && contratId) {
    return (
      <Link href={`/contrats/${contratId}`} className={classes}>
        {ligne ? contenuLigne : contenu}
      </Link>
    );
  }

  async function copier() {
    setEnCours(true);
    try {
      await copierLienClient(reservationId, ficheId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de créer le lien.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <button type="button" onClick={copier} disabled={enCours} className={cn(classes, "text-left disabled:opacity-60")} title="Copier le lien client (fiche police + signature des conditions)">
      {ligne ? contenuLigne : contenu}
    </button>
  );
}
