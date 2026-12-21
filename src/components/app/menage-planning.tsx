"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { BrushCleaning, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { affecterFemmeDeMenage, definirService, retirerFemmeDeMenage } from "@/lib/actions/menage-jours";
import { markAffectationPaidSolo, setAffectationQualiteNote, toggleAffectationFait, unmarkAffectationPaid, updateAffectationCommentaire } from "@/lib/actions/personnel";
import { joursDuSejour } from "@/lib/cuisine-repas-format";
import { LIBELLE_SERVICE, TYPES_SERVICE, libelleResume, resumerServices, tarifService, type ServiceLigne, type TypeService } from "@/lib/menage-jours-format";
import { estPayeParProprietaire, tarifMenageJournalier, type VillaTarifContext } from "@/lib/personnel-tarifs";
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

// Planning de ménage jour par jour (Kamel, 2026-12-20) : pendant le séjour, la femme de ménage passe
// soit pour un rafraîchissement (100 MAD), soit pour un vrai ménage (200 MAD). Mohamed choisit la
// personne, puis note pour chaque jour du séjour ce qui a été fait, et peut changer de personne un
// jour donné. Le décompte (DecomptePersonnel) en tire ce qu'on lui remet. Le ménage de départ
// n'est pas concerné (un seul jour, tarif fixe : voir PersonnelAffectationEditor).
type Action = { type: "service"; jour: string; service: TypeService | null; personnelId: string | null } | { type: "jour"; jour: string; personnelId: string };

function reducer(lignes: ServiceLigne[], a: Action): ServiceLigne[] {
  if (a.type === "jour") return lignes.map((l) => (l.jour === a.jour ? { ...l, personnelId: a.personnelId } : l));
  const sans = lignes.filter((l) => l.jour !== a.jour);
  return a.service && a.personnelId ? [...sans, { jour: a.jour, type: a.service, personnelId: a.personnelId }] : sans;
}

