"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { KeyRound, DoorClosedLocked, BedDouble, Wifi, BookOpen, MapPin, Home, Waves, Pencil, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  updateVillaCodeBoitier,
  updateVillaCodePorteEntree,
  updateVillaCodeChambreMaster,
  updateVillaCodeWifi,
  updateVillaGuideBienvenueUrl,
  updateVillaLienAnnonce,
  updateVillaPositionUrl,
  updateVillaTemperaturePiscine,
} from "@/lib/actions/villas";

// Certaines villas ont deux codes distincts (boîte à clés ET porte d'entrée) : un même
// composant générique pour les deux, chacun relié à sa propre action serveur.
function VillaCodeField({
  villaId,
  fieldName,
  label,
  dialogDescription,
  placeholder,
  value,
  action,
  icon: Icon,
}: {
  villaId: string;
  fieldName: string;
  label: string;
  dialogDescription: string;
  placeholder: string;
  value: string | null;
  action: (formData: FormData) => Promise<void>;
  icon: LucideIcon;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function handleSubmit(formData: FormData) {
    formData.set("villaId", villaId);
    startTransition(async () => {
      try {
        await action(formData);
        toast.success("Code mis à jour.");
        setOpen(false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour.");
      }
    });
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-md border bg-card p-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="shrink-0 rounded-full bg-primary/10 p-2 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          {/* Valeur vide : petite et grise — « Non renseigné » en gras prenait autant de place qu'un
              vrai code (2026-12-04). */}
          {value ? (
            <p className="break-all text-lg font-semibold tracking-wider">{value}</p>
          ) : (
            <p className="text-sm text-muted-foreground/70">Non renseigné</p>
          )}
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" className="size-10 shrink-0 md:size-auto md:h-7">
            <Pencil className="h-4 w-4" />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{dialogDescription}</DialogDescription>
          </DialogHeader>
          <form action={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={fieldName}>Code</Label>
              <Input id={fieldName} name={fieldName} defaultValue={value ?? ""} placeholder={placeholder} className="h-11 md:h-8" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={isPending} className="h-11 w-full sm:w-auto md:h-8">
                {isPending ? "Enregistrement..." : "Enregistrer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function VillaCodeBoitier({ villaId, codeBoitier }: { villaId: string; codeBoitier: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="codeBoitier"
      label="Code du boîtier à clés"
      dialogDescription="Code d'accès à la boîte à clés / au digicode de la villa."
      placeholder="Ex. 1526"
      value={codeBoitier}
      action={updateVillaCodeBoitier}
      icon={KeyRound}
    />
  );
}

export function VillaCodePorteEntree({ villaId, codePorteEntree }: { villaId: string; codePorteEntree: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="codePorteEntree"
      label="Code de la porte d'entrée"
      dialogDescription="Code de la poignée tactile de la porte d'entrée de la villa (distinct du boîtier à clés)."
      placeholder="Ex. 082421#"
      value={codePorteEntree}
      action={updateVillaCodePorteEntree}
      icon={DoorClosedLocked}
    />
  );
}

export function VillaCodeChambreMaster({ villaId, codeChambreMaster }: { villaId: string; codeChambreMaster: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="codeChambreMaster"
      label="Code de la chambre master"
      dialogDescription="Code de la porte de la chambre principale (distinct du boîtier à clés et de la porte d'entrée)."
      placeholder="Ex. 030278#"
      value={codeChambreMaster}
      action={updateVillaCodeChambreMaster}
      icon={BedDouble}
    />
  );
}

export function VillaCodeWifi({ villaId, codeWifi }: { villaId: string; codeWifi: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="codeWifi"
      label="Code Wifi"
      dialogDescription="Mot de passe du réseau Wifi de la villa."
      placeholder="Ex. moderna2026"
      value={codeWifi}
      action={updateVillaCodeWifi}
      icon={Wifi}
    />
  );
}

export function VillaGuideBienvenueUrl({ villaId, guideBienvenueUrl }: { villaId: string; guideBienvenueUrl: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="guideBienvenueUrl"
      label="Guide de bienvenue"
      dialogDescription="Lien (ex. Google Drive) vers le guide de bienvenue et les instructions d'arrivée en photos."
      placeholder="Ex. https://drive.google.com/..."
      value={guideBienvenueUrl}
      action={updateVillaGuideBienvenueUrl}
      icon={BookOpen}
    />
  );
}

// Liens pour les futurs voyageurs : joints au devis (WhatsApp et PDF).
export function VillaLienAnnonce({ villaId, lienAnnonce }: { villaId: string; lienAnnonce: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="lienAnnonce"
      label="Annonce Airbnb (photos et description)"
      dialogDescription="Lien de l'annonce du logement : le futur client y voit les photos et la description. Il est ajouté aux devis."
      placeholder="Ex. https://www.airbnb.fr/rooms/..."
      value={lienAnnonce}
      action={updateVillaLienAnnonce}
      icon={Home}
    />
  );
}

export function VillaPositionUrl({ villaId, positionUrl }: { villaId: string; positionUrl: string | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="positionUrl"
      label="Position du logement (Google Maps)"
      dialogDescription="Lien Google Maps partageable de la localisation du logement. Il est ajouté aux devis."
      placeholder="Ex. https://maps.app.goo.gl/..."
      value={positionUrl}
      action={updateVillaPositionUrl}
      icon={MapPin}
    />
  );
}

export function VillaTemperaturePiscine({ villaId, temperature }: { villaId: string; temperature: number | null }) {
  return (
    <VillaCodeField
      villaId={villaId}
      fieldName="temperaturePiscine"
      label="Température de la piscine (°C)"
      dialogDescription="Température actuelle de la piscine chauffée, affichée au voyageur dans son espace comme la température dont il profite avec l'option piscine chauffée (26 à 30 °C ; 16 à 19 °C sans l'option). Laisser vide pour ne pas afficher de chiffre."
      placeholder="Ex. 26,2"
      value={temperature != null ? String(temperature).replace(".", ",") : null}
      action={updateVillaTemperaturePiscine}
      icon={Waves}
    />
  );
}
