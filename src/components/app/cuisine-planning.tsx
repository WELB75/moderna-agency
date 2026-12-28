"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { Check, ChefHat, X } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { affecterCuisiniere, changerCuisiniereDuJour, definirRepas, retirerCuisiniere } from "@/lib/actions/cuisine-repas";
import { markAffectationPaidSolo, setAffectationQualiteNote, unmarkAffectationPaid, updateAffectationCommentaire } from "@/lib/actions/personnel";
import { REPAS, LIBELLE_REPAS, joursDuSejour, partsCuisiniere, type Repas, type RepasLigne } from "@/lib/cuisine-repas-format";
import { estPayeParProprietaire, nbRepasCuisine, TARIF_REPAS } from "@/lib/personnel-tarifs";
import type { PersonnelOption } from "@/lib/personnel-options";
import {
  CommentaireControl,
  ETAT,
  ETAT_A_FAIRE,
  ETAT_FAIT,
  QualiteNoteControl,
  WhatsAppContactButton,
  type PersonnelAssigne,
} from "@/components/app/personnel-affectation-editor";
import { cn } from "@/lib/utils";

// Planning de cuisine repas par repas (Kamel, 2026-12-19) : Mohamed choisit la cuisinière, puis coche
// pour chaque jour du séjour le petit-déjeuner, le déjeuner et le dîner qu'elle a préparés, et peut
// changer de cuisinière un jour donné. Chaque repas vaut 100 MAD pour la cuisinière ; le décompte
// (DecomptePersonnel) en tire ce qu'on lui remet et ce que Moderna garde. Remplace, sur la carte
// réservation, l'ancien bloc « jours + petit-déj / petit-déj + déjeuner ».
type Action = { type: "repas"; jour: string; repas: Repas; personnelId: string | null } | { type: "jour"; jour: string; personnelId: string };

function reducer(lignes: RepasLigne[], a: Action): RepasLigne[] {
  if (a.type === "jour") return lignes.map((l) => (l.jour === a.jour ? { ...l, personnelId: a.personnelId } : l));
  const sans = lignes.filter((l) => !(l.jour === a.jour && l.repas === a.repas));
  return a.personnelId ? [...sans, { jour: a.jour, repas: a.repas, personnelId: a.personnelId }] : sans;
}

