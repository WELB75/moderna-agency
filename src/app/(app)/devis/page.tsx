import Link from "@/components/app/link";
import { Button } from "@/components/ui/button";
import { getTarification } from "@/lib/pricelabs/sync";
import { appliquerPrixDirect } from "@/lib/pricelabs/direct";
import { listerCatalogueExtras } from "@/lib/extras-catalogue";
import { DevisRapide } from "@/components/app/devis-rapide";

// Page "Devis rapide", entrée de menu juste sous "Nouvelle réservation" — auparavant un bloc en
// haut du Calendrier (vue planning). Mêmes données que le planning : prix PriceLabs et nuits déjà
// prises, lus depuis le cache en base (Kamel, 2026-10-17).
export default async function DevisPage() {
  // Prix directs : certains logements ont une fourchette propre en direct (lib/prix-direct.ts).
  const [villas, catalogue] = await Promise.all([appliquerPrixDirect(await getTarification()), listerCatalogueExtras()]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Devis</h1>
        <p className="text-sm text-muted-foreground">
          Choisis un logement et des dates : disponibilité et prix total calculés depuis PriceLabs. Pour un devis complet avec extras, passe par « Nouveau devis ».
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/devis/nouveau">Nouveau devis</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/devis/nouveau?mode=extras">Devis extras seuls</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/devis/liste">Suivi des devis</Link>
          </Button>
        </div>
      </div>
      <DevisRapide villas={villas} catalogue={catalogue} />
    </div>
  );
}
