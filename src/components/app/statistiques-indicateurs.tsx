"use client";

import { useState } from "react";
import Link from "@/components/app/link";
import { ChevronDown, ChevronRight, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SOURCE_META } from "@/lib/canal";
import { MOIS_LABELS } from "@/lib/logement-stats";
import type { Indicateurs, MoisIndicateurs } from "@/lib/stats-avancees";
import { cn } from "@/lib/utils";

// Indicateurs avancés (2026-12-05) : tuiles CA brut / commissions / CA net / occupation / ADR /
// RevPAR / durée / délai avec écart vs N-1, puis un tableau mois par mois dont chaque ligne s'ouvre
// sur les réservations du mois (drill-down jusqu'à la réservation, lien vers sa fiche).

const euros = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;
const eurosCents = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} €`;
const pct = (n: number) => `${Math.round(n)} %`;
const jours = (n: number) => `${Math.round(n * 10) / 10} j`;

function Ecart({ actuel, precedent, format = "pct" }: { actuel: number; precedent: number | null | undefined; format?: "pct" | "pts" }) {
  if (precedent === null || precedent === undefined) return null;
  if (format === "pts") {
    const d = actuel - precedent;
    if (Math.abs(d) < 0.5) return <span className="text-xs text-muted-foreground">= N-1</span>;
    return <span className={cn("text-xs font-medium", d > 0 ? "text-emerald-700" : "text-red-700")}>{d > 0 ? "+" : ""}{Math.round(d)} pts vs N-1</span>;
  }
  if (precedent <= 0) return <span className="text-xs text-muted-foreground">— vs N-1</span>;
  const d = ((actuel - precedent) / precedent) * 100;
  if (Math.abs(d) < 0.5) return <span className="text-xs text-muted-foreground">= N-1</span>;
  return <span className={cn("text-xs font-medium", d > 0 ? "text-emerald-700" : "text-red-700")}>{d > 0 ? "+" : ""}{Math.round(d)} % vs N-1</span>;
}

function Tuile({ label, valeur, sous, ecart }: { label: string; valeur: string; sous?: string; ecart?: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums leading-tight md:text-2xl">{valeur}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        {sous ? <span>{sous}</span> : null}
        {ecart}
      </div>
    </div>
  );
}

export function StatistiquesIndicateurs({ year, actuel, precedent }: { year: number; actuel: Indicateurs; precedent: Indicateurs | null }) {
  const [ouvert, setOuvert] = useState<number | null>(null);
  const moisAvecActivite = actuel.mois.filter((m) => m.nuitees > 0 || m.resas > 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Indicateurs {year}</CardTitle>
          <CardDescription>
            CA brut = ce que paient les voyageurs. Commissions = frais de service Airbnb / Booking.com transmis par Beds24. CA net = brut − commissions. ADR = prix moyen par nuit vendue, RevPAR = revenu par nuit
            disponible.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tuile label="CA brut" valeur={euros(actuel.brut)} sous={`${actuel.resas} résa${actuel.resas > 1 ? "s" : ""}`} ecart={<Ecart actuel={actuel.brut} precedent={precedent?.brut} />} />
          <Tuile
            label="Commissions"
            valeur={euros(actuel.commissions)}
            sous={actuel.tauxCommission !== null ? `${Math.round(actuel.tauxCommission * 10) / 10} % du brut` : "non transmises"}
            ecart={<Ecart actuel={actuel.commissions} precedent={precedent?.commissions} />}
          />
          <Tuile label="CA net" valeur={euros(actuel.net)} sous={actuel.menage > 0 ? `dont ménage facturé ${euros(actuel.menage)}` : undefined} ecart={<Ecart actuel={actuel.net} precedent={precedent?.net} />} />
          <Tuile label="Extras" valeur={euros(actuel.extras)} sous="services confirmés" ecart={<Ecart actuel={actuel.extras} precedent={precedent?.extras} />} />
          <Tuile
            label="Occupation"
            valeur={pct(actuel.occupation)}
            sous={`${actuel.nuitees.toLocaleString("fr-FR")} / ${actuel.nuitsDisponibles.toLocaleString("fr-FR")} nuits`}
            ecart={<Ecart actuel={actuel.occupation} precedent={precedent?.occupation} format="pts" />}
          />
          <Tuile label="ADR" valeur={eurosCents(actuel.adr)} sous="prix moyen par nuit" ecart={<Ecart actuel={actuel.adr} precedent={precedent?.adr} />} />
          <Tuile label="RevPAR" valeur={eurosCents(actuel.revpar)} sous="par nuit disponible" ecart={<Ecart actuel={actuel.revpar} precedent={precedent?.revpar} />} />
          <Tuile
            label="Séjour moyen"
            valeur={jours(actuel.dureeMoyenne)}
            sous={actuel.delaiMoyen !== null ? `réservé ${Math.round(actuel.delaiMoyen)} j à l'avance` : undefined}
            ecart={<Ecart actuel={actuel.dureeMoyenne} precedent={precedent?.dureeMoyenne} />}
          />
        </CardContent>
        {actuel.resasSansCommission > 0 ? (
          <CardContent className="pt-0">
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {actuel.resasSansCommission} réservation{actuel.resasSansCommission > 1 ? "s" : ""} sans commission connue (direct, ou plateforme non transmise) : comptée{actuel.resasSansCommission > 1 ? "s" : ""} à 0 de commission.
            </p>
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mois par mois</CardTitle>
          <CardDescription>Cliquez sur un mois pour voir ses arrivées, jusqu&apos;à la réservation.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mois</TableHead>
                <TableHead className="text-right">Arrivées</TableHead>
                <TableHead className="text-right">Nuitées</TableHead>
                <TableHead className="text-right">Occupation</TableHead>
                <TableHead className="text-right">CA brut</TableHead>
                <TableHead className="hidden text-right md:table-cell">Commissions</TableHead>
                <TableHead className="text-right">CA net</TableHead>
                <TableHead className="hidden text-right md:table-cell">ADR</TableHead>
                <TableHead className="hidden text-right md:table-cell">RevPAR</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {moisAvecActivite.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground">
                    Aucune nuitée sur {year}.
                  </TableCell>
                </TableRow>
              ) : null}
              {moisAvecActivite.map((m) => (
                <LigneMois key={m.mois} m={m} ouvert={ouvert === m.mois} basculer={() => setOuvert((o) => (o === m.mois ? null : m.mois))} />
              ))}
              <TableRow className="font-semibold">
                <TableCell>Total</TableCell>
                <TableCell className="text-right tabular-nums">{actuel.resas}</TableCell>
                <TableCell className="text-right tabular-nums">{actuel.nuitees}</TableCell>
                <TableCell className="text-right tabular-nums">{pct(actuel.occupation)}</TableCell>
                <TableCell className="text-right tabular-nums">{euros(actuel.brut)}</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{euros(actuel.commissions)}</TableCell>
                <TableCell className="text-right tabular-nums">{euros(actuel.net)}</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{eurosCents(actuel.adr)}</TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{eurosCents(actuel.revpar)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function LigneMois({ m, ouvert, basculer }: { m: MoisIndicateurs; ouvert: boolean; basculer: () => void }) {
  return (
    <>
      <TableRow className="cursor-pointer select-none hover:bg-muted/40" onClick={basculer}>
        <TableCell className="font-medium">
          <span className="inline-flex items-center gap-1.5">
            {ouvert ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
            {MOIS_LABELS[m.mois]}
          </span>
        </TableCell>
        <TableCell className="text-right tabular-nums">{m.resas || "–"}</TableCell>
        <TableCell className="text-right tabular-nums">{m.nuitees || "–"}</TableCell>
        <TableCell className="text-right tabular-nums">{m.nuitees ? pct(m.occupation) : "–"}</TableCell>
        <TableCell className="text-right tabular-nums">{m.brut ? euros(m.brut) : "–"}</TableCell>
        <TableCell className="hidden text-right tabular-nums md:table-cell">{m.commissions ? euros(m.commissions) : "–"}</TableCell>
        <TableCell className="text-right tabular-nums">{m.net ? euros(m.net) : "–"}</TableCell>
        <TableCell className="hidden text-right tabular-nums md:table-cell">{m.adr ? eurosCents(m.adr) : "–"}</TableCell>
        <TableCell className="hidden text-right tabular-nums md:table-cell">{m.revpar ? eurosCents(m.revpar) : "–"}</TableCell>
      </TableRow>
      {ouvert ? (
        <TableRow className="bg-muted/30 hover:bg-muted/30">
          <TableCell colSpan={9} className="p-0">
            {m.reservations.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">Aucune arrivée ce mois-ci (les nuitées viennent de séjours commencés le mois précédent).</p>
            ) : (
              <ul className="divide-y">
                {m.reservations.map((r) => {
                  const meta = SOURCE_META[r.canal];
                  return (
                    <li key={r.id}>
                      <Link href={`/reservations/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/60">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold text-white" style={{ background: meta.brand }} title={meta.label}>
                          {meta.letter}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{r.guestName}</span>
                          <span className="text-muted-foreground"> · {r.villaNom}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {r.checkIn.slice(8, 10)}/{r.checkIn.slice(5, 7)} → {r.checkOut.slice(8, 10)}/{r.checkOut.slice(5, 7)} · {r.nuits} nuit{r.nuits > 1 ? "s" : ""}
                          {r.delai !== null ? ` · J-${r.delai}` : ""}
                        </span>
                        <span className="w-20 text-right tabular-nums">{euros(r.brut)}</span>
                        <span className="hidden w-20 text-right tabular-nums text-muted-foreground md:inline">{r.commission !== null ? `− ${euros(r.commission)}` : "–"}</span>
                        <span className="w-20 text-right font-medium tabular-nums">{euros(r.net)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
