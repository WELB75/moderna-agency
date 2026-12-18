import Link from "@/components/app/link";
import { ChevronLeft } from "lucide-react";
import { getTarification } from "@/lib/pricelabs/sync";
import { appliquerPrixDirect } from "@/lib/pricelabs/direct";
import { listerCatalogueExtras } from "@/lib/extras-catalogue";
import { tarifsEnDevise, tarifsOptionsLogement } from "@/lib/compta-reservation";
import { DevisNouveau, type MenageParLogement } from "@/components/app/devis-nouveau";

export const dynamic = "force-dynamic";

// Création d'un devis complet : nuitées + ménage + extras du catalogue commun (Kamel, 2026-12-15).
export default async function NouveauDevisPage({ searchParams }: { searchParams: Promise<{ villa?: string; debut?: string; fin?: string; code?: string; mode?: string; extras?: string }> }) {
  const p = await searchParams;
  const [villas, catalogue] = await Promise.all([appliquerPrixDirect(await getTarification()), listerCatalogueExtras()]);

  // Ménage de fin de séjour par logement, en euros et en dirhams (mêmes prix fixes que les options de
  // réservation : 20 € = 200 MAD pour un appartement, 60 € = 600 MAD et 80 € = 800 MAD pour les villas).
  const menage: MenageParLogement = {};
  await Promise.all(
    villas.map(async (v) => {
      const t = tarifsOptionsLogement({ villaId: v.id, type: v.type, repasInclus: false });
      if (t.menageFinIncluse || t.menage <= 0) {
        menage[v.id] = null;
        return;
      }
      const mad = tarifsEnDevise(t, "MAD");
      menage[v.id] = { eur: t.menage, mad: mad.menage };
    })
  );

  const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

  return (
    <div className="space-y-5">
      <div>
        <Link href="/devis" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />
          Devis
        </Link>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Nouveau devis</h1>
        <p className="text-sm text-muted-foreground">Logement + extras, ou extras seuls : nuitées, ménage et extras du catalogue, avec remise et durée de validité.</p>
      </div>
      <DevisNouveau
        villas={villas}
        catalogue={catalogue}
        menage={menage}
        initial={{ villa: p.villa ?? "", debut: date(p.debut), fin: date(p.fin), code: (p.code ?? "").toUpperCase().slice(0, 30), extrasSeuls: p.mode === "extras",
          extras: (p.extras ?? "")
            .split(",")
            .map((x) => x.split(":"))
            .filter(([id]) => /^[0-9a-f-]{36}$/i.test(id ?? ""))
            .map(([id, q]) => ({ id, quantite: Math.min(999, Math.max(1, Math.trunc(Number(q)) || 1)) }))
            .slice(0, 30),
        }}
      />
    </div>
  );
}
