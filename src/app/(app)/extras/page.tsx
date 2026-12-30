import { ComptaOnglets } from "@/components/app/compta-onglets";
import { auth } from "@clerk/nextjs/server";
import Link from "@/components/app/link";
import { addMonths, format, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { nowInMorocco } from "@/lib/now";
import { defiExtras } from "@/lib/extras-ventes-db";
import { extrasParPersonne } from "@/lib/extras-personne-db";
import { CAISSES_PERSO } from "@/lib/caisses-perso";
import { caisseSeuleDuCompte } from "@/lib/caisses-perso-acces";
import { moisHref, optionsPeriodes, periodeAncre, periodeBounds } from "@/lib/caisse-periode";
import { SelecteurPeriode } from "@/components/app/selecteur-periode";
import { DefiExtrasVue } from "@/components/app/defi-extras";
import { ExtrasPersonnePanel } from "@/components/app/extras-personne-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const dynamic = "force-dynamic";

// « Défi extras », sur le modèle de la Caisse (Kamel, 2026-12-15) : même période (du 11 au 10),
// un onglet par personne avec Vendu / Encaissé / Reste et la liste de ses extras, plus l'onglet
// « Tous » qui garde le défi d'origine. Un compte limité à sa propre caisse (Mohamed, Imane) ne
// voit que ses extras ; le défi (totaux de chacun) reste visible de tous, comme avant.
export default async function DefiExtrasPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const { mois: moisParam } = await searchParams;
  const maintenant = nowInMorocco();
  const moisAncre = periodeAncre(moisParam);
  const { debut, finExclusive, finAffichee } = periodeBounds(moisAncre);

  const { userId } = await auth();
  const acces = userId ? await statutAcces(userId).catch(() => null) : null;
  const admin = Boolean(acces && estAdmin(normaliserRole(acces.role)));
  const caisseSeule = await caisseSeuleDuCompte();
  const personnes = caisseSeule ? CAISSES_PERSO.filter((c) => c.code === caisseSeule) : CAISSES_PERSO;

  const moisDefi = format(moisAncre, "yyyy-MM");
  const [donnees, defi] = await Promise.all([extrasParPersonne(debut, finExclusive), defiExtras(moisDefi, maintenant)]);
  // Les marges ne quittent jamais le serveur pour un compte non administrateur.
  if (!admin) for (const p of Object.keys(defi.stats) as (keyof typeof defi.stats)[]) defi.stats[p].marge = null;

  return (
    <div className="space-y-6">
      <ComptaOnglets actif="/extras" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Défi extras</h1>
          <p className="text-sm text-muted-foreground">Extras vendus et encaissés : cuisinière, piscine, ménage, prestations</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="inline-flex items-center rounded-lg border bg-card p-0.5">
            <Link href={moisHref("/extras", subMonths(moisAncre, 1))} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Période précédente" title="Période précédente">
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <SelecteurPeriode base="/extras" courant={format(moisAncre, "yyyy-MM")} options={optionsPeriodes(moisAncre, (d) => format(d, "MMMM yyyy", { locale: fr }))} />
            <Link href={moisHref("/extras", addMonths(moisAncre, 1))} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Période suivante" title="Période suivante">
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            {format(debut, "d MMM", { locale: fr })} → {format(finAffichee, "d MMM yyyy", { locale: fr })}
          </p>
        </div>
      </div>

      <Tabs defaultValue={personnes[0]?.code ?? "tous"}>
        <TabsList className="w-full flex-nowrap justify-start overflow-x-auto">
          {personnes.map((c) => (
            <TabsTrigger key={c.code} value={c.code} className="shrink-0">
              {c.nom}
            </TabsTrigger>
          ))}
          <TabsTrigger value="tous" className="shrink-0">
            Tous
          </TabsTrigger>
        </TabsList>
        {personnes.map((c) => (
          <TabsContent key={c.code} value={c.code} className="pt-2">
            <ExtrasPersonnePanel nom={c.nom} donnees={donnees[c.code]} />
          </TabsContent>
        ))}
        <TabsContent value="tous" className="pt-2">
          <DefiExtrasVue data={defi} estAdmin={admin} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
