"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formaterMontant } from "@/lib/compta-reservation-format";
import { enregistrerComptage, restaurerMouvement } from "@/lib/actions/caisse-controle";
import type { AlerteCaisse, Comptage, MouvementSupprime } from "@/lib/caisses-controle-db";

// 2026-12-15 (Kamel : « plus minimaliste et épuré ») : avec `repliable`, à partir de deux alertes,
// une seule ligne « 6 points à vérifier » qui se déplie sur la liste (fermée par défaut) : six
// pastilles empilées prenaient la moitié d'un écran de téléphone. Une seule alerte : affichée telle
// quelle. La ligne passe au rouge s'il y a une alerte rouge (écart de caisse) dans le lot.
export function AlertesCaisse({ alertes, repliable = false }: { alertes: AlerteCaisse[]; repliable?: boolean }) {
  if (alertes.length === 0) {
    return <p className="rounded-2xl border border-emerald-500/40 bg-emerald-500/5 px-4 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">Tout est en ordre.</p>;
  }
  const liste = (
    <ul className="space-y-1.5">
      {alertes.map((a, i) => (
        <li
          key={i}
          className={
            a.niveau === "rouge"
              ? "rounded-2xl border border-destructive/40 bg-destructive/5 px-4 py-2.5 text-sm text-destructive"
              : "rounded-2xl border border-amber-500/40 bg-amber-500/5 px-4 py-2.5 text-sm text-amber-700 dark:text-amber-400"
          }
        >
          {a.texte}
        </li>
      ))}
    </ul>
  );
  if (!repliable || alertes.length < 2) return liste;
  const nbRouges = alertes.filter((a) => a.niveau === "rouge").length;
  return (
    // Un écart de caisse (rouge) ne se cache pas : la liste est alors dépliée d'office.
    <details className="group" open={nbRouges > 0}>
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-sm font-medium marker:content-none select-none [&::-webkit-details-marker]:hidden",
          nbRouges > 0 ? "border-destructive/40 bg-destructive/5 text-destructive" : "border-amber-500/40 bg-amber-500/5 text-amber-700 dark:text-amber-400"
        )}
      >
        <span className="min-w-0">
          {alertes.length} points à vérifier
          {nbRouges > 0 ? `, dont ${nbRouges} urgent${nbRouges > 1 ? "s" : ""}` : ""}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-1.5">{liste}</div>
    </details>
  );
}

// Comptage physique : on saisit d'abord ce qu'on a en main, l'écart n'apparaît qu'ensuite.
export function CompterCaisse({ personne, nom, devises, dernier }: { personne: string; nom: string; devises: string[]; dernier: Comptage[] }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [devise, setDevise] = useState(devises[0] ?? "MAD");
  const [montant, setMontant] = useState("");
  const [resultat, setResultat] = useState<{ ecart: number; devise: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const dernierComptage = dernier[0];

  function valider() {
    const v = Number(montant.replace(",", "."));
    if (!Number.isFinite(v) || montant.trim() === "") return toast.error("Saisis le montant compté.");
    demarrer(async () => {
      try {
        const r = await enregistrerComptage(personne, devise, v);
        setResultat({ ecart: r.ecart, devise });
        setMontant("");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Enregistrement impossible.");
      }
    });
  }

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">Comptage de la caisse</p>
          <p className="text-xs text-muted-foreground">
            {dernierComptage
              ? `Dernier comptage le ${new Date(dernierComptage.le).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} : ${dernierComptage.ecart === 0 ? "aucun écart" : `écart de ${dernierComptage.ecart > 0 ? "+" : ""}${formaterMontant(dernierComptage.ecart, dernierComptage.devise)}`}`
              : `${nom} n'a encore jamais compté sa caisse.`}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => { setOuvert((o) => !o); setResultat(null); }}>
          {ouvert ? "Fermer" : "Compter ma caisse"}
        </Button>
      </div>
      {ouvert ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Compte les espèces de ton avance que tu as vraiment en main, puis saisis le total.</p>
          <div className="flex flex-wrap items-center gap-2">
            {devises.length > 1 ? (
              <select value={devise} onChange={(e) => setDevise(e.target.value)} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
                {devises.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            ) : (
              <span className="text-muted-foreground">{devise}</span>
            )}
            <Input inputMode="decimal" placeholder="Montant compté" value={montant} onChange={(e) => setMontant(e.target.value)} className="h-9 w-40" />
            <Button size="sm" disabled={enCours} onClick={valider}>
              {enCours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Valider"}
            </Button>
          </div>
          {resultat ? (
            <p className={resultat.ecart === 0 ? "font-medium text-emerald-700 dark:text-emerald-400" : "font-medium text-destructive"}>
              {resultat.ecart === 0 ? "Caisse juste, aucun écart." : `Écart : ${resultat.ecart > 0 ? "+" : ""}${formaterMontant(resultat.ecart, resultat.devise)} par rapport au montant attendu.`}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function CorbeilleCaisse({ items }: { items: MouvementSupprime[] }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  if (items.length === 0) return null;
  return (
    <details className="rounded-2xl border border-border bg-card px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">Corbeille ({items.length} mouvement{items.length > 1 ? "s" : ""} supprimé{items.length > 1 ? "s" : ""})</summary>
      <ul className="mt-2 divide-y divide-border">
        {items.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{m.type} {formaterMontant(m.montant, m.devise)}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {m.caisse}{m.description ? ` · ${m.description}` : ""} · supprimé par {m.supprimePar ?? "?"} le {new Date(m.supprimeLe).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
              </span>
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={enCours}
              onClick={() =>
                demarrer(async () => {
                  try {
                    await restaurerMouvement(m.id);
                    toast.success("Mouvement restauré.");
                    router.refresh();
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Restauration impossible.");
                  }
                })
              }
            >
              Restaurer
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
