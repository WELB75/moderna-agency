"use client";

import { useState, useTransition } from "react";
import { Check, SprayCan, X } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ajouterGrosMenage, definirMontantGrosMenage, definirPayeurGrosMenage, type Payeur } from "@/lib/actions/gros-menage";
import { markAffectationPaidSolo, removePersonnelAffectation, toggleAffectationFait, unmarkAffectationPaid, updateAffectationCommentaire } from "@/lib/actions/personnel";
import type { PersonnelOption } from "@/lib/personnel-options";
import { CommentaireControl, ETAT, ETAT_A_FAIRE, ETAT_FAIT, WhatsAppContactButton, type PersonnelAssigne } from "@/components/app/personnel-affectation-editor";
import { cn } from "@/lib/utils";

// Gros ménage avant l'arrivée (voir lib/actions/gros-menage.ts). Replié tant qu'il n'y a personne.
export function GrosMenage({ reservationId, assignes, options }: { reservationId: string; assignes: PersonnelAssigne[]; options: PersonnelOption[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [enCours, startTransition] = useTransition();

  function faire(action: () => Promise<{ ok: boolean; erreur?: string; message?: string } | void>) {
    startTransition(async () => {
      try {
        const r = await action();
        if (r && !r.ok) toast.error(r.erreur ?? r.message ?? "Erreur.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  if (assignes.length === 0 && !ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground">
        <SprayCan className="h-4 w-4" aria-hidden />
        Gros ménage avant l&apos;arrivée
      </button>
    );
  }

  const pris = new Set(assignes.map((a) => a.personnelId));
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-background text-sm" aria-label="Gros ménage avant l'arrivée">
      <h3 className="flex items-center gap-1.5 px-3 pt-3 text-sm font-semibold">
        <SprayCan className="h-4 w-4 text-muted-foreground" aria-hidden />
        Gros ménage avant l&apos;arrivée
      </h3>

      <div className="space-y-2 p-3">
        {assignes.map((a) => {
          const fait = Boolean(a.faitAt);
          const paye = Boolean(a.payeAt);
          return (
            <div key={a.affectationId} className="space-y-2 rounded-lg bg-muted/40 p-2.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium">{a.nom}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  defaultValue={a.montantMenage ?? 0}
                  key={a.montantMenage ?? 0}
                  disabled={enCours || paye}
                  aria-label={`Montant pour ${a.nom} en MAD`}
                  onBlur={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (n !== (a.montantMenage ?? 0)) faire(() => definirMontantGrosMenage(a.affectationId, n));
                  }}
                  className="h-8 w-20 rounded-md border border-border bg-background px-2 text-right tabular-nums disabled:opacity-60 max-md:h-10"
                />
                <span className="text-xs text-muted-foreground">MAD</span>
                {a.telephone ? <WhatsAppContactButton telephone={a.telephone} nom={a.nom} /> : null}
                <button type="button" disabled={enCours} onClick={() => faire(() => removePersonnelAffectation(a.affectationId))} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted max-md:h-9 max-md:w-9" aria-label={`Retirer ${a.nom}`}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" disabled={enCours} aria-pressed={fait} onClick={() => faire(() => toggleAffectationFait(a.affectationId, !fait))} className={cn(ETAT, fait ? ETAT_FAIT : ETAT_A_FAIRE)}>
                  {fait ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  {fait ? "Fait" : "Marquer fait"}
                </button>
                <button type="button" disabled={enCours} aria-pressed={paye} onClick={() => faire(() => (paye ? unmarkAffectationPaid(a.affectationId) : markAffectationPaidSolo(a.affectationId)))} className={cn(ETAT, paye ? ETAT_FAIT : ETAT_A_FAIRE)}>
                  {paye ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  {paye ? "Payée" : "Marquer payée"}
                </button>
                <Select value={a.payeur ?? "a_decider"} disabled={enCours} onValueChange={(v) => faire(() => definirPayeurGrosMenage(a.affectationId, v === "a_decider" ? null : (v as Payeur)))}>
                  <SelectTrigger className="h-8 w-44 rounded-lg text-xs max-md:data-[size=default]:h-9" aria-label="Qui paie">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="a_decider">Qui paie : à décider</SelectItem>
                    <SelectItem value="moderna">Payé par Moderna</SelectItem>
                    <SelectItem value="proprietaire">Payé par le propriétaire</SelectItem>
                  </SelectContent>
                </Select>
                <CommentaireControl commentaire={a.commentaire} disabled={enCours} onSave={(c) => faire(() => updateAffectationCommentaire(a.affectationId, c))} title="Note (ex. gros ménage après travaux)" />
              </div>
            </div>
          );
        })}

        <Select value="" disabled={enCours} onValueChange={(id) => faire(() => ajouterGrosMenage(reservationId, id))}>
          <SelectTrigger className="h-9 w-full rounded-lg text-sm max-md:data-[size=default]:h-10">
            <SelectValue placeholder={assignes.length === 0 ? "Choisir la femme de ménage" : "+ Ajouter une autre femme de ménage"} />
          </SelectTrigger>
          <SelectContent>
            {options.filter((o) => !pris.has(o.id)).map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}
