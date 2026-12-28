"use client";

import { formaterMontant } from "@/lib/compta-reservation-format";
import { useMemo, useState } from "react";
import Image from "next/image";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DomaineBadge } from "@/components/app/domaine-badge";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { deleteCashEntry } from "@/lib/actions/caisse";
import { cn } from "@/lib/utils";
import { CATEGORIE_LABELS, TYPE_LABELS, type Entry } from "@/lib/caisse-labels";
import { AGENCE_LIBELLE, lireDepenseAgence } from "@/lib/depense-agence";

export function CaisseMouvementsList({ entries }: { entries: Entry[] }) {
  const [categorieFiltre, setCategorieFiltre] = useState("toutes");

  const categoriesPresentes = useMemo(
    () => Array.from(new Set(entries.filter((e) => e.categorie).map((e) => e.categorie!))),
    [entries]
  );

  const entriesFiltrees = useMemo(() => {
    if (categorieFiltre === "toutes") return entries;
    return entries.filter((e) => e.categorie === categorieFiltre);
  }, [entries, categorieFiltre]);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 max-sm:px-3">
        <CardTitle className="text-base">Mouvements</CardTitle>
        {categoriesPresentes.length > 0 ? (
          <Select value={categorieFiltre} onValueChange={setCategorieFiltre}>
            <SelectTrigger className="w-full sm:w-[220px]" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="toutes">Toutes les dépenses</SelectItem>
              {categoriesPresentes.map((c) => (
                <SelectItem key={c} value={c}>
                  {CATEGORIE_LABELS[c] ?? c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2 max-sm:px-3">
        {entriesFiltrees.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun mouvement enregistré.</p>
        ) : (
          entriesFiltrees.map((e) => {
            const { agence, description } = lireDepenseAgence(e);
            return (
            <div key={e.id} className="min-w-0 rounded-lg border p-3">
              {/* Étiquettes qui passent à la ligne, montant et corbeille toujours visibles à droite : sur
                  téléphone, la ligne trop large poussait « Sans justificatif » et le montant hors de la
                  carte (Kamel, 2026-12-24). */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <Badge
                    variant={e.type === "remise" || e.type === "loyer" || e.type === "extra" ? "secondary" : "outline"}
                    className={cn(
                      e.type === "loyer" && "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400",
                      e.type === "extra" && "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-400"
                    )}
                  >
                    {TYPE_LABELS[e.type]}
                  </Badge>
                  {e.categorie ? (
                    <Badge variant="outline" className="border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-300">
                      {CATEGORIE_LABELS[e.categorie] ?? e.categorie}
                    </Badge>
                  ) : null}
                  {e.type === "depense" && (!e.photoUrls || e.photoUrls.length === 0) ? (
                    <Badge variant="outline" className="border-destructive/40 bg-destructive/10 text-destructive">
                      Sans justificatif
                    </Badge>
                  ) : null}
                  {e.type === "depense" && e.financePar === "loyers_perso" ? (
                    <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">
                      Payé avec mes loyers
                    </Badge>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="whitespace-nowrap font-semibold tabular-nums">
                    {e.type === "remise" || e.type === "loyer" || e.type === "extra" ? "+" : "-"}
                    {formaterMontant(Number(e.montant), e.devise)}
                  </span>
                  <ConfirmDeleteButton
                    action={deleteCashEntry.bind(null, e.id)}
                    title="Supprimer ce mouvement ?"
                    description="Le mouvement ira dans la corbeille : un administrateur pourra le restaurer."
                  />
                </div>
              </div>
              <div className="min-w-0">
                {description ? <p className="mt-1.5 break-words text-sm">{description}</p> : null}
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {e.domaineNom ? <DomaineBadge nom={e.domaineNom} className="text-xs" /> : null}
                  {agence ? <span className="text-xs text-muted-foreground">{AGENCE_LIBELLE}</span> : null}
                  {e.villaNom ? (
                    <span className="text-xs text-muted-foreground">
                      {e.villaNom} (n°{e.villaNumero})
                    </span>
                  ) : null}
                  {e.responsable ? (
                    <span className="text-xs text-muted-foreground">· {e.responsable}</span>
                  ) : null}
                  {e.guestName ? (
                    <span className="text-xs font-medium text-foreground">· Client : {e.guestName}</span>
                  ) : (e.categorie === "femmes_menage" || e.categorie === "cuisinieres") && !agence ? (
                    <span className="text-xs text-amber-600 dark:text-amber-400">· Séjour à préciser</span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Ajouté par {e.createdByName ?? "Équipe"} ·{" "}
                  {format(new Date(e.createdAt), "d MMM yyyy HH:mm", { locale: fr })}
                </p>
                {e.photoUrls && e.photoUrls.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {e.photoUrls.map((url) => (
                      <a key={url} href={url} target="_blank" rel="noreferrer" className="relative h-16 w-16 overflow-hidden rounded-md border">
                        <Image src={url} alt="" fill sizes="64px" className="object-cover" />
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
