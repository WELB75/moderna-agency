"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, FileText } from "lucide-react";
import { ligneBlocClass } from "@/components/app/dashboard-ui";
import { createGendarmerieForm } from "@/lib/actions/gendarmerie";
import { cn } from "@/lib/utils";

// Même rendu que StatusChip, mais cliquable : emmène directement sur le formulaire (page /g/[id]
// où il suffit de prendre le passeport en photo) plutôt que d'obliger à retrouver la fiche
// ailleurs — Kamel, 2026-09-01 : "je veux que quand on clic dessus ça nous renvoie direct au
// formulaire [...] j'ai juste a mettre le passeport". Si aucune fiche n'existe encore pour cette
// réservation, on la crée à la volée avant de naviguer (même geste que le bouton "Message
// d'arrivée", qui fait déjà cette création à la demande).
export function FichePoliceStatusChip({
  reservationId,
  villaId,
  ficheId,
  ficheStatut,
  progression = null,
  variant = "chip",
}: {
  // "ligne" : ligne d'un bloc groupé de la fiche d'un séjour (libellé à gauche, état à droite).
  variant?: "chip" | "ligne";
  reservationId: string;
  villaId: string | null;
  ficheId: string | null;
  ficheStatut: "complete" | "en_attente" | null;
  // « 5/6 passeports » : affiché à la place de « En attente » quand on le connaît (accueil).
  progression?: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      const id = ficheId ?? (await createGendarmerieForm(reservationId, villaId)).id;
      const cible = ficheStatut === "complete" ? `/gendarmerie/${id}` : `/g/${id}`;
      // Depuis la fiche d'un séjour (variante « ligne ») : on remplace l'entrée d'historique de la
      // fiche, pour qu'un seul « retour » ramène à l'accueil.
      if (variant === "ligne") router.replace(cible);
      else router.push(cible);
    });
  }

  const done = ficheStatut === "complete";
  const value = ficheStatut === "complete" ? "Faite" : progression ? progression : ficheStatut === "en_attente" ? "En attente" : "Manquante";

  if (variant === "ligne") {
    return (
      <button type="button" onClick={handleClick} disabled={isPending} className={ligneBlocClass}>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", done ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400")}>
          <FileText className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">Fiche police</span>
        <span className={cn("shrink-0 text-[0.8125rem]", done ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400")}>{isPending ? "…" : value}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className={cn(
        "flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors disabled:opacity-60",
        done
          ? "border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 dark:border-emerald-500/20"
          : "border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10 dark:border-amber-500/20"
      )}
    >
      <FileText className={cn("h-3.5 w-3.5 shrink-0", done ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")} />
      <span className="min-w-0 truncate">
        <span className="text-muted-foreground">Fiche police · </span>
        <span className="font-medium text-foreground">{isPending ? "…" : value}</span>
      </span>
    </button>
  );
}
