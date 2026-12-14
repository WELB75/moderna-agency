"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formaterMontant } from "@/lib/compta-reservation-format";
import { declarerRemise, annulerRemise, confirmerRemise, refuserRemise } from "@/lib/actions/caisse-remises";
import type { CaissePerso } from "@/lib/caisses-perso";

export type ExtraAffiche = { id: string; reservationId: string; montant: number; devise: string; le: string; client: string | null; logement: string | null; prestation: string | null; remiseId: string | null };
export type RemiseAffichee = { id: string; montant: number; devise: string; nbLignes: number; creeLe: string; creePar: string | null };

const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

// Espèces encaissées chez les clients, séparées de l'avance (jamais additionnées). Une remise se
// fait en deux temps : la personne remet, un administrateur confirme « Reçu ».
export function ExtrasARemettre({
  personne,
  nom,
  extras,
  remisesEnAttente,
  estAdmin,
}: {
  personne: CaissePerso;
  nom: string;
  extras: ExtraAffiche[];
  remisesEnAttente: RemiseAffichee[];
  estAdmin: boolean;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [occupe, setOccupe] = useState<string | null>(null);
  const [montantDiff, setMontantDiff] = useState<Record<string, string>>({});

  const libres = extras.filter((e) => !e.remiseId);
  const devises = [...new Set(libres.map((e) => e.devise))].sort();

  function agir(cle: string, fn: () => Promise<unknown>, ok: string) {
    setOccupe(cle);
    demarrer(async () => {
      try {
        await fn();
        toast.success(ok);
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Action impossible.");
      } finally {
        setOccupe(null);
      }
    });
  }

  if (libres.length === 0 && remisesEnAttente.length === 0) {
    return (
      <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">Aucune espèce encaissée chez les clients à remettre.</p>
    );
  }

  return (
    <div className="space-y-3">
      {remisesEnAttente.map((r) => (
        <div key={r.id} className="space-y-2 rounded-2xl border border-sky-500/40 bg-sky-500/5 px-4 py-3 text-sm">
          <p className="font-medium">
            En transit : {formaterMontant(r.montant, r.devise)} <span className="font-normal text-muted-foreground">· {r.nbLignes} extra(s), remis le {jour(r.creeLe)}</span>
          </p>
          {estAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={enCours} onClick={() => agir(`ok-${r.id}`, () => confirmerRemise(r.id, montantDiff[r.id] ? Number(montantDiff[r.id].replace(",", ".")) : undefined), "Remise reçue.")}>
                {occupe === `ok-${r.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Reçu"}
              </Button>
              <Input
                inputMode="decimal"
                placeholder="Montant différent ?"
                value={montantDiff[r.id] ?? ""}
                onChange={(e) => setMontantDiff((m) => ({ ...m, [r.id]: e.target.value }))}
                className="h-8 w-40 text-sm"
              />
              <Button size="sm" variant="outline" disabled={enCours} onClick={() => agir(`no-${r.id}`, () => refuserRemise(r.id, "Refusée"), "Remise refusée.")}>
                Refuser
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <span>En attente de confirmation par un administrateur.</span>
              <Button size="sm" variant="outline" disabled={enCours} onClick={() => agir(`an-${r.id}`, () => annulerRemise(r.id), "Remise annulée.")}>
                Annuler
              </Button>
            </div>
          )}
        </div>
      ))}

      {libres.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Encaissé chez les clients, à remettre à l&apos;agence</p>
            <div className="flex flex-wrap gap-2">
              {devises.map((d) => {
                const total = libres.filter((e) => e.devise === d).reduce((s, e) => s + e.montant, 0);
                return (
                  <Button key={d} size="sm" disabled={enCours} onClick={() => agir(`rem-${d}`, () => declarerRemise(personne, d), `Remise de ${nom} enregistrée, en attente de confirmation.`)} className="bg-amber-600 text-white hover:bg-amber-700">
                    {occupe === `rem-${d}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : `Remettre ${formaterMontant(total, d)}`}
                  </Button>
                );
              })}
            </div>
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card text-sm">
            {libres.map((e) => (
              <li key={e.id}>
                <Link href={`/reservations/${e.reservationId}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{e.client ?? "Client"}</span>
                    <span className="text-muted-foreground">
                      {e.logement ? ` · ${e.logement}` : ""}
                      {e.prestation ? ` · ${e.prestation}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{jour(e.le)}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{formaterMontant(e.montant, e.devise)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
