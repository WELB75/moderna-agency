"use client";

import { useEffect, useState, useTransition } from "react";
import { Pencil, StickyNote } from "lucide-react";
import { actionRapideClass, actionRapideIconeClass, pastilleOutilClass } from "@/components/app/dashboard-ui";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { updateReservationNotes } from "@/lib/actions/reservations";
import { lireEtatOptions, rafraichirApresOptions } from "@/lib/actions/compta-reservation";
import type { EtatOptions } from "@/lib/compta-reservation";
import { OptionsFacturees } from "@/components/app/options-facturees";

// La carte réservation entière est un <Link> cliquable, et les événements React remontent aussi à
// travers un portail : un clic dans la fenêtre doit être bloqué dès le pointerdown, sinon il
// déclenche la navigation vers la fiche villa.
export function EditNotesButton({
  reservationId,
  notes,
  variant = "icon",
  onSaved,
}: {
  reservationId: string;
  notes: string | null;
  // "pastille" : pastille « Ajouter une note » ; "note" : la note elle-même, cliquable pour la modifier.
  // "action" : action rapide de la fiche d'un séjour (icône dans un rond, « Note » dessous).
  variant?: "icon" | "add" | "pastille" | "note" | "action";
  // Pour un affichage entièrement côté client (ex. le récapitulatif de l'onglet Tarification,
  // qui garde son propre état et ne se relit pas juste avec revalidatePath) : permet de refléter
  // la note tout de suite, sans attendre un rechargement complet de la page.
  onSaved?: (notes: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [noteDepliee, setNoteDepliee] = useState(false);
  const noteCompacte = (notes ?? "").replace(/\n\s*\n+/g, "\n").trim();
  const noteLongue = noteCompacte.split("\n").length > 3 || noteCompacte.length > 240;
  const [value, setValue] = useState(notes ?? "");
  const [isPending, startTransition] = useTransition();
  // Options facturées (piscine chauffée, cuisinière, ménage...) : lues à l'ouverture, car la
  // comptable les retrouve dans ses chiffres, contrairement au texte libre de la note.
  const [options, setOptions] = useState<EtatOptions | null>(null);
  const [optionsErreur, setOptionsErreur] = useState(false);
  // Options modifiées pendant que la fenêtre est ouverte : la page se rafraîchit une seule fois, à
  // la fermeture, pour ne pas fermer la fenêtre à chaque clic.
  const [optionsModifiees, setOptionsModifiees] = useState(false);

  useEffect(() => {
    if (!open) return;
    let annule = false;
    lireEtatOptions(reservationId)
      .then((e) => !annule && setOptions(e))
      .catch(() => !annule && setOptionsErreur(true));
    return () => {
      annule = true;
    };
  }, [open, reservationId]);

  function handleOpenChange(next: boolean) {
    if (next) {
      setValue(notes ?? "");
      setOptions(null);
      setOptionsErreur(false);
      setOptionsModifiees(false);
    } else if (optionsModifiees) {
      setOptionsModifiees(false);
      void rafraichirApresOptions(reservationId).catch(() => {});
    }
    setOpen(next);
  }

  function handleSave() {
    startTransition(async () => {
      try {
        await updateReservationNotes(reservationId, value);
        onSaved?.(value.trim());
        toast.success("Note enregistrée.");
        handleOpenChange(false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <>
      {variant === "note" && notes ? (
        // 2026-12-17 (Kamel : « on perd trop d'espace ») : lignes vides retirées et note longue
        // coupée à 3 lignes, avec « Voir plus ». Un clic sur la note l'ouvre toujours en édition.
        <div className="space-y-0.5">
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleOpenChange(true);
          }}
          title="Modifier la note"
          className="group/note flex w-full items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-2.5 py-2 text-left text-sm transition-colors hover:bg-amber-500/10"
        >
          <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className={`min-w-0 flex-1 whitespace-pre-line break-words ${noteDepliee ? "" : "line-clamp-3"}`}>{noteCompacte}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground group-hover/note:text-foreground">
            <Pencil className="h-3 w-3" />
            Modifier
          </span>
        </button>
        {noteLongue ? (
          <button
            type="button"
            onPointerDown={stop}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setNoteDepliee((d) => !d);
            }}
            className="px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {noteDepliee ? "Réduire" : "Voir plus"}
          </button>
        ) : null}
        </div>
      ) : variant === "action" ? (
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleOpenChange(true);
          }}
          className={actionRapideClass}
          title={notes ? "Modifier la note" : "Ajouter une note"}
        >
          <span className={actionRapideIconeClass}>
            <StickyNote />
          </span>
          <span className="max-w-full truncate">Note</span>
        </button>
      ) : variant === "pastille" || variant === "note" ? (
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleOpenChange(true);
          }}
          className={pastilleOutilClass}
        >
          <StickyNote className="h-3 w-3" />
          {notes ? "Note" : "Ajouter une note"}
        </button>
      ) : variant === "add" ? (
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleOpenChange(true);
          }}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <StickyNote className="h-3 w-3" />
          Ajouter une note
        </button>
      ) : (
        <button
          type="button"
          onPointerDown={stop}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleOpenChange(true);
          }}
          className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={notes ? "Modifier la note" : "Ajouter une note"}
          title={notes ? "Modifier la note" : "Ajouter une note"}
        >
          <StickyNote className="h-3.5 w-3.5" />
        </button>
      )}

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="w-[min(94vw,34rem)] max-w-none gap-4 p-4 sm:p-6"
          onPointerDown={stop}
          onClick={(e) => {
            e.stopPropagation();
          }}
          onKeyDown={stop}
        >
          <DialogHeader>
            <DialogTitle>Note de la réservation</DialogTitle>
            <DialogDescription>
              Le texte est pour l&apos;équipe (demandes, horaires, matériel). Les options cochées ci-dessous sont facturées et vont directement dans les chiffres de la comptable. Elles s&apos;enregistrent à chaque clic et vous pouvez en ajouter autant que nécessaire, y compris vos propres options.
            </DialogDescription>
          </DialogHeader>

          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ex. prévoir un lit bébé, allergie aux arachides, arrivée tardive vers 23h..."
            rows={8}
            className="min-h-40 resize-y text-base sm:text-sm"
            autoFocus
          />

          <div className="max-h-[45vh] overflow-y-auto rounded-xl border border-border p-3">
            {options ? (
              <OptionsFacturees reservationId={reservationId} etat={options} onChange={() => setOptionsModifiees(true)} lienDetail={false} />
            ) : (
              <p className="text-sm text-muted-foreground">{optionsErreur ? "Options facturées indisponibles pour le moment." : "Chargement des options facturées..."}</p>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Annuler
            </Button>
            <Button type="button" disabled={isPending} onClick={handleSave}>
              {isPending ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