const libelleJour = (jour: string) => new Date(`${jour}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const mad = (n: number) => `${n.toLocaleString("fr-FR").replace(/ /g, " ")} MAD`;

export function CuisinePlanning({
  reservationId,
  checkIn,
  checkOut,
  assignes,
  options,
  repas: repasInitiaux,
  payeParProprietaireNoms,
}: {
  reservationId: string;
  checkIn: Date;
  checkOut: Date;
  assignes: PersonnelAssigne[];
  options: PersonnelOption[];
  repas: RepasLigne[];
  payeParProprietaireNoms: string[];
}) {
  const [repas, appliquer] = useOptimistic(repasInitiaux, reducer);
  const [enCours, startTransition] = useTransition();
  const [principale, setPrincipale] = useState<string>(assignes[0]?.personnelId ?? "");
  const [payes, setPayes] = useState<Record<string, boolean>>(Object.fromEntries(assignes.map((a) => [a.affectationId, Boolean(a.payeAt)])));

  const jours = useMemo(() => joursDuSejour(new Date(checkIn), new Date(checkOut)), [checkIn, checkOut]);
  const nuits = Math.max(1, jours.length - 1);
  const nomDe = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of options) m.set(o.id, o.nom);
    for (const a of assignes) m.set(a.personnelId, a.nom);
    return m;
  }, [options, assignes]);

  function signaler(r: { ok: boolean; erreur?: string; avertissement?: string }) {
    if (!r.ok) toast.error(r.erreur ?? "Erreur.");
    else if (r.avertissement) toast.warning(r.avertissement);
  }

  function choisirPrincipale(id: string) {
    setPrincipale(id);
    startTransition(async () => {
      try {
        signaler(await affecterCuisiniere(reservationId, id));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function basculer(jour: string, r: Repas) {
    const existant = repas.find((l) => l.jour === jour && l.repas === r);
    const autreDuJour = repas.find((l) => l.jour === jour)?.personnelId;
    const qui = existant ? null : (autreDuJour ?? principale);
    if (!existant && !qui) {
      toast.error("Choisissez d'abord la cuisinière du séjour.");
      return;
    }
    startTransition(async () => {
      appliquer({ type: "repas", jour, repas: r, personnelId: qui || null });
      try {
        signaler(await definirRepas(reservationId, jour, r, qui || null));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function changerDuJour(jour: string, personnelId: string) {
    startTransition(async () => {
      appliquer({ type: "jour", jour, personnelId });
      try {
        signaler(await changerCuisiniereDuJour(reservationId, jour, personnelId));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function basculerPaye(a: PersonnelAssigne) {
    const paye = payes[a.affectationId] ?? false;
    startTransition(async () => {
      setPayes((p) => ({ ...p, [a.affectationId]: !paye }));
      try {
        const r = paye ? await unmarkAffectationPaid(a.affectationId) : await markAffectationPaidSolo(a.affectationId);
        if (r.ok) toast.success(paye ? "Paiement annulé, dépense retirée de la caisse." : "Marquée payée et ajoutée à la caisse.");
        else {
          setPayes((p) => ({ ...p, [a.affectationId]: paye }));
          toast.error(r.message ?? "Erreur.");
        }
      } catch (err) {
        setPayes((p) => ({ ...p, [a.affectationId]: paye }));
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function retirer(a: PersonnelAssigne) {
    startTransition(async () => {
      try {
        signaler(await retirerCuisiniere(reservationId, a.personnelId));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const cuisinieres = assignes.map((a) => {
    const siens = repas.filter((l) => l.personnelId === a.personnelId);
    const detail = siens.length > 0 || a.nbRepas != null;
    const nb = detail ? siens.length : nbRepasCuisine(a, nuits);
    const nbJours = detail ? new Set(siens.map((l) => l.jour)).size : (a.nbJours ?? nuits);
    const proprietaire = estPayeParProprietaire(payeParProprietaireNoms, a.nom);
    return { a, nb, nbJours, montant: proprietaire ? 0 : (siens.length > 0 ? partsCuisiniere(repas, a.personnelId) : nb) * TARIF_REPAS, proprietaire };
  });
  const totalRepas = cuisinieres.reduce((t, c) => t + c.nb, 0);
  const totalMontant = cuisinieres.reduce((t, c) => t + c.montant, 0);
  const idsAssignes = new Set(assignes.map((a) => a.personnelId));
  const choixPrincipale = [...options].sort((x, y) => Number(idsAssignes.has(y.id)) - Number(idsAssignes.has(x.id)));

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-background text-sm" aria-label="Planning cuisine">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 pt-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <ChefHat className="h-4 w-4 text-muted-foreground" aria-hidden />
          Cuisine
        </h3>
        <p className="text-xs text-muted-foreground">
          {totalRepas > 0 ? (
            <>
              <span className="font-medium text-foreground">{totalRepas} repas</span> · {mad(totalMontant)} pour la cuisinière
            </>
          ) : (
            "Aucun repas noté"
          )}
        </p>
      </div>

      <div className="px-3 pb-2 pt-2">
        <p className="mb-1 text-[0.6875rem] font-medium uppercase tracking-wide text-muted-foreground">Cuisinière du séjour</p>
        <Select value={principale} onValueChange={choisirPrincipale} disabled={enCours}>
          <SelectTrigger className="h-9 w-full rounded-lg text-sm sm:w-64 max-md:data-[size=default]:h-10">
            <SelectValue placeholder="Choisir la cuisinière" />
          </SelectTrigger>
          <SelectContent>
            {choixPrincipale.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ul className="divide-y divide-border/60 border-t border-border/60">
        {jours.map((jour, i) => {
          const duJour = repas.filter((l) => l.jour === jour);
          const cuisinieresDuJour = [...new Set(duJour.map((l) => l.personnelId))];
          return (
            // 2026-12-20 (Kamel, capture du téléphone : « c'est pas propre, on comprend rien ») : sur
            // téléphone, chaque jour tient sur deux lignes droites — le jour à gauche et la
            // cuisinière du jour à droite, puis les trois repas en trois boutons de même largeur.
            // Sur ordinateur, tout reste sur une ligne.
            <li key={jour} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <div className="order-1 min-w-0 flex-1 md:w-24 md:flex-none md:shrink-0">
                <p className="flex items-baseline gap-1.5 md:block">
                  <span className="inline-block text-sm font-medium first-letter:uppercase">{libelleJour(jour)}</span>
                  {i === 0 ? <span className="text-[0.6875rem] text-muted-foreground md:block">Arrivée</span> : i === jours.length - 1 ? <span className="text-[0.6875rem] text-muted-foreground md:block">Départ</span> : null}
                </p>
              </div>
              <div className="order-3 grid basis-full grid-cols-3 gap-1.5 md:order-2 md:flex md:basis-auto md:flex-wrap" role="group" aria-label={`Repas du ${libelleJour(jour)}`}>
                {REPAS.map((r) => {
                  const coche = duJour.some((l) => l.repas === r);
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={coche}
                      disabled={enCours}
                      onClick={() => basculer(jour, r)}
                      className={cn(
                        "inline-flex h-8 min-w-0 items-center justify-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors active:scale-[0.97] max-md:h-10 max-md:px-1.5 max-md:text-[0.8125rem]",
                        coche ? "border-foreground bg-foreground text-background" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {coche ? <Check className="h-3 w-3 shrink-0" /> : null}
                      <span className="truncate">{LIBELLE_REPAS[r]}</span>
                    </button>
                  );
                })}
              </div>
              {duJour.length > 0 ? (
                <div className="order-2 min-w-0 md:order-3 md:ml-auto">
                  <Select value={cuisinieresDuJour.length === 1 ? cuisinieresDuJour[0] : ""} onValueChange={(v) => changerDuJour(jour, v)} disabled={enCours}>
                    <SelectTrigger className="h-8 w-36 rounded-lg text-xs max-md:data-[size=default]:h-9" aria-label="Cuisinière de ce jour">
                      <SelectValue placeholder={cuisinieresDuJour.length > 1 ? "Plusieurs" : "Cuisinière"} />
                    </SelectTrigger>
                    <SelectContent>
                      {choixPrincipale.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.nom}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {cuisinieres.length > 0 ? (
        <div className="space-y-2 border-t border-border/60 p-3">
          {cuisinieres.map(({ a, nb, nbJours, montant, proprietaire }) => {
            const paye = payes[a.affectationId] ?? false;
            return (
              <div key={a.affectationId} className="rounded-lg bg-muted/40">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 py-2 pl-3 pr-1.5">
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block truncate text-sm font-medium">{a.nom}</span>
                    <span className="block text-xs text-muted-foreground">
                      {proprietaire ? "Payée par le propriétaire" : `${nb} repas sur ${nbJours} jour${nbJours > 1 ? "s" : ""} = ${mad(montant)}`}
                    </span>
                  </span>
                  {!proprietaire ? (
                    <button
                      type="button"
                      onClick={() => basculerPaye(a)}
                      disabled={enCours}
                      aria-pressed={paye}
                      className={cn(ETAT, paye ? ETAT_FAIT : ETAT_A_FAIRE)}
                      title={paye ? "Payée : cliquer pour annuler (retire aussi la dépense de la caisse)" : `Marquer payée (${mad(montant)}) : la dépense est ajoutée à la caisse`}
                    >
                      {paye ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                      {paye ? "Payée" : "Marquer payée"}
                    </button>
                  ) : null}
                  {a.telephone ? <WhatsAppContactButton telephone={a.telephone} nom={a.nom} /> : null}
                  <button
                    type="button"
                    onClick={() => retirer(a)}
                    disabled={enCours}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 max-md:h-9 max-md:w-9"
                    aria-label={`Retirer ${a.nom}`}
                    title="Retirer cette cuisinière et ses repas"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 px-3 py-1.5">
                  <QualiteNoteControl
                    qualiteNote={a.qualiteNote}
                    disabled={enCours}
                    onSetQualiteNote={(note) =>
                      startTransition(async () => {
                        try {
                          await setAffectationQualiteNote(a.affectationId, note);
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "Erreur.");
                        }
                      })
                    }
                    title="Note qualité sur la cuisine constatée (moyenne affichée sur la fiche de la personne)"
                  />
                  <CommentaireControl
                    commentaire={a.commentaire}
                    disabled={enCours}
                    onSave={(c) =>
                      startTransition(async () => {
                        try {
                          await updateAffectationCommentaire(a.affectationId, c);
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "Erreur.");
                        }
                      })
                    }
                    title="Remarque libre sur cette affectation"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <p className="border-t border-border/60 px-3 py-2 text-[0.6875rem] text-muted-foreground">
        Chaque repas (petit-déjeuner, déjeuner ou dîner) = 100 MAD pour la cuisinière. Le client paie par jour : 1 repas 200 MAD, 2 repas 300 MAD, les 3 repas 500 MAD. Un dîner seul dans la journée : 300 MAD au client, 200 MAD pour la cuisinière. Pour une autre cuisinière un jour donné, changez-la sur la ligne du jour.
      </p>
    </section>
  );
}
