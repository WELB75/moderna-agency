import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formaterMontant } from "@/lib/compta-reservation-format";
import { cn } from "@/lib/utils";
import type { ExtrasPersonne } from "@/lib/extras-personne-db";

const MOYENS: Record<string, string> = { especes: "Espèces", virement: "Virement", carte: "Carte bleue", proprietaire: "Payé au propriétaire" };
const moyenLibelle = (m: string) => MOYENS[m] ?? m;

function parDevise(lignes: { montant: number; devise: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lignes) m.set(l.devise, Math.round(((m.get(l.devise) ?? 0) + l.montant) * 100) / 100);
  return m;
}

// Onglet d'une personne : trois cartes « Vendu / Encaissé / Reste » par devise (jamais de
// conversion), puis la liste de ses extras, comme les Mouvements de la Caisse.
export function ExtrasPersonnePanel({ nom, donnees }: { nom: string; donnees: ExtrasPersonne }) {
  const vendu = parDevise(donnees.vendus);
  const encaisse = parDevise(donnees.encaisses);
  const devises = Array.from(new Set([...vendu.keys(), ...encaisse.keys()])).sort();
  if (devises.length === 0) devises.push("MAD");

  const lignes = [
    ...donnees.vendus.map((v) => ({ cle: `v-${v.id}`, le: v.le, genre: "vendu" as const, v })),
    ...donnees.encaisses.map((e) => ({ cle: `e-${e.id}`, le: e.le, genre: "encaisse" as const, e })),
  ].sort((a, b) => b.le.localeCompare(a.le));

  return (
    <div className="space-y-6">
      {devises.map((devise) => {
        const v = vendu.get(devise) ?? 0;
        const e = encaisse.get(devise) ?? 0;
        const reste = Math.round((v - e) * 100) / 100;
        return (
          <div key={devise} className="space-y-2">
            {devises.length > 1 ? <p className="text-sm font-medium text-muted-foreground">{devise}</p> : null}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-border bg-card px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Vendu</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formaterMontant(v, devise)}</p>
                <p className="text-xs text-muted-foreground">extras facturés</p>
              </div>
              <div className="rounded-2xl border border-border bg-card px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Encaissé</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formaterMontant(e, devise)}</p>
                <p className="text-xs text-muted-foreground">reçu des clients</p>
              </div>
              <div className="rounded-2xl border border-sky-500/40 bg-sky-500/5 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sky-700 dark:text-sky-400">Reste</p>
                <p className={cn("mt-1 text-xl font-semibold tabular-nums", reste < 0 && "text-destructive")}>{formaterMontant(reste, devise)}</p>
                <p className="text-xs text-muted-foreground">vendu moins encaissé</p>
              </div>
            </div>
          </div>
        );
      })}

      <Card>
        <CardHeader className="space-y-0">
          <CardTitle className="text-base">Extras de {nom}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {lignes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun extra sur cette période.</p>
          ) : (
            lignes.map((l) => {
              const x = l.genre === "vendu" ? l.v : l.e;
              return (
                <div key={l.cle} className="flex items-start justify-between gap-3 rounded-md border p-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(l.genre === "vendu" ? "border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-400" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}
                      >
                        {l.genre === "vendu" ? "Vendu" : "Encaissé"}
                      </Badge>
                      <span className="text-sm font-medium">{x.prestation}</span>
                      {l.genre === "encaisse" ? <span className="text-xs text-muted-foreground">{moyenLibelle(l.e.moyen)}</span> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <Link href={`/reservations/${x.reservationId}`} className="hover:underline">
                        {x.client ?? "Client"}
                      </Link>
                      {x.logement ? ` · ${x.logement}` : ""} · {format(new Date(l.le), "d MMM yyyy HH:mm", { locale: fr })}
                    </p>
                    {l.genre === "encaisse" ? (
                      l.e.proprietaire ? (
                        <p className="text-xs text-muted-foreground">Payé directement au propriétaire.</p>
                      ) : l.e.reverseMode ? (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                          Reçu par le propriétaire : {l.e.reverseMode === "virement" ? "virement" : "espèces"}
                          {l.e.reverseLe ? ` le ${format(new Date(l.e.reverseLe), "d MMM", { locale: fr })}` : ""}
                          {l.e.reversePar ? ` (saisi par ${l.e.reversePar})` : ""}
                        </p>
                      ) : (
                        <p className="text-xs text-amber-600 dark:text-amber-400">Pas encore reçu par le propriétaire.</p>
                      )
                    ) : null}
                    {x.note ? <p className="text-xs italic text-muted-foreground">{x.note}</p> : null}
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{formaterMontant(x.montant, x.devise)}</span>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
