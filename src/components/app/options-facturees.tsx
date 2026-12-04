"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, Check, Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  type EtatOptions,
  ajouterOptionLibre,
  basculerOptionFacturee,
  changerDeviseReservation,
  definirSoldeReservation,
  changerQuantiteOption,
  modifierOptionFacturee,
  modifierOptionLibre,
  retirerOptionLibre,
} from "@/lib/actions/compta-reservation";
import { DEVISES_RESERVATION, codeDevise } from "@/lib/devises";
import { FORMULES_CUISINE, OPTIONS_RAPIDES, deviseDeLigne, formaterMontant, formaterTotaux, totauxParDevise, ventiler, formuleCuisine, prixFormuleCuisine, montantLigne, optionIncluse, prixOption, totalFacture, type LigneFacture, type TarifsOptions } from "@/lib/compta-reservation-format";

// Cases à cocher des options facturées, sur la carte du tableau de bord : un clic ajoute la ligne
// avec son prix et sa quantité par défaut (voir OPTIONS_RAPIDES), un second la retire. Le détail
// complet (prix libres, autres postes, règlement) reste sur la fiche de la réservation.
export function OptionsFacturees({
  reservationId,
  lignes: lignesInitiales,
  devise: deviseInitiale,
  montantPaye: payeInitial,
  loyerTotal: loyerInitial,
  fraisMenage: fraisInitial,
  tarifs: tarifsInitiaux,
  soldeManuel: soldeInitial = false,
  onChange,
  lienDetail = true,
}: {
  reservationId: string;
  lignes: LigneFacture[];
  devise: string;
  montantPaye: number | null;
  loyerTotal: number | null;
  fraisMenage: number | null;
  tarifs: TarifsOptions;
  soldeManuel?: boolean;
  // Appelé après chaque enregistrement réussi (la fenêtre de note s'en sert pour rafraîchir à la fermeture).
  onChange?: () => void;
  lienDetail?: boolean;
}) {
  // État local mis à jour avec la réponse de chaque action : la carte reste dépliée, rien ne recharge.
  const [etat, setEtat] = useState<EtatOptions>({ lignes: lignesInitiales, devise: deviseInitiale, tarifs: tarifsInitiaux, loyerTotal: loyerInitial, montantPaye: payeInitial, fraisMenage: fraisInitial, soldeManuel: soldeInitial });
  const { lignes, devise, tarifs, loyerTotal, montantPaye, fraisMenage, soldeManuel } = etat;
  const [enCours, startTransition] = useTransition();
  const [actif, setActif] = useState<string | null>(null);
  const [libelleLibre, setLibelleLibre] = useState("");
  const [prixLibre, setPrixLibre] = useState("");
  const [quantiteLibre, setQuantiteLibre] = useState("1");

  function agir(cle: string, action: () => Promise<EtatOptions>) {
    setActif(cle);
    startTransition(async () => {
      try {
        setEtat(await action());
        onChange?.();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      } finally {
        setActif(null);
      }
    });
  }

  // Totaux devise par devise : des euros et des dirhams ne s'additionnent jamais.
  const ventilation = ventiler({ devise, loyerTotal, montantPaye, lignes, couts: [], soldeManuel });
  const totalTexte = lignes.length > 0 ? formaterTotaux(totauxParDevise(lignes, devise), devise) : formaterMontant(loyerTotal ?? 0, devise);
  const resteParDevise = ventilation.parDevise.filter((p) => p.reste > 0);
  const reste = resteParDevise.length;
  const resteTexte = formaterTotaux(resteParDevise.map((p) => ({ devise: p.devise, montant: p.reste })), devise);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Options facturées</p>
        <select
          aria-label="Devise de la réservation"
          value={codeDevise(devise)}
          disabled={enCours}
          onChange={(e) => agir("devise", () => changerDeviseReservation(reservationId, e.target.value))}
          className="h-8 rounded-lg border border-border bg-background px-2 text-xs disabled:opacity-60"
        >
          {DEVISES_RESERVATION.map((d) => (
            <option key={d.code} value={d.code}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <ul className="space-y-1.5">
        {OPTIONS_RAPIDES.map((o) => {
          const ligne = lignes.find((l) => l.categorie === o.categorie);
          const prix = prixOption(o.categorie, tarifs, fraisMenage);
          // Option sans objet pour ce logement (cuisinière/piscine en appartement) : masquée, sauf si une
          // ligne existe déjà (on doit pouvoir la décocher).
          const incluse = optionIncluse(o.categorie, tarifs) && !ligne;
          if (prix === null && !ligne && !incluse) return null;
          const coche = Boolean(ligne);
          const occupe = enCours && actif === o.categorie;
          return (
            <li
              key={o.categorie}
              className={`flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-2 text-sm transition-colors ${coche ? "border-primary/40 bg-primary/5" : "border-border"}`}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={coche}
                aria-label={o.label}
                disabled={enCours || incluse}
                onClick={() => agir(o.categorie, () => basculerOptionFacturee(reservationId, o.categorie))}
                className="flex min-h-9 min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-60"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${coche ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}
                  aria-hidden
                >
                  {coche ? <Check className="h-3.5 w-3.5" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {coche && ligne
                      ? `${ligne.quantite} ${o.parJour ? "jour" + (ligne.quantite > 1 ? "s" : "") : "×"} × ${formaterMontant(ligne.prixUnitaire, deviseDeLigne(ligne, devise))}`
                      : incluse
                        ? "Incluse dans le loyer"
                        : `${formaterMontant(prix ?? 0, devise)}${o.parJour ? " / jour" : ""}`}
                    {occupe ? " …" : ""}
                  </span>
                </span>
              </button>

              {coche && ligne ? (
                <>
                  {o.parJour ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Un jour de moins : ${o.label}`}
                        disabled={enCours || ligne.quantite <= 1}
                        onClick={() => agir(o.categorie, () => changerQuantiteOption(reservationId, o.categorie, -1))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Un jour de plus : ${o.label}`}
                        disabled={enCours}
                        onClick={() => agir(o.categorie, () => changerQuantiteOption(reservationId, o.categorie, 1))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ) : null}
                  <span className="w-16 shrink-0 text-right font-medium tabular-nums">{formaterMontant(montantLigne(ligne), deviseDeLigne(ligne, devise))}</span>
                </>
              ) : null}
              {coche && ligne ? (
                <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 pb-0.5 pl-7">
                  {o.categorie === "cuisine" ? (
                    <span className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Formule de la cuisinière">
                      {FORMULES_CUISINE.map((f) => {
                        const choisie = formuleCuisine(ligne.libelle) === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            role="radio"
                            aria-checked={choisie}
                            disabled={enCours}
                            onClick={() => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { formule: f }))}
                            className={`min-h-8 rounded-lg border px-2.5 text-xs transition-colors disabled:opacity-60 ${choisie ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}
                          >
                            {f}
                            <span className="ml-1 opacity-80">{formaterMontant(prixFormuleCuisine(tarifs, f) ?? 0, devise)}/j</span>
                          </button>
                        );
                      })}
                    </span>
                  ) : null}
                  {o.parJour ? (
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {o.categorie === "cuisine" || o.categorie === "menage_journalier" ? "Jours de présence" : "Jours"}
                      <input
                        key={`${o.categorie}-q-${ligne.quantite}`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={90}
                        defaultValue={ligne.quantite}
                        disabled={enCours}
                        onBlur={(e) => {
                          const v = Math.round(Number(e.target.value));
                          if (Number.isFinite(v) && v >= 1 && v <= 90 && v !== ligne.quantite) agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { quantite: v }));
                        }}
                        className="h-8 w-16 rounded-lg border border-border bg-background px-2 text-sm tabular-nums text-foreground disabled:opacity-60"
                      />
                    </label>
                  ) : null}
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    Prix {o.parJour ? "par jour" : ""}
                    <input
                      key={`${o.categorie}-${ligne.prixUnitaire}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      defaultValue={ligne.prixUnitaire}
                      disabled={enCours}
                      onBlur={(e) => {
                        const v = Number(e.target.value.replace(",", "."));
                        if (Number.isFinite(v) && v >= 0 && v !== ligne.prixUnitaire) agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { prixUnitaire: v }));
                      }}
                      className="h-8 w-20 rounded-lg border border-border bg-background px-2 text-sm tabular-nums text-foreground disabled:opacity-60"
                    />
                  </label>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Autres options</p>
        {lignes.map((l, i) =>
          l.categorie !== "autre" ? null : (
            <div key={`${l.id ?? i}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 px-2.5 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{l.libelle}</span>
              <input
                key={`q-${i}-${l.quantite}`}
                aria-label={`Nombre : ${l.libelle}`}
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={l.quantite}
                disabled={enCours}
                onBlur={(e) => {
                  const v = Math.round(Number(e.target.value));
                  if (Number.isFinite(v) && v >= 1 && v !== l.quantite) agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { quantite: v }));
                }}
                className="h-8 w-14 rounded-lg border border-border bg-background px-2 text-sm tabular-nums disabled:opacity-60"
              />
              <span className="text-xs text-muted-foreground">×</span>
              <input
                key={`p-${i}-${l.prixUnitaire}`}
                aria-label={`Prix : ${l.libelle}`}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                defaultValue={l.prixUnitaire}
                disabled={enCours}
                onBlur={(e) => {
                  const v = Number(e.target.value.replace(",", "."));
                  if (Number.isFinite(v) && v >= 0 && v !== l.prixUnitaire) agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { prixUnitaire: v }));
                }}
                className="h-8 w-20 rounded-lg border border-border bg-background px-2 text-sm tabular-nums disabled:opacity-60"
              />
              <span className="w-16 shrink-0 text-right font-medium tabular-nums">{formaterMontant(montantLigne(l), deviseDeLigne(l, devise))}</span>
              <button
                type="button"
                aria-label={`Retirer : ${l.libelle}`}
                disabled={enCours}
                onClick={() => agir(`libre-${i}`, () => retirerOptionLibre(reservationId, i))}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        )}
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-border p-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            const prix = Number(prixLibre.replace(",", "."));
            const quantite = Math.round(Number(quantiteLibre));
            if (!libelleLibre.trim() || !Number.isFinite(prix) || prix < 0) {
              toast.error("Écrivez le nom de l'option et son prix.");
              return;
            }
            agir("libre-ajout", async () => {
              const apres = await ajouterOptionLibre(reservationId, { libelle: libelleLibre, quantite: Number.isFinite(quantite) && quantite >= 1 ? quantite : 1, prixUnitaire: prix });
              setLibelleLibre("");
              setPrixLibre("");
              setQuantiteLibre("1");
              return apres;
            });
          }}
        >
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs text-muted-foreground">
            Nouvelle option
            <input
              value={libelleLibre}
              onChange={(e) => setLibelleLibre(e.target.value)}
              placeholder="Ex. transfert aéroport, lit bébé"
              maxLength={140}
              className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Prix
            <input
              value={prixLibre}
              onChange={(e) => setPrixLibre(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="h-9 w-20 rounded-lg border border-border bg-background px-2 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Nombre
            <input
              value={quantiteLibre}
              onChange={(e) => setQuantiteLibre(e.target.value)}
              inputMode="numeric"
              className="h-9 w-16 rounded-lg border border-border bg-background px-2 text-sm tabular-nums text-foreground"
            />
          </label>
          <button
            type="submit"
            disabled={enCours}
            className="flex h-9 items-center gap-1 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-muted/60 px-3 py-2 text-sm">
        <span className="font-semibold">Total facturé {totalTexte}</span>
        <span className={reste > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}>
          {reste > 0 ? `Reste à encaisser ${resteTexte}` : "Soldé"}
        </span>
      </div>
      {/* Actions secondaires en petits boutons, pas en liens soulignés qui faisaient « page brute »
          au milieu de la carte (Kamel, 2026-12-04). */}
      {(lignes.length > 0 || (loyerTotal ?? 0) > 0) || lienDetail ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {(lignes.length > 0 || (loyerTotal ?? 0) > 0) ? (
            <button
              type="button"
              disabled={enCours}
              onClick={() => agir("solde", () => definirSoldeReservation(reservationId, !soldeManuel))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              {soldeManuel ? "Annuler « soldé »" : "Marquer comme soldé"}
            </button>
          ) : null}
          {lienDetail ? (
            <Link
              href={`/reservations/${reservationId}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Détail financier complet
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
