"use client";

import { useState, useTransition } from "react";
import Link from "@/components/app/link";
import { toast } from "sonner";
import { Share2, RotateCw, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { regenerateGuestToken } from "@/lib/actions/guest-access";
import { originApp } from "@/lib/app-origin";
import { copierTexte } from "@/lib/copier";

export function GuestAccessButton({ villaId, token }: { villaId: string; token: string }) {
  const [currentToken, setCurrentToken] = useState(token);
  const [isPending, startTransition] = useTransition();

  async function copyLink() {
    try {
      await copierTexte(`${originApp()}/bienvenue/${currentToken}`);
      toast.success("Lien copié — à afficher/imprimer dans la villa.");
    } catch {
      toast.error("Impossible de copier le lien.");
    }
  }

  function handleRegenerate() {
    startTransition(async () => {
      try {
        const updated = await regenerateGuestToken(villaId);
        if (updated) setCurrentToken(updated.lienClientToken);
        toast.success("Nouveau lien généré, l'ancien (et son QR déjà imprimé) ne fonctionne plus.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button type="button" variant="outline" size="sm" className="h-10 md:h-7" onClick={copyLink}>
        <Share2 className="h-3.5 w-3.5" />
        Copier le lien d&apos;accueil
      </Button>
      <Button type="button" variant="outline" size="sm" className="h-10 md:h-7" asChild>
        <Link href={`/villas/${villaId}/qr`} target="_blank">
          <QrCode className="h-3.5 w-3.5" />
          Voir / imprimer le QR
        </Link>
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="size-10 md:size-8" title="Régénérer le lien">
            <RotateCw className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Régénérer le lien d&apos;accueil ?</AlertDialogTitle>
            <AlertDialogDescription>
              L&apos;ancien lien (et le QR déjà imprimé) cesseront de fonctionner immédiatement. À
              utiliser si le lien a été partagé par erreur.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={isPending} onClick={handleRegenerate}>
              Régénérer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
