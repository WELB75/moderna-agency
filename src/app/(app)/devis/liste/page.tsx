import Link from "@/components/app/link";
import { ChevronLeft } from "lucide-react";
import { listerDevis } from "@/lib/devis-db";
import { DevisListe } from "@/components/app/devis-liste";

export const dynamic = "force-dynamic";

// Suivi des devis : qui a reçu quoi, ce qui est accepté, refusé ou expiré (Kamel, 2026-12-15).
export default async function ListeDevisPage() {
  const devis = await listerDevis();
  return (
    <div className="space-y-5">
      <div>
        <Link href="/devis" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />
          Devis
        </Link>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Suivi des devis</h1>
        <p className="text-sm text-muted-foreground">Brouillons, envoyés, acceptés, refusés. Un devis non validé à sa date limite passe en expiré.</p>
      </div>
      <DevisListe devis={devis} />
    </div>
  );
}