const libelleJour = (jour: string) => new Date(`${jour}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const mad = (n: number) => `${n.toLocaleString("fr-FR").replace(/ /g, " ")} MAD`;

export function MenagePlanning({
  reservationId,
  checkIn,
  checkOut,
  assignes,
  options,
  services: servicesInitiaux,
  payeParProprietaireNoms,
  villa,
}: {
  reservationId: string;
  checkIn: Date;
  checkOut: Date;
  assignes: PersonnelAssigne[];
  options: PersonnelOption[];
  services: ServiceLigne[];
  payeParProprietaireNoms: string[];
  villa: VillaTarifContext;
}) {
  const [services, appliquer] = useOptimistic(servicesInitiaux, reducer);
  const [enCours, startTransition] = useTransition();
  const [principale, setPrincipale] = useState<string>(assignes[0]?.personnelId ?? "");
  const [payes, setPayes] = useState<Record<string, boolean>>(Object.fromEntries(assignes.map((a) => [a.affectationId, Boolean(a.payeAt)])));
  const [faits, setFaits] = useState<Record<string, boolean>>(Object.fromEntries(assignes.map((a) => [a.affectationId, Boolean(a.faitAt)])));

  const jours = useMemo(() => joursDuSejour(new Date(checkIn), new Date(checkOut)), [checkIn, checkOut]);
  // Rafraîchissement 100 MAD partout ; ménage 200 MAD en villa, 100 ou 150 MAD en appartement cosy (1 ou 2 chambres).
  const tarifMenage = tarifMenageJournalier(villa);

  function signaler(r: { ok: boolean; erreur?: string; avertissement?: string }) {
    if (!r.ok) toast.error(r.erreur ?? "Erreur.");
    else if (r.avertissement) toast.warning(r.avertissement);
  }

  function choisirPrincipale(id: string) {
    setPrincipale(id);
    startTransition(async () => {
      try {
        signaler(await affecterFemmeDeMenage(reservationId, id));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  // Un clic sur le type déjà choisi le retire ; sur l'autre type, il le remplace.
  function basculer(jour: string, type: TypeService) {
    const existant = services.find((l) => l.jour === jour);
    const retirer = existant?.type === type;
    const qui = existant?.personnelId ?? principale;
    if (!retirer && !qui) {
      toast.error("Choisissez d'abord la femme de ménage du séjour.");
      return;
    }
    startTransition(async () => {
      appliquer({ type: "service", jour, service: retirer ? null : type, personnelId: retirer ? null : qui });
      try {
        signaler(await definirService(reservationId, jour, retirer ? null : type, retirer ? null : qui));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function changerDuJour(jour: string, personnelId: string) {
    const existant = services.find((l) => l.jour === jour);
    if (!existant) return;
    startTransition(async () => {
      appliquer({ type: "jour", jour, personnelId });
      try {
        signaler(await definirService(reservationId, jour, existant.type, personnelId));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function basculerFait(a: PersonnelAssigne) {
    const fait = faits[a.affectationId] ?? false;
    startTransition(async () => {
      setFaits((f) => ({ ...f, [a.affectationId]: !fait }));
      try {
        await toggleAffectationFait(a.affectationId, !fait);
      } catch (err) {
        setFaits((f) => ({ ...f, [a.affectationId]: fait }));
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
        signaler(await retirerFemmeDeMenage(reservationId, a.personnelId));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const personnes = assignes.map((a) => {
    const r = resumerServices(services, a.personnelId, tarifMenage);
    const proprietaire = estPayeParProprietaire(payeParProprietaireNoms, a.nom);
    return { a, r, montant: proprietaire ? 0 : r.montant, proprietaire };
  });
  const totalJours = personnes.reduce((t, p) => t + p.r.jours, 0);
  const totalMontant = personnes.reduce((t, p) => t + p.montant, 0);
  const idsAssignes = new Set(assignes.map((a) => a.personnelId));
  const choixPrincipale = [...options].sort((x, y) => Number(idsAssignes.has(y.id)) - Number(idsAssignes.has(x.id)));

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-background text-sm" aria-label="Planning ménage pendant le séjour">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 pt-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <BrushCleaning className="h-4 w-4 text-muted-foreground" aria-hidden />
          Ménage pendant le séjour
        </h3>
        <p className="text-xs text-muted-foreground">
          {totalJours > 0 ? (
            <>
              <span className="font-medium text-foreground">
                {totalJours} jour{totalJours > 1 ? "s" : ""}
              </span>{" "}
              · {mad(totalMontant)} pour la femme de ménage
            </>
          ) : (
            "Aucun jour noté"
          )}
        </p>
      </div>

      <div className="px-3 pb-2 pt-2">
        <p className="mb-1 text-[0.6875rem] font-medium uppercase tracking-wide text-muted-foreground">Femme de ménage du séjour</p>
        <Select value={principale} onValueChange={choisirPrincipale} disabled={enCours}>
          <SelectTrigger className="h-9 w-full rounded-lg text-sm sm:w-64 max-md:data-[size=default]:h-10">
            <SelectValue placeholder="Choisir la femme de ménage" />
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
          const ligne = services.find((l) => l.jour === jour);
          return (
            // Même gabarit que la cuisine (2026-12-20) : sur téléphone, le jour et la personne du
            // jour sur une ligne, puis les deux choix en deux boutons de même largeur.
            <li key={jour} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <div className="order-1 min-w-0 flex-1 md:w-24 md:flex-none md:shrink-0">
                <p className="flex items-baseline gap-1.5 md:block">
                  <span className="inline-block text-sm font-medium first-letter:uppercase">{libelleJour(jour)}</span>
                  {i === 0 ? <span className="text-[0.6875rem] text-muted-foreground md:block">Arrivée</span> : i === jours.length - 1 ? <span className="text-[0.6875rem] text-muted-foreground md:block">Départ</span> : null}
                </p>
              </div>
              <div className="order-3 grid basis-full grid-cols-2 gap-1.5 md:order-2 md:flex md:basis-auto md:flex-wrap" role="radiogroup" aria-label={`Service du ${libelleJour(jour)}`}>
                {TYPES_SERVICE.map((t) => {
                  const choisi = ligne?.type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={choisi}
                      disabled={enCours}
                      onClick={() => basculer(jour, t)}
                      title={choisi ? "Cliquer pour retirer" : `${LIBELLE_SERVICE[t]} : ${tarifService(t, tarifMenage)} MAD`}
                      className={cn(
                        "inline-flex h-8 min-w-0 items-center justify-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors active:scale-[0.97] max-md:h-10 max-md:px-1.5 max-md:text-[0.8125rem]",
                        choisi ? "border-foreground bg-foreground text-background" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {choisi ? <Check className="h-3 w-3 shrink-0" /> : null}
                      <span className="truncate">
                        {LIBELLE_SERVICE[t]} · {tarifService(t, tarifMenage)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {ligne ? (
                <div className="order-2 min-w-0 md:order-3 md:ml-auto">
                  <Select value={ligne.personnelId} onValueChange={(v) => changerDuJour(jour, v)} disabled={enCours}>
                    <SelectTrigger className="h-8 w-36 rounded-lg text-xs max-md:data-[size=default]:h-9" aria-label="Femme de ménage de ce jour">
                      <SelectValue placeholder="Femme de ménage" />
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

      {personnes.length > 0 ? (
        <div className="space-y-2 border-t border-border/60 p-3">
          {personnes.map(({ a, r, montant, proprietaire }) => {
            const paye = payes[a.affectationId] ?? false;
            const fait = faits[a.affectationId] ?? false;
            return (
              <div key={a.affectationId} className="rounded-lg bg-muted/40">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 py-2 pl-3 pr-1.5">
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block truncate text-sm font-medium">{a.nom}</span>
                    <span className="block text-xs text-muted-foreground">
                      {proprietaire ? "Payée par le propriétaire" : r.jours === 0 ? "Aucun jour noté" : `${libelleResume(r)} = ${mad(montant)}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => basculerFait(a)}
                    disabled={enCours}
                    aria-pressed={fait}
                    className={cn(ETAT, fait ? ETAT_FAIT : ETAT_A_FAIRE)}
                    title={fait ? "Ménage confirmé fait : cliquer pour annuler" : "Confirmer que le ménage a été fait (le paiement n'est dû qu'ensuite)"}
                  >
                    {fait ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                    {fait ? "Fait" : "Marquer fait"}
                  </button>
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
                    title="Retirer cette femme de ménage et ses jours"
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
                    title="Note qualité sur le ménage constaté (moyenne affichée sur la fiche de la personne)"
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
        Rafraîchissement = 100 MAD, ménage = {tarifMenage} MAD par jour pour la femme de ménage. Cliquer une seconde fois sur le choix d&apos;un jour le retire. Pour une autre personne un jour donné, changez-la sur la ligne du jour.
      </p>
    </section>
  );
}
