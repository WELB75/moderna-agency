"use client";

import { useState } from "react";
import Link from "@/components/app/link";
import { ChevronDown, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LIBELLE_ROLE, releveCsv, type Releve } from "@/lib/paiements-mensuels";
import { cn } from "@/lib/utils";

// Relevé mensuel des paiements prestataires (2026-12-05) : calculé automatiquement depuis les
// missions terminées (ménages faits, jours de cuisine dus, interventions avec coût). Une ligne par
// personne, qui s'ouvre sur le détail des missions ; export CSV pour la comptable.

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function lienMois(annee: number, mois: number): string {
  const d = new Date(Date.UTC(annee, mois, 1));
  return `/personnel?onglet=paiements&mois=${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function mad(n: number): string {
  return `${n.toLocaleString("fr-FR")} MAD`;
}

export function PaiementsMensuels({ releve, estMoisCourant }: { releve: Releve; estMoisCourant: boolean }) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  // Les dates arrivent sérialisées (composant client) : on les remet en Date pour l'export.
  const releveDates: Releve = { ...releve, lignes: releve.lignes.map((l) => ({ ...l, details: l.details.map((d) => ({ ...d, date: new Date(d.date) })) })) };

  function telecharger() {
    const csv = releveCsv(releveDates);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `paiements-prestataires-${releve.annee}-${String(releve.mois + 1).padStart(2, "0")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Relevé mensuel</CardTitle>
            <CardDescription>Calculé automatiquement depuis les missions terminées : ménages faits, jours de cuisine dus, interventions avec coût.</CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="icon" className="h-8 w-8" aria-label="Mois précédent">
              <Link href={lienMois(releve.annee, releve.mois - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            </Button>
            <span className="min-w-36 text-center text-sm font-medium capitalize">
              {MOIS[releve.mois]} {releve.annee}
            </span>
            <Button asChild variant="outline" size="icon" className="h-8 w-8" aria-label="Mois suivant" disabled={estMoisCourant}>
              <Link href={lienMois(releve.annee, releve.mois + 1)} aria-disabled={estMoisCourant} className={cn(estMoisCourant && "pointer-events-none opacity-50")}>
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Tuile label="Dû ce mois" valeur={mad(releve.totalDu)} />
          <Tuile label="Déjà payé" valeur={mad(releve.totalPaye)} classe="text-emerald-700" />
          <Tuile label="Reste à payer" valeur={mad(releve.totalReste)} classe={releve.totalReste > 0 ? "text-primary" : undefined} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {releve.lignes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune mission terminée ce mois-ci.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Personne</TableHead>
                  <TableHead>Rôle</TableHead>
                  <TableHead className="text-right">Missions</TableHead>
                  <TableHead className="text-right">Dû</TableHead>
                  <TableHead className="text-right">Payé</TableHead>
                  <TableHead className="text-right">Reste</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {releve.lignes.map((l) => {
                  const cle = `${l.role}|${l.nom}`;
                  const estOuvert = ouvert === cle;
                  return (
                    <LigneGroupe key={cle}>
                      <TableRow className="cursor-pointer select-none hover:bg-muted/40" onClick={() => setOuvert(estOuvert ? null : cle)}>
                        <TableCell className="font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            {estOuvert ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
                            {l.nom}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{LIBELLE_ROLE[l.role]}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {l.missions}
                          {l.role === "cuisine" && l.jours > 0 ? <span className="text-muted-foreground"> · {l.jours} j</span> : null}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{mad(l.du)}</TableCell>
                        <TableCell className="text-right tabular-nums text-emerald-700">{l.paye ? mad(l.paye) : "–"}</TableCell>
                        <TableCell className={cn("text-right font-medium tabular-nums", l.reste > 0 && "text-primary")}>{l.reste ? mad(l.reste) : "–"}</TableCell>
                      </TableRow>
                      {estOuvert ? (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={6} className="p-0">
                            <ul className="divide-y">
                              {l.details.map((d, i) => (
                                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2 text-sm">
                                  <span className="w-14 text-xs text-muted-foreground tabular-nums">{new Date(d.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })}</span>
                                  <span className="min-w-0 flex-1 truncate">
                                    {d.villaNom ? <span className="font-medium">{d.villaNom}</span> : null}
                                    {d.villaNom ? <span className="text-muted-foreground"> · </span> : null}
                                    <span className="text-muted-foreground">{d.libelle}</span>
                                    {d.jours && l.role === "cuisine" ? <span className="text-muted-foreground"> · {d.jours} j</span> : null}
                                  </span>
                                  <span className="tabular-nums">{mad(d.montant)}</span>
                                  <span className={cn("w-14 text-right text-xs", d.paye ? "text-emerald-700" : "text-muted-foreground")}>{d.paye ? "payé" : "à payer"}</span>
                                </li>
                              ))}
                            </ul>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </LigneGroupe>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={telecharger} disabled={releve.lignes.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export CSV (comptable)
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function LigneGroupe({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function Tuile({ label, valeur, classe }: { label: string; valeur: string; classe?: string }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("text-base font-semibold tabular-nums md:text-lg", classe)}>{valeur}</p>
    </div>
  );
}
