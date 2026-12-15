"use client";

import { useEffect, useMemo } from "react";
import { Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { DefiExtras, PersonneDefi } from "@/lib/extras-ventes-db";

const NOMS: Record<PersonneDefi, string> = { mohamed: "Mohamed", imane: "Imane", autres: "Administrateurs" };
const COULEURS: Record<PersonneDefi, string> = { mohamed: "#2563eb", imane: "#f97316", autres: "#9ca3af" };
const mad = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} MAD`;

// « Défi extras » : chiffre d'affaires des extras vendus par Mohamed et Imane, mois en cours,
// courbe cumulée mise à jour en direct (Kamel, 2026-12-14 : « challenger Imane et Mohamed sur les
// extras, qu'ils voient en temps réel combien d'extras ils vendent »). La marge n'est affichée
// qu'aux administrateurs (elle n'est même pas envoyée aux autres comptes).
export function DefiExtrasVue({ data, estAdmin }: { data: DefiExtras; estAdmin: boolean }) {
  const router = useRouter();
  // Actualisation toutes les 30 s tant que la page est visible : chaque vente apparaît sans recharger.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [router]);

  const joueurs: PersonneDefi[] = estAdmin ? ["mohamed", "imane", "autres"] : ["mohamed", "imane"];
  const courbe = useMemo(
    () =>
      Array.from({ length: data.joursDuMois }, (_, i) => {
        const ligne: Record<string, number | null> = { jour: i + 1 };
        for (const p of joueurs) ligne[p] = data.courbes[p][i];
        return ligne;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, estAdmin]
  );
  const config: ChartConfig = Object.fromEntries(joueurs.map((p) => [p, { label: NOMS[p], color: COULEURS[p] }]));

  const m = data.stats.mohamed.ca;
  const i = data.stats.imane.ca;
  const ecart = Math.abs(m - i);
  const enTete = m === i ? null : m > i ? "mohamed" : "imane";
  const jourRef = data.jourCourant || data.joursDuMois;

  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">
        Le défi se calcule sur le mois calendaire ({data.mois.slice(5)}/{data.mois.slice(0, 4)}), pas sur la période du 11 au 10.
      </p>
      <div className="rounded-2xl border border-border bg-card px-4 py-3">
        {enTete ? (
          <p className="text-base font-semibold">
            {NOMS[enTete]} est en tête de {mad(ecart)}
          </p>
        ) : (
          <p className="text-base font-semibold">{m === 0 ? "Le défi commence : aucun extra vendu ce mois-ci." : "Égalité parfaite."}</p>
        )}
        <p className="text-sm text-muted-foreground">Extras vendus depuis le 1er du mois, mis à jour en direct.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(["mohamed", "imane"] as const).map((p) => {
          const s = data.stats[p];
          const panier = s.nb > 0 ? s.ca / s.nb : 0;
          const objectif = s.caMoisPrecedent;
          const part = objectif > 0 ? Math.min(100, Math.round((s.ca / objectif) * 100)) : null;
          return (
            <div key={p} className="space-y-2 rounded-2xl border border-border bg-card px-4 py-3" style={{ borderTopColor: COULEURS[p], borderTopWidth: 3 }}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{NOMS[p]}</p>
                {enTete === p ? (
                  <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-white" style={{ backgroundColor: COULEURS[p] }}>
                    <Trophy className="h-3 w-3" />
                    {data.jourCourant === 0 ? "Meilleur vendeur du mois" : "En tête"}
                  </span>
                ) : null}
              </div>
              <p className="text-2xl font-semibold tabular-nums">{mad(s.ca)}</p>
              <p className="text-xs text-muted-foreground">
                {s.nb} prestation{s.nb > 1 ? "s" : ""} · panier moyen {mad(panier)}
              </p>
              {objectif > 0 ? (
                <div className="space-y-1">
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full" style={{ width: `${part}%`, backgroundColor: COULEURS[p] }} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {s.ca >= objectif ? `Objectif battu : ${mad(objectif)} le mois dernier` : `${part} % du mois dernier (${mad(objectif)})`}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">Pas de référence le mois dernier.</p>
              )}
              {estAdmin && s.marge != null ? <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Marge réelle : {mad(s.marge)}</p> : null}
            </div>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Chiffre d&apos;affaires cumulé du mois</CardTitle>
          <CardDescription>Chaque point est le total des extras vendus depuis le 1er du mois.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={config} className="max-h-72 w-full">
            <LineChart data={courbe} margin={{ left: 4, right: 12, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="jour" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} interval={jourRef > 15 ? 2 : 1} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={44} />
              <ChartTooltip content={<ChartTooltipContent />} />
              {joueurs.map((p) => (
                <Line key={p} dataKey={p} type="monotone" stroke={COULEURS[p]} strokeWidth={p === "autres" ? 1.5 : 2.75} strokeDasharray={p === "autres" ? "4 4" : undefined} dot={false} connectNulls={false} />
              ))}
              <ChartLegend content={<ChartLegendContent />} />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {data.parType.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Par type de prestation</p>
          <div className="overflow-hidden rounded-2xl border border-border bg-card text-sm">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground">
              <span />
              <span className="w-24 text-right" style={{ color: COULEURS.mohamed }}>Mohamed</span>
              <span className="w-24 text-right" style={{ color: COULEURS.imane }}>Imane</span>
            </div>
            {data.parType.map((t) => {
              const meilleur = t.mohamed.ca === t.imane.ca ? null : t.mohamed.ca > t.imane.ca ? "mohamed" : "imane";
              return (
                <div key={t.type} className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-border px-4 py-2 last:border-b-0">
                  <span className="font-medium">{t.type}</span>
                  <span className={`w-24 text-right tabular-nums ${meilleur === "mohamed" ? "font-semibold" : "text-muted-foreground"}`}>{t.mohamed.nb} · {mad(t.mohamed.ca)}</span>
                  <span className={`w-24 text-right tabular-nums ${meilleur === "imane" ? "font-semibold" : "text-muted-foreground"}`}>{t.imane.nb} · {mad(t.imane.ca)}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {data.recentes.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Dernières ventes</p>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card text-sm">
            {data.recentes.map((r, idx) => (
              <li key={idx} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{r.vendeur.split(" ")[0]}</span>
                  <span className="text-muted-foreground"> · {r.libelle}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(r.le).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span>
                <span className="shrink-0 font-semibold tabular-nums">{mad(r.prixMad)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
