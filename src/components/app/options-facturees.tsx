"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, Check, Plus, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import {
  ajouterOptionLibre,
  basculerOptionFacturee,
  changerDeviseExtras,
  definirSoldeReservation,
  modifierOptionFacturee,
  modifierOptionLibre,
  retirerOptionLibre,
} from "@/lib/actions/compta-reservation";
import type { EtatOptions } from "@/lib/compta-reservation";
import { DEVISES_RESERVATION, codeDevise } from "@/lib/devises";
import { FORMULES_CUISINE, OPTIONS_RAPIDES, deviseDeLigne, formaterMontant, formaterTotaux, totauxParDevise, ventiler, formuleCuisine, prixFormuleCuisine, montantLigne, optionIncluse, prixOption, resteAEncaisserTexte } from "@/lib/compta-reservation-format";
import { annoncerAEncaisser } from "@/components/app/a-encaisser-chip";

// Cases à cocher des options facturées, sur la carte du tableau de bord : un clic ajoute la ligne
// avec son prix et sa quantité par défaut (voir OPTIONS_RAPIDES), un second la retire. Le détail
// complet (prix libres, autres postes, règlement) reste sur la fiche de la réservation.
//
// Kamel, 2026-12-04 : « ici c'est du Airbnb, donc au final on doit juste encaisser les extras ».
// Deux logiques selon le canal (EtatOptions.plateforme) :
// - Airbnb / Booking.com : le loyer est encaissé par la plateforme, on ne l'affiche plus dans un
//   « total facturé » ; le bloc s'appelle « Extras sur place », son total est ce que l'équipe doit
//   encaisser, et « Extras encaissés » (reservation_soldes) le solde ;
// - direct : total facturé = loyer + options, reste = total − encaissé, « Marquer comme soldé ».
// Le sélecteur de devise ne concerne que les extras (changerDeviseExtras) : le loyer garde sa devise.
export function OptionsFacturees({
  reservationId,
  etat: etatInitial,
  onChange,
  lienDetail = true,
}: {
  reservationId: string;
  etat: EtatOptions;
  // Appelé après chaque enregistrement réussi (la fenêtre de note s'en sert pour rafraîchir à la fermeture).
  onChange?: () => void;
  lienDetail?: boolean;
}) {
  // État local mis à jour avec la réponse de chaque action : la carte reste dépliée, rien ne recharge.
  const [etat, setEtat] = useState<EtatOptions>(etatInitial);
  const { lignes, devise, deviseExtras, plateforme, tarifs, loyerTotal, montantPaye, fraisMenage, soldeManuel } = etat;
  const [enCours, startTransition] = useTransition();
  const [actif, setActif] = useState<string | null>(null);
  const [libelleLibre, setLibelleLibre] = useState("");
  const [prixLibre, setPrixLibre] = useState("");
  const [quantiteLibre, setQuantiteLibre] = useState("1");

  function agir(cle: string, action: () => Promise<EtatOptions>) {
    setActif(cle);
    startTransition(async () => {
      try {
        const apres = await action();
        setEtat(apres);
        // La pastille « À encaisser » du résumé de la carte suit le nouveau total.
        annoncerAEncaisser({
          reservationId,
          texte: resteAEncaisserTexte(ventiler({ devise: apres.devise, loyerTotal: apres.loyerTotal, montantPaye: apres.montantPaye, lignes: apres.lignes, couts: [], soldeManuel: apres.soldeManuel, plateforme: apres.plateforme })),
        });
        onChange?.();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      } finally {
        setActif(null);
      }
    });
  }

  // Totaux devise par devise : des euros et des dirhams ne s'additionnent jamais.
  const ventilation = ventiler({ devise, loyerTotal, montantPaye, lignes, couts: [], soldeManuel, plateforme });
  const totalTexte = lignes.length > 0 ? formaterTotaux(totauxParDevise(lignes, devise), devise) : formaterMontant(loyerTotal ?? 0, devise);
  const resteParDevise = ventilation.parDevise.filter((p) => p.reste > 0);
  const reste = resteParDevise.length;
  const resteTexte = formaterTotaux(resteParDevise.map((p) => ({ devise: p.devise, montant: p.reste })), deviseExtras);
  const extrasTexte = ventilation.extras.length > 0 ? formaterTotaux(ventilation.extras, deviseExtras) : null;
  const aDesExtras = ventilation.extras.length > 0 || !plateforme;
  // Prix affichés des options : dans la devise des extras (les tarifs de l'état le sont déjà).
  const prixTexte = (montant: number) => formaterMontant(montant, deviseExtras);

  const symbole = (d: string) => formaterMontant(0, d).replace(/^0\s*/, "");
  const peutSolder = lignes.length > 0 || (loyerTotal ?? 0) > 0;
  const incluses = OPTIONS_RAPIDES.filter((o) => optionIncluse(o.categorie, tarifs) && !lignes.some((l) => l.categorie === o.categorie));

  // 2026-12-04 (Kamel : « trop grossier, il faut être minimaliste et économiser le plus d'espace
  // possible tout en restant aéré ») : une seule liste à filets au lieu d'une pile de cartes.
  // - une option non cochée = une ligne de 40 px (case, nom, prix à droite) ;
  // - cochée = deux lignes : nom + total, puis « 4 j × 300 MAD » modifiable sur place (et la
  //   formule de la cuisinière en trois petits boutons) ; les options libres ont la même forme ;
  // - les options comprises dans le loyer ne prennent plus une carte chacune : une phrase grise ;
  // - l'ajout d'une option libre tient sur une ligne, en bas de la liste ;
  // - le total et son bouton (« Encaissé » / « Soldé ») sur une seule barre.
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{plateforme ? "Extras sur place" : "Options facturées"}</p>
        <select
          aria-label="Devise des extras"
          title="Devise des extras"
          value={codeDevise(deviseExtras)}
          disabled={enCours}
          onChange={(e) => agir("devise", () => changerDeviseExtras(reservationId, e.target.value))}
          className="h-7 rounded-md border border-border bg-background px-1.5 text-xs text-foreground disabled:opacity-60"
        >
          {DEVISES_RESERVATION.map((d) => (
            <option key={d.code} value={d.code}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border text-sm">
        {OPTIONS_RAPIDES.map((o) => {
          const ligne = lignes.find((l) => l.categorie === o.categorie);
          const prix = prixOption(o.categorie, tarifs, fraisMenage);
          // Sans objet pour ce logement, ou comprise dans le loyer (dite en une phrase sous la liste).
          if (!ligne && (prix === null || optionIncluse(o.categorie, tarifs))) return null;
          const occupe = enCours && actif === o.categorie;
          const d = ligne ? deviseDeLigne(ligne, devise) : deviseExtras;
          return (
            <li key={o.categorie} className={ligne ? "bg-primary/[0.04]" : undefined}>
              <button
                type="button"
                role="checkbox"
                aria-checked={Boolean(ligne)}
                aria-label={o.label}
                disabled={enCours}
                onClick={() => agir(o.categorie, () => basculerOptionFacturee(reservationId, o.categorie, deviseExtras))}
                className="flex min-h-10 w-full items-center gap-2.5 px-3 py-2 text-left disabled:opacity-60"
              >
                <Coche active={Boolean(ligne)} />
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                <span className={ligne ? "shrink-0 font-medium tabular-nums" : "shrink-0 text-xs tabular-nums text-muted-foreground"}>
                  {occupe ? "…" : ligne ? formaterMontant(montantLigne(ligne), d) : `${prixTexte(prix ?? 0)}${o.parJour ? " / j" : ""}`}
                </span>
              </button>
              {ligne ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-2.5 pl-[2.375rem] pr-3">
                  <Calcul
                    cle={o.categorie}
                    quantite={ligne.quantite}
                    prix={ligne.prixUnitaire}
                    unite={o.parJour ? "j" : null}
                    symbole={symbole(d)}
                    libelle={o.label}
                    desactive={enCours}
                    maxQuantite={90}
                    onQuantite={(v) => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { quantite: v }))}
                    onPrix={(v) => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { prixUnitaire: v }))}
                  />
                  {o.categorie === "cuisine" ? (
                    <span className="inline-flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Formule de la cuisinière">
                      {FORMULES_CUISINE.map((f) => {
                        const choisie = formuleCuisine(ligne.libelle) === f;
                        const tarif = prixFormuleCuisine(tarifs, f);
                        return (
                          <button
                            key={f}
                            type="button"
                            role="radio"
                            aria-checked={choisie}
                            disabled={enCours}
                            title={`${f}${tarif !== null ? ` : ${formaterMontant(tarif, d)} par jour` : ""}`}
                            onClick={() => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { formule: f }))}
                            className={`h-6 rounded-md px-2 text-[11px] font-medium transition-colors disabled:opacity-60 ${choisie ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            {FORMULE_COURTE[f]}
                          </button>
                        );
                      })}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}

        {lignes.map((l, i) => {
          if (l.categorie !== "autre") return null;
          const d = deviseDeLigne(l, devise);
          return (
            <li key={`${l.id ?? i}`} className="bg-primary/[0.04]">
              <div className="flex min-h-10 items-center gap-2.5 py-1 pl-3 pr-1.5">
                <Coche active />
                <span className="min-w-0 flex-1 truncate">{l.libelle}</span>
                <span className="shrink-0 font-medium tabular-nums">{enCours && actif === `libre-${i}` ? "…" : formaterMontant(montantLigne(l), d)}</span>
                <button
                  type="button"
                  aria-label={`Retirer : ${l.libelle}`}
                  title="Retirer"
                  disabled={enCours}
                  onClick={() => agir(`libre-${i}`, () => retirerOptionLibre(reservationId, i))}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="pb-2.5 pl-[2.375rem] pr-3">
                <Calcul
                  cle={`libre-${i}`}
                  quantite={l.quantite}
                  prix={l.prixUnitaire}
                  unite={null}
                  symbole={symbole(d)}
                  libelle={l.libelle}
                  desactive={enCours}
                  maxQuantite={365}
                  onQuantite={(v) => agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { quantite: v }))}
                  onPrix={(v) => agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { prixUnitaire: v }))}
                />
              </div>
            </li>
          );
        })}

        <li>
          <form
            className="flex items-center gap-1.5 py-1.5 pl-3 pr-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const prix = Number(prixLibre.replace(",", "."));
              const quantite = Math.round(Number(quantiteLibre));
              if (!libelleLibre.trim() || prixLibre.trim() === "" || !Number.isFinite(prix) || prix < 0) {
                toast.error("Écrivez le nom de l'option et son prix.");
                return;
              }
              agir("libre-ajout", async () => {
                const apres = await ajouterOptionLibre(reservationId, { libelle: libelleLibre, quantite: Number.isFinite(quantite) && quantite >= 1 ? quantite : 1, prixUnitaire: prix }, deviseExtras);
                setLibelleLibre("");
                setPrixLibre("");
                setQuantiteLibre("1");
                return apres;
              });
            }}
          >
            <input
              value={libelleLibre}
              onChange={(e) => setLibelleLibre(e.target.value)}
              aria-label="Nouvelle option"
              placeholder="Autre option…"
              maxLength={140}
              className="h-8 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <input
              value={quantiteLibre}
              onChange={(e) => setQuantiteLibre(e.target.value)}
              aria-label="Nombre"
              title="Nombre"
              inputMode="numeric"
              className={`${CHAMP} w-10`}
            />
            <span className="text-xs text-muted-foreground">×</span>
            <input
              value={prixLibre}
              onChange={(e) => setPrixLibre(e.target.value)}
              aria-label={`Prix en ${symbole(deviseExtras)}`}
              inputMode="decimal"
              placeholder={`Prix ${symbole(deviseExtras)}`}
              className={`${CHAMP} w-[4.5rem]`}
            />
            <button
              type="submit"
              disabled={enCours}
              aria-label="Ajouter l'option"
              title="Ajouter l'option"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </li>
      </ul>

      {incluses.length > 0 ? (
        <p className="px-1 text-xs text-muted-foreground">Compris dans le loyer : {incluses.map((o) => o.label.charAt(0).toLowerCase() + o.label.slice(1)).join(", ")}.</p>
      ) : null}

      {/* Total + son bouton, sur une barre. Airbnb / Booking : seuls les extras restent à encaisser. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-muted/60 py-1.5 pl-3 pr-1.5 text-sm">
        {plateforme ? (
          <>
            <span className="min-w-0 flex-1 font-medium">{soldeManuel ? "Extras encaissés" : "À encaisser sur place"}</span>
            <span className={`font-semibold tabular-nums ${!extrasTexte || soldeManuel ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
              {aDesExtras && extrasTexte ? extrasTexte : "Aucun extra"}
            </span>
          </>
        ) : (
          <>
            <span className="min-w-0 flex-1 font-medium">Total {totalTexte}</span>
            <span className={`tabular-nums ${reste > 0 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>{reste > 0 ? `Reste ${resteTexte}` : "Soldé"}</span>
          </>
        )}
        {(plateforme ? Boolean(extrasTexte) : peutSolder) ? (
          <button
            type="button"
            disabled={enCours}
            onClick={() => agir("solde", () => definirSoldeReservation(reservationId, !soldeManuel))}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
          >
            {soldeManuel ? <Undo2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
            {soldeManuel ? "Annuler" : plateforme ? "Encaissé" : "Soldé"}
          </button>
        ) : (
          <span className="w-1.5" aria-hidden />
        )}
      </div>

      {lienDetail ? (
        <Link href={`/reservations/${reservationId}`} className="inline-flex items-center gap-1 px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
          Détail financier complet
          <ArrowRight className="h-3 w-3" />
        </Link>
      ) : null}
    </div>
  );
}

const CHAMP = "h-7 rounded-md border border-border bg-background px-1.5 text-center text-[13px] tabular-nums text-foreground disabled:opacity-60";

const FORMULE_COURTE: Record<(typeof FORMULES_CUISINE)[number], string> = {
  "Petit-déjeuner": "Petit-déj",
  "Déjeuner": "Déjeuner",
  "Petit-déjeuner et déjeuner": "Les deux",
};

function Coche({ active }: { active: boolean }) {
  return (
    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${active ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40 bg-background"}`} aria-hidden>
      {active ? <Check className="h-3 w-3" /> : null}
    </span>
  );
}

// « 4 j × 300 MAD » modifiable sur place : enregistre quand on quitte le champ (ou Entrée).
function Calcul({
  cle,
  quantite,
  prix,
  unite,
  symbole,
  libelle,
  desactive,
  maxQuantite,
  onQuantite,
  onPrix,
}: {
  cle: string;
  quantite: number;
  prix: number;
  unite: string | null;
  symbole: string;
  libelle: string;
  desactive: boolean;
  maxQuantite: number;
  onQuantite: (v: number) => void;
  onPrix: (v: number) => void;
}) {
  const valider = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <input
        key={`${cle}-q-${quantite}`}
        aria-label={`${unite ? "Jours" : "Nombre"} : ${libelle}`}
        inputMode="numeric"
        defaultValue={quantite}
        disabled={desactive}
        onKeyDown={valider}
        onBlur={(e) => {
          const v = Math.round(Number(e.target.value));
          if (Number.isFinite(v) && v >= 1 && v <= maxQuantite && v !== quantite) onQuantite(v);
          else e.target.value = String(quantite);
        }}
        className={`${CHAMP} w-10`}
      />
      <span>{unite ? `${unite} ×` : "×"}</span>
      <input
        key={`${cle}-p-${prix}`}
        aria-label={`Prix${unite ? " par jour" : ""} : ${libelle}`}
        inputMode="decimal"
        defaultValue={prix}
        disabled={desactive}
        onKeyDown={valider}
        onBlur={(e) => {
          const v = Number(e.target.value.replace(",", "."));
          if (e.target.value.trim() !== "" && Number.isFinite(v) && v >= 0 && v !== prix) onPrix(v);
          else e.target.value = String(prix);
        }}
        className={`${CHAMP} w-[4.5rem]`}
      />
      <span>{symbole}</span>
    </span>
  );
}
