"use client";

import { useState, useTransition } from "react";
import Link from "@/components/app/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { changerStatutDevis } from "@/lib/actions/devis";
import { calculerTotauxDevis, libelleStatutDevis, STATUTS_DEVIS, type StatutDevis } from "@/lib/devis-calcul";
import { formaterTotaux } from "@/lib/compta-reservation-format";
import type { Devis } from "@/lib/devis-db";

export const CLASSE_STATUT: Record<StatutDevis, string> = {
  brouillon: "bg-muted text-muted-foreground",
  envoye: "bg-sky-100 text-sky-800",
  accepte: "bg-emerald-100 text-emerald-800",
  refuse: "bg-red-100 text-red-800",
  expire: "bg-amber-100 text-amber-800",
};

export function PastilleStatutDevis({ statut }: { statut: StatutDevis }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${CLASSE_STATUT[statut]}`}>{libelleStatutDevis(statut)}</span>;
}

function dateCourte(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: iso.length === 10 ? "UTC" : "Africa/Casablanca" });
}

export function DevisListe({ devis }: { devis: Devis[] }) {
  const router = useRouter();
  const [filtre, setFiltre] = useState<StatutDevis | "tous">("tous");
  const [enCours, startTransition] = useTransition();

  const nb = (s: StatutDevis) => devis.filter((d) => d.statut === s).length;
  const visibles = devis.filter((d) => filtre === "tous" || d.statut === filtre);

  function changer(id: string, statut: StatutDevis) {
    startTransition(async () => {
      try {
        await changerStatutDevis(id, statut);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant={filtre === "tous" ? "secondary" : "ghost"} onClick={() => setFiltre("tous")}>
            Tous ({devis.length})
          </Button>
          {STATUTS_DEVIS.map((s) => (
            <Button key={s.id} type="button" size="sm" variant={filtre === s.id ? "secondary" : "ghost"} onClick={() => setFiltre(s.id)}>
              {s.label} ({nb(s.id)})
            </Button>
          ))}
        </div>
        <Button asChild size="sm">
          <Link href="/devis/nouveau">Nouveau devis</Link>
        </Button>
      </div>

      {visibles.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun devis dans cette catégorie.</p>
      ) : (
        <div className="space-y-2">
          {visibles.map((d) => {
            const t = calculerTotauxDevis(d.lignes, d.devise, d.remise);
            return (
              <Card key={d.id}>
                <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Link href={`/devis/${d.id}`} className="min-w-0 flex-1 basis-60 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {d.numero} · {d.clientNom}
                      <PastilleStatutDevis statut={d.statut} />
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {d.villaNom ?? (d.lignes.every((l) => l.type === "extra" || l.type === "libre") ? "Extras seuls" : "Sans logement")}
                      {d.debut && d.fin ? ` · du ${dateCourte(d.debut)} au ${dateCourte(d.fin)}` : ""}
                      {d.valideJusqu ? ` · valable jusqu'au ${dateCourte(d.valideJusqu)}` : ""}
                      {d.crePar ? ` · par ${d.crePar}` : ""}
                    </p>
                  </Link>
                  <p className="text-sm font-semibold">{formaterTotaux(t.totaux, d.devise)}</p>
                  <div className="flex gap-1.5">
                    {d.statut !== "accepte" ? (
                      <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => changer(d.id, "accepte")}>
                        Accepté
                      </Button>
                    ) : null}
                    {d.statut !== "refuse" && d.statut !== "accepte" ? (
                      <Button type="button" size="sm" variant="outline" disabled={enCours} onClick={() => changer(d.id, "refuse")}>
                        Refusé
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
