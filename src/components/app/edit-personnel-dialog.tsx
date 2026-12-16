"use client";

import { useId, useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { deletePersonnel, updatePersonnel } from "@/lib/actions/personnel";

export function EditPersonnelDialog({
  personnelId,
  nom,
  telephone,
  notes,
}: {
  personnelId: string;
  nom: string;
  telephone: string | null;
  notes: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const formId = useId();

  async function handleSubmit(formData: FormData) {
    startTransition(async () => {
      try {
        await updatePersonnel(personnelId, formData);
        toast.success("Fiche mise à jour.");
        setOpen(false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="max-md:h-10">
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifier la fiche</DialogTitle>
          <DialogDescription>Complète le téléphone ou corrige les infos quand tu les as.</DialogDescription>
        </DialogHeader>
        <form id={formId} action={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="nom">Prénom / nom</Label>
            <Input id="nom" name="nom" defaultValue={nom} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="telephone">Téléphone</Label>
            <Input id="telephone" name="telephone" type="tel" defaultValue={telephone ?? ""} placeholder="06 XX XX XX XX" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" name="notes" rows={2} defaultValue={notes ?? ""} placeholder="Optionnel" />
          </div>
        </form>
        {/* 2026-12-15 (Kamel : « plus minimaliste et épuré ») : la suppression est ici, discrète, et
            plus en corbeille permanente à côté de l'interrupteur de la liste (clic par erreur facile).
            Même confirmation, même action serveur. Le pied est hors du <form> (bouton relié par
            form=) : dedans, le bouton « Supprimer » aurait envoyé le formulaire. */}
        <DialogFooter className="sm:justify-between">
          <ConfirmDeleteButton
            action={async () => {
              await deletePersonnel(personnelId);
              setOpen(false);
            }}
            title={`Supprimer ${nom} ?`}
            description="Ses affectations passées perdront le lien vers son nom. Préfère désactiver plutôt que supprimer si elle a déjà travaillé."
            label="Supprimer"
          />
          <Button type="submit" form={formId} disabled={isPending} className="w-full sm:w-auto">
            {isPending ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
