import Link from "@/components/app/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { devisParId } from "@/lib/devis-db";
import { liensDeLaVilla } from "@/lib/villa-liens";
import { DevisFiche } from "@/components/app/devis-fiche";

export const dynamic = "force-dynamic";

export default async function DevisFichePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const devis = await devisParId(id);
  if (!devis) notFound();
  const liens = await liensDeLaVilla(devis.villaId);
  return (
    <div className="space-y-5">
      {/* En impression, tout le menu et l'en-tête de l'app disparaissent : seul le devis reste. */}
      <style>{`@media print { aside, header, nav, [data-no-print] { display: none !important; } main { padding: 0 !important; } body, .bg-muted\\/40 { background: #fff !important; } }`}</style>
      <div data-no-print>
        <Link href="/devis/liste" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />
          Suivi des devis
        </Link>
      </div>
      <DevisFiche devis={devis} liens={liens} />
    </div>
  );
}
