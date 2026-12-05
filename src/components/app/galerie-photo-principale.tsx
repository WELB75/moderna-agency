"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { updateVillaPhoto } from "@/lib/actions/villas";
import { cn } from "@/lib/utils";

// Galerie d'un logement : « Photo principale » sur chaque image (Kamel, 2026-12-05 : « met moi une
// plus belle image pour la villa Wimilim ») — la photo principale est celle de la carte du logement
// et de l'espace voyageur (/sejour), sans avoir à la re-téléverser.
export function GaleriePhotoPrincipale({ villaId, urls, principale }: { villaId: string; urls: string[]; principale: string | null }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  function choisir(url: string) {
    startTransition(async () => {
      try {
        await updateVillaPhoto(villaId, url);
        toast.success("Photo principale mise à jour.");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {urls.map((url) => {
        const estPrincipale = url === principale;
        return (
          <div key={url} className={cn("group relative aspect-square overflow-hidden rounded-md border", estPrincipale && "ring-2 ring-primary")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
            <button
              type="button"
              disabled={enCours || estPrincipale}
              onClick={() => choisir(url)}
              title={estPrincipale ? "Photo principale" : "Utiliser comme photo principale"}
              className={cn(
                "absolute bottom-1 right-1 inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium shadow",
                estPrincipale ? "bg-primary text-primary-foreground" : "bg-background/90 text-foreground opacity-90 hover:opacity-100"
              )}
            >
              <Star className={cn("h-3 w-3", estPrincipale && "fill-current")} />
              {estPrincipale ? "Principale" : "Principale"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
