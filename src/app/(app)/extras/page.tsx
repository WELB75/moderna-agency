import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { nowInMorocco } from "@/lib/now";
import { defiExtras } from "@/lib/extras-ventes-db";
import { DefiExtrasVue } from "@/components/app/defi-extras";

export const dynamic = "force-dynamic";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function decaler(mois: string, delta: number): string {
  const [a, m] = mois.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

export default async function DefiExtrasPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const { mois: moisParam } = await searchParams;
  const maintenant = nowInMorocco();
  const courant = maintenant.toISOString().slice(0, 7);
  const mois = moisParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(moisParam) && moisParam <= courant ? moisParam : courant;

  const { userId } = await auth();
  const acces = userId ? await statutAcces(userId).catch(() => null) : null;
  const admin = Boolean(acces && estAdmin(normaliserRole(acces.role)));

  const data = await defiExtras(mois, maintenant);
  // Les marges ne quittent jamais le serveur pour un compte non administrateur.
  if (!admin) for (const p of Object.keys(data.stats) as (keyof typeof data.stats)[]) data.stats[p].marge = null;

  const [a, m] = mois.split("-").map(Number);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Défi extras</h1>
          <p className="text-sm text-muted-foreground">Qui vend le plus d&apos;extras ce mois-ci : cuisinière, piscine, ménage, prestations</p>
        </div>
        <div className="flex items-center gap-1 text-sm">
          <Link href={`/extras?mois=${decaler(mois, -1)}`} aria-label="Mois précédent" className="flex h-8 w-8 items-center justify-center rounded-md border border-border hover:bg-muted">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="min-w-28 text-center font-medium capitalize">
            {MOIS[m - 1]} {a}
          </span>
          {mois < courant ? (
            <Link href={`/extras?mois=${decaler(mois, 1)}`} aria-label="Mois suivant" className="flex h-8 w-8 items-center justify-center rounded-md border border-border hover:bg-muted">
              <ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <span className="h-8 w-8" />
          )}
        </div>
      </div>
      <DefiExtrasVue data={data} estAdmin={admin} />
    </div>
  );
}
