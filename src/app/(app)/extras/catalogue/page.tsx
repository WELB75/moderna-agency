import Link from "@/components/app/link";
import { ChevronLeft } from "lucide-react";
import { auth } from "@clerk/nextjs/server";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { listerCatalogueExtras } from "@/lib/extras-catalogue";
import { CatalogueExtras } from "@/components/app/catalogue-extras";

export const dynamic = "force-dynamic";

export default async function CatalogueExtrasPage() {
  const { userId } = await auth();
  const acces = userId ? await statutAcces(userId).catch(() => null) : null;
  const admin = Boolean(acces && estAdmin(normaliserRole(acces.role)));
  // Les archivés ne sont chargés que pour l'administrateur, qui peut les réactiver.
  const entrees = await listerCatalogueExtras({ inclureArchives: admin });

  return (
    <div className="space-y-5">
      <div>
        <Link href="/extras" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />
          Caisse des extras
        </Link>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Catalogue des extras</h1>
        <p className="text-sm text-muted-foreground">Les prestations proposées aux voyageurs, leurs tarifs et la société qui les assure</p>
      </div>
      <CatalogueExtras entrees={entrees} estAdmin={admin} />
    </div>
  );
}
