import Link from "@/components/app/link";
import { Building2 } from "lucide-react";

export default function ProprietairesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Propriétaires</h1>
        <p className="text-sm text-muted-foreground">Contacts des propriétaires, par logement</p>
      </div>

      <Link href="/proprietaires/releves" className="flex items-center justify-between rounded-lg border bg-card p-4 text-sm font-medium hover:bg-muted/50">
        Relevés mensuels
        <span className="text-muted-foreground">Voir</span>
      </Link>

      <div className="grid max-w-[10rem] grid-cols-1 gap-4">
        <Link
          href="/proprietaires/villas"
          className="flex flex-col items-center gap-3 rounded-lg border bg-card p-8 text-center transition-colors hover:border-primary/50 hover:bg-muted/50"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-foreground text-foreground">
            <Building2 className="h-9 w-9" strokeWidth={1.5} />
          </div>
          <span className="font-medium">Villas</span>
        </Link>
      </div>
    </div>
  );
}
