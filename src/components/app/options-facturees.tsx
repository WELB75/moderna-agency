"use client";

import { cleLigneExtra, extrasRecusParDevise, paiementsDeLaLigne, recuSurLigne, type PaiementExtra } from "@/lib/compta-reservation-format";
import Link from "@/components/app/link";
import { useEffect, useState, useTransition } from "react";
import { ArrowRight, Check, Loader2, Paperclip, Pencil, Plus, Undo2, X } from "lucide-react";
import { upload } from "@/lib/storage/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  ajouterOptionLibre,
  basculerOptionFacturee,
  changerDeviseExtras,
  definirSoldeReservation,
  modifierOptionFacturee,
  modifierOptionLibre,
  noterLigneExtra,
  choisirModePrevu,
  ajouterPiecesLigneExtra,
  retirerPieceLigneExtra,
  retirerOptionLibre,
} from "@/lib/actions/compta-reservation";
import type { EtatOptions } from "@/lib/compta-reservation";
import { codeDevise } from "@/lib/devises";

// Les extras se facturent en euros ou en dirhams, sans conversion (Kamel, 2026-12-15).
const DEVISES_EXTRAS = [
  { code: "EUR", label: "Euros (€)" },
  { code: "MAD", label: "Dirhams (MAD)" },
] as const;
import { FORMULES_CUISINE, OPTIONS_RAPIDES, deviseDeLigne, paiementsHorsDevise, formaterMontant, formaterTotaux, totauxParDevise, ventiler, formuleCuisine, prixFormuleCuisine, montantLigne, optionIncluse, prixOption, resteAEncaisserTexte } from "@/lib/compta-reservation-format";
import { annoncerAEncaisser } from "@/components/app/a-encaisser-chip";
import { ajouterPiecesPaiement, encaisserExtra, marquerReverseProprietaire, retirerPaiementExtra, retirerPiecePaiement } from "@/lib/actions/encaissements";
import { libelleMoyen, MOYENS_ENCAISSEMENT } from "@/lib/encaissements";
import type { LigneFacture } from "@/lib/compta-reservation-format";
import { lireMargesExtras, definirCoutExtra } from "@/lib/actions/compta-reservation";
import { margeMad, tauxMarge } from "@/lib/extras-ventes";
import type { MargeLigne } from "@/lib/extras-ventes-db";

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
  const { lignes, devise, deviseExtras, deviseTarifs, plateforme, tarifs, loyerTotal, montantPaye, fraisMenage, soldeManuel, paiementsExtras } = etat;
  const [enCours, startTransition] = useTransition();
  const [actif, setActif] = useState<string | null>(null);
  const [libelleLibre, setLibelleLibre] = useState("");
  const [prixLibre, setPrixLibre] = useState("");
  const [quantiteLibre, setQuantiteLibre] = useState("1");
  // Marge réelle de chaque prestation : renvoyée seulement aux administrateurs (vide pour les autres).
  const [marges, setMarges] = useState<Record<string, MargeLigne>>({});
  const signatureLignes = JSON.stringify(lignes.map((l) => [l.categorie, l.libelle, l.quantite, l.prixUnitaire, l.devise ?? null]));
  useEffect(() => {
    let annule = false;
    lireMargesExtras(reservationId)
      .then((m) => {
        if (!annule) setMarges(m);
      })
      .catch(() => undefined);
    return () => {
      annule = true;
    };
  }, [reservationId, signatureLignes]);

  function agir(cle: string, action: () => Promise<EtatOptions>) {
    setActif(cle);
    startTransition(async () => {
      try {
        const apres = await action();
        setEtat(apres);
        // La pastille « À encaisser » du résumé de la carte suit le nouveau total.
        annoncerAEncaisser({
          reservationId,
          texte: resteAEncaisserTexte(ventiler({ devise: apres.devise, loyerTotal: apres.loyerTotal, montantPaye: apres.montantPaye, lignes: apres.lignes, couts: [], soldeManuel: apres.soldeManuel, plateforme: apres.plateforme, extrasRecus: extrasRecusParDevise(apres.lignes, apres.paiementsExtras, apres.devise, apres.plateforme) })),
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
  const ventilation = ventiler({ devise, loyerTotal, montantPaye, lignes, couts: [], soldeManuel, plateforme, extrasRecus: extrasRecusParDevise(lignes, paiementsExtras, devise, plateforme) });
  const totalTexte = lignes.length > 0 ? formaterTotaux(totauxParDevise(lignes, devise), devise) : formaterMontant(loyerTotal ?? 0, devise);
  const resteParDevise = ventilation.parDevise.filter((p) => p.reste > 0);
  const reste = resteParDevise.length;
  const resteTexte = formaterTotaux(resteParDevise.map((p) => ({ devise: p.devise, montant: p.reste })), deviseExtras);
  const extrasTexte = ventilation.extras.length > 0 ? formaterTotaux(ventilation.extras, deviseExtras) : null;
  const aDesExtras = ventilation.extras.length > 0 || !plateforme;
  // Tout encaissé : marqué à la main, ou chaque extra réglé un par un.
  const extrasSoldes = soldeManuel || (ventilation.extras.length > 0 && reste === 0);
  // Prix affichés des options : dans la devise des extras (les tarifs de l'état le sont déjà).
  const prixTexte = (montant: number) => formaterMontant(montant, deviseTarifs);

  const symbole = (d: string) => formaterMontant(0, d).replace(/^0\s*/, "");
  // Règlement d'un extra (voir <Reglement>) : mêmes props pour les options à cocher et les libres.
  const reglement = (l: LigneFacture) => ({
    ligne: l,
    deviseLigne: deviseDeLigne(l, devise),
    paiements: paiementsDeLaLigne(l, paiementsExtras),
    horsDevise: paiementsHorsDevise(l, paiementsExtras, devise),
    recu: recuSurLigne(l, paiementsExtras, devise),
    toutSolde: soldeManuel,
    desactive: enCours,
    onModePrevu: (mode: "especes" | "virement" | null) => agir(`reglement-${cleLigneExtra(l)}`, () => choisirModePrevu(reservationId, cleLigneExtra(l), mode, deviseExtras)),
    onEncaisser: (saisie: { montant: number; devise: string; moyen: string; par?: string }) => agir(`reglement-${cleLigneExtra(l)}`, () => encaisserExtra(reservationId, cleLigneExtra(l), saisie, deviseExtras)),
    onReverser: (id: string, mode: "virement" | "especes" | null) => agir(`reglement-${cleLigneExtra(l)}`, () => marquerReverseProprietaire(reservationId, id, mode, deviseExtras)),
    onRetirer: (id: string) => agir(`reglement-${cleLigneExtra(l)}`, () => retirerPaiementExtra(reservationId, id, deviseExtras)),
    onAjouterPieces: (id: string, urls: string[]) => agir(`reglement-${cleLigneExtra(l)}`, () => ajouterPiecesPaiement(reservationId, id, urls, deviseExtras)),
    onRetirerPiece: (id: string, url: string) => agir(`reglement-${cleLigneExtra(l)}`, () => retirerPiecePaiement(reservationId, id, url, deviseExtras)),
  });
  // Note de la prestation (voir <NoteLigne>) : le crayon se place sur la ligne du calcul.
  const noteDe = (l: LigneFacture) => ({
    note: l.note ?? "",
    desactive: enCours,
    libelle: l.libelle,
    onNoter: (note: string) => agir(`reglement-${cleLigneExtra(l)}`, () => noterLigneExtra(reservationId, cleLigneExtra(l), note, deviseExtras)),
  });
  // Coût et marge de la prestation (administrateurs seulement).
  const margeDe = (l: LigneFacture) => ({
    marge: marges[cleLigneExtra(l)],
    desactive: enCours,
    onCout: (cout: number | null) =>
      startTransition(async () => {
        try {
          setMarges(await definirCoutExtra(reservationId, cleLigneExtra(l), cout));
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Erreur.");
        }
      }),
  });
  // Pièces jointes de la prestation : le trombone est toujours là, avant comme après l'encaissement.
  const piecesDe = (l: LigneFacture) => ({
    pieces: l.piecesJointes ?? [],
    desactive: enCours,
    onAjouter: (urls: string[]) => agir(`reglement-${cleLigneExtra(l)}`, () => ajouterPiecesLigneExtra(reservationId, cleLigneExtra(l), urls, deviseExtras)),
    onRetirer: (url: string) => agir(`reglement-${cleLigneExtra(l)}`, () => retirerPieceLigneExtra(reservationId, cleLigneExtra(l), url, deviseExtras)),
  });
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
        <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{plateforme ? "Extras sur place" : "Options facturées"}</p>
        <select
          aria-label="Devise des extras"
          title="Devise des nouveaux extras (les lignes déjà saisies gardent leur devise)"
          value={codeDevise(deviseExtras)}
          disabled={enCours}
          onChange={(e) => agir("devise", () => changerDeviseExtras(reservationId, e.target.value))}
          className="h-7 rounded-md border border-border bg-background px-1.5 text-xs text-foreground disabled:opacity-60"
        >
          {DEVISES_EXTRAS.map((d) => (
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
            <li key={o.categorie} className={`@container ${ligne ? "bg-primary/[0.04]" : ""}`}>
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
                <DetailLigne
                  calcul={{
                    cle: o.categorie,
                    quantite: ligne.quantite,
                    prix: ligne.prixUnitaire,
                    unite: o.parJour ? "j" : null,
                    symbole: symbole(d),
                    devise: codeDevise(d),
                    onDevise: (v) => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { devise: v })),
                    libelle: o.label,
                    desactive: enCours,
                    maxQuantite: 90,
                    onQuantite: (v) => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { quantite: v })),
                    onPrix: (v) => agir(o.categorie, () => modifierOptionFacturee(reservationId, o.categorie, { prixUnitaire: v })),
                  }}
                  formule={
                    o.categorie === "cuisine" ? (
                      // Téléphone : les trois formules sur toute la largeur, sous le calcul (boutons
                      // faciles à toucher). Bloc large : à la suite du calcul, sur la même ligne.
                      <span className="order-last mr-1.5 flex w-[calc(100%-0.375rem)] rounded-lg bg-muted p-0.5 @xl:order-none @xl:mr-0 @xl:inline-flex @xl:w-auto" role="radiogroup" aria-label="Formule de la cuisinière">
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
                              className={`h-7 flex-1 rounded-md px-2 text-[0.6875rem] font-medium transition-colors disabled:opacity-60 @xl:h-6 @xl:flex-none ${choisie ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                            >
                              {FORMULE_COURTE[f]}
                            </button>
                          );
                        })}
                      </span>
                    ) : null
                  }
                  note={noteDe(ligne)}
                  marge={margeDe(ligne)}
                  pieces={piecesDe(ligne)}
                  reglement={reglement(ligne)}
                />
              ) : null}
            </li>
          );
        })}

        {lignes.map((l, i) => {
          if (l.categorie !== "autre") return null;
          const d = deviseDeLigne(l, devise);
          return (
            <li key={`${l.id ?? i}`} className="@container bg-primary/[0.04]">
              <div className="flex min-h-10 items-center gap-2.5 py-1.5 pl-3 pr-1.5">
                <Coche active />
                {/* Un nom long passe sur deux lignes au lieu d'être coupé (« Transfert aéroport aller-re… »). */}
                <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">{l.libelle}</span>
                <span className="shrink-0 font-medium tabular-nums">{enCours && actif === `libre-${i}` ? "…" : formaterMontant(montantLigne(l), d)}</span>
                <button
                  type="button"
                  aria-label={`Retirer : ${l.libelle}`}
                  title="Retirer"
                  disabled={enCours}
                  onClick={() => agir(`libre-${i}`, () => retirerOptionLibre(reservationId, i))}
                  className={BOUTON_ICONE}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <DetailLigne
                calcul={{
                  cle: `libre-${i}`,
                  quantite: l.quantite,
                  prix: l.prixUnitaire,
                  unite: null,
                  symbole: symbole(d),
                  devise: codeDevise(d),
                  onDevise: (v) => agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { devise: v })),
                  libelle: l.libelle,
                  desactive: enCours,
                  maxQuantite: 365,
                  onQuantite: (v) => agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { quantite: v })),
                  onPrix: (v) => agir(`libre-${i}`, () => modifierOptionLibre(reservationId, i, { prixUnitaire: v })),
                }}
                note={noteDe(l)}
                marge={margeDe(l)}
                pieces={piecesDe(l)}
                reglement={reglement(l)}
              />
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
      {tarifs.menageFinDejaPaye && !lignes.some((l) => l.categorie === "menage") ? (
        <p className="px-1 text-xs text-muted-foreground">Prolongation : ménage de fin de séjour déjà payé au premier séjour, rien à refacturer.</p>
      ) : null}

      {/* Total + son bouton, sur une barre. Airbnb / Booking : seuls les extras restent à encaisser. */}
      {/* 2026-12-21 (Kamel : « rien ne se chevauche ») : sur téléphone le total se repliait sur
          quatre lignes, coincé par le reste. Le total d'un côté, « reste + bouton » de l'autre :
          s'ils ne tiennent pas ensemble, le second groupe passe dessous, d'un bloc, aligné à droite. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-muted/60 py-1.5 pl-3 pr-1.5 text-sm">
        <span className="min-w-0 font-medium">{plateforme ? (extrasSoldes ? "Encaissé" : "À encaisser") : `Total ${totalTexte}`}</span>
        <span className="ml-auto flex min-h-7 min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1">
          {plateforme ? (
            <>
              <span className={`font-semibold tabular-nums ${!extrasTexte || extrasSoldes ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                {aDesExtras && extrasTexte ? (extrasSoldes || reste === 0 ? extrasTexte : resteTexte) : "Aucun extra"}
              </span>
              {aDesExtras && extrasTexte && !extrasSoldes && resteTexte !== extrasTexte ? <span className="text-xs text-muted-foreground">sur {extrasTexte}</span> : null}
            </>
          ) : (
            <span className={`tabular-nums ${reste > 0 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>{reste > 0 ? `Reste ${resteTexte}` : "Soldé"}</span>
          )}
          {(plateforme ? Boolean(extrasTexte) && (soldeManuel || reste > 0) : peutSolder) ? (
            <button
              type="button"
              disabled={enCours}
              onClick={() => agir("solde", () => definirSoldeReservation(reservationId, !soldeManuel))}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
            >
              {soldeManuel ? <Undo2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
              {soldeManuel ? "Annuler" : plateforme ? "Tout encaissé" : "Soldé"}
            </button>
          ) : (
            <span className="w-1.5" aria-hidden />
          )}
        </span>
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

const CHAMP = "h-7 rounded-md border border-border bg-background px-1.5 text-center text-[0.8125rem] tabular-nums text-foreground disabled:opacity-60";
// Toutes les petites icônes du bloc (crayon, trombone, croix) : même carré de 28 px, même survol.
const BOUTON_ICONE = "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40";

// Sous le nom d'une option cochée (à cocher ou libre : même forme).
// 2026-12-21 (Kamel, capture de la Villa Sofya : « y a un souci », noms des options disparus, montants
// et règlements les uns sur les autres) : la mise « tout sur une ligne » se déclenchait d'après la
// largeur de l'ÉCRAN (md:), alors que la fiche s'ouvre dans un panneau étroit même sur ordinateur.
// Le calcul écrasait le nom et le règlement sortait de la carte. Désormais une seule forme, partout,
// en lignes droites qui ne peuvent pas se chevaucher :
//   1. nom ......................... total
//   2. 4 j × 300 MAD ............... crayon, trombone (toujours au même endroit, à droite)
//   3. note, pièces jointes, coût et marge, règlement : chacun sur sa ligne.
// La seule chose qui s'adapte (à la largeur du BLOC, pas de l'écran : @container) est la formule
// de la cuisinière.
function DetailLigne({
  calcul,
  formule,
  note,
  marge,
  pieces,
  reglement,
}: {
  calcul: React.ComponentProps<typeof Calcul>;
  formule?: React.ReactNode;
  note: { note: string; desactive: boolean; libelle: string; onNoter: (note: string) => void };
  marge: React.ComponentProps<typeof MargeExtra>;
  pieces: React.ComponentProps<typeof BoutonPieces> & { onRetirer: (url: string) => void };
  reglement: React.ComponentProps<typeof Reglement>;
}) {
  const [noteOuverte, setNoteOuverte] = useState(false);
  return (
    <div className="flex flex-col gap-1.5 pb-2.5 pl-[2.375rem] pr-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <Calcul {...calcul} />
        {formule}
        <span className="ml-auto flex shrink-0 items-center">
          <button
            type="button"
            disabled={note.desactive}
            onClick={() => setNoteOuverte(true)}
            aria-label={note.note ? `Modifier la note : ${note.libelle}` : `Ajouter une note : ${note.libelle}`}
            title={note.note ? "Modifier la note" : "Ajouter une note"}
            className={BOUTON_ICONE}
          >
            <Pencil className={`h-3.5 w-3.5 ${note.note ? "text-amber-600 dark:text-amber-400" : ""}`} />
          </button>
          <BoutonPieces pieces={pieces.pieces} desactive={pieces.desactive} onAjouter={pieces.onAjouter} />
        </span>
      </div>
      <div className="space-y-1.5 pr-1.5 empty:hidden">
        <NoteLigne {...note} edition={noteOuverte} onFermer={() => setNoteOuverte(false)} />
        <ListePieces pieces={pieces.pieces} desactive={pieces.desactive} onRetirer={pieces.onRetirer} />
        {marge.marge ? (
          <div>
            <MargeExtra {...marge} />
          </div>
        ) : null}
        <Reglement {...reglement} />
      </div>
    </div>
  );
}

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

// Règlement d'UN extra (Kamel, 2026-12-05 : « l'un reçu en dirhams, l'autre en euros, par virement…
// en solder un et l'autre plus tard »). Sous la ligne de calcul :
// - rien de reçu : un lien « Encaisser », qui déplie montant (pré-rempli avec le reste) + devise + moyen ;
// - en partie : « Reçu 500 MAD · reste 700 MAD » et le même lien pour le complément ;
// - soldé : « Encaissé par Mohamed le 9 déc. » en vert, sous le détail des paiements (Kamel, 2026-12-09).
// Avant : « Encaissé · Espèces 1 200 MAD » en vert. Chaque paiement se retire d'une croix.
// « Mohamed » pour « Mohamed Coach » : le prénom suffit pour dire qui a encaissé.
const prenomDe = (nom: string | null) => nom?.trim().split(/\s+/)[0] || null;
// Maroc à l'heure GMT depuis le 20/09/2026 (voir lib/now.ts).
const jourEtHeure = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const jourCourt = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Africa/Casablanca" });
// « par Mohamed le 9 déc. » (plusieurs encaisseurs : « par Mohamed et Kamel », date du dernier paiement).
function parEtQuand(paiements: PaiementExtra[]): string {
  const noms = [...new Set(paiements.map((p) => prenomDe(p.par)).filter((n): n is string => Boolean(n)))];
  const dernier = paiements.length > 0 ? paiements[paiements.length - 1].le : null;
  return [noms.length > 0 ? `par ${noms.join(" et ")}` : "", dernier ? `le ${jourCourt(dernier)}` : ""].filter(Boolean).join(" ");
}

// Statut de reversement d'un extra, repris tel quel par la compta (lib/extras-compta).
const libelleEnAttenteProprio = (p: PaiementExtra) => `Encaissé par ${prenomDe(p.par) ?? "?"} · pas encore reçu par le proprio`;
const libelleReception = (p: PaiementExtra) =>
  `Reçu par le proprio : ${p.reverseMode === "virement" ? "virement" : "espèces"}${p.reverseLe ? ` le ${jourCourt(p.reverseLe)}` : ""}${p.reversePar ? ` (saisi par ${prenomDe(p.reversePar)})` : ""}`;

// Équipe qui peut avoir l'argent en main (Kamel, 2026-12-10) ; « autre » pour le reste.
const ENCAISSEURS = ["Kamel", "Mohamed", "Imane"];

// Pastille d'état d'un paiement (chez qui est l'argent) : passe à la ligne plutôt que de déborder.
const PASTILLE = "min-w-0 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium";

const CHAMP_REGLEMENT = "h-8 rounded-md border border-border bg-background px-1.5 text-[0.8125rem] text-foreground disabled:opacity-60";

// Petit crayon : une note libre par prestation (Kamel, 2026-12-10 : « piscine chauffée à encaisser,
// mais pas encore fait parce que la piscine n'est pas chaude »). La note s'affiche en permanence
// sous la ligne ; le crayon l'ouvre en édition, Entrée enregistre, Échap annule.
function NoteLigne({ note, desactive, libelle, onNoter, edition, onFermer }: { note: string; desactive: boolean; libelle: string; onNoter: (note: string) => void; edition: boolean; onFermer: () => void }) {
  if (edition) return <NoteEdition note={note} desactive={desactive} libelle={libelle} onNoter={onNoter} onFermer={onFermer} />;
  return note ? <p className="whitespace-pre-wrap text-xs italic text-muted-foreground [overflow-wrap:anywhere]">{note}</p> : null;
}

function NoteEdition({ note, desactive, libelle, onNoter, onFermer }: { note: string; desactive: boolean; libelle: string; onNoter: (note: string) => void; onFermer: () => void }) {
  const [texte, setTexte] = useState(note);
  return (
    <form
      className="flex items-center gap-1.5 text-xs"
      onSubmit={(e) => {
        e.preventDefault();
        onFermer();
        if (texte.trim() !== note.trim()) onNoter(texte);
      }}
    >
      <input
        autoFocus
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onFermer();
        }}
        maxLength={300}
        placeholder="Note sur cette prestation…"
        aria-label={`Note : ${libelle}`}
        disabled={desactive}
        className={`${CHAMP_REGLEMENT} min-w-0 flex-1`}
      />
      <button type="submit" disabled={desactive} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 font-medium text-foreground hover:bg-muted disabled:opacity-50">
        <Check className="h-3.5 w-3.5" />
        OK
      </button>
    </form>
  );
}

function Reglement({
  ligne,
  deviseLigne,
  paiements,
  horsDevise,
  recu,
  toutSolde,
  desactive,
  onEncaisser,
  onRetirer,
  onReverser,
  onAjouterPieces,
  onRetirerPiece,
  onModePrevu,
}: {
  ligne: LigneFacture;
  deviseLigne: string;
  paiements: PaiementExtra[];
  horsDevise: PaiementExtra[];
  recu: number;
  toutSolde: boolean;
  desactive: boolean;
  onEncaisser: (saisie: { montant: number; devise: string; moyen: string; par?: string }) => void;
  onRetirer: (id: string) => void;
  onReverser: (id: string, mode: "virement" | "especes" | null) => void;
  onAjouterPieces: (id: string, urls: string[]) => void;
  onRetirerPiece: (id: string, url: string) => void;
  onModePrevu: (mode: "especes" | "virement" | null) => void;
}) {
  const du = montantLigne(ligne);
  const reste = Math.max(0, Math.round((du - recu) * 100) / 100);
  const solde = du > 0 && reste <= 0.009;
  const [ouvert, setOuvert] = useState(false);
  const [montant, setMontant] = useState("");
  const [moyen, setMoyen] = useState<string>(ligne.modePrevu ?? "especes");
  const [encaisseur, setEncaisseur] = useState(""); // "" = le compte connecté
  const [encaisseurLibre, setEncaisseurLibre] = useState("");
  const [reverserId, setReverserId] = useState<string | null>(null);
  if (du <= 0) return null;
  // « Tout encaissé » a été coché pour la réservation et rien n'est détaillé : rien à ajouter ici.
  if (toutSolde && paiements.length === 0) return null;

  const saisi = montant.trim() === "" ? reste : Number(montant.replace(",", "."));
  const valide = Number.isFinite(saisi) && saisi > 0;
  // Le paiement est toujours dans la devise de la ligne : aucune conversion.
  const devise = codeDevise(deviseLigne);

  return (
    <div className="space-y-1.5 text-xs">
      {paiements.length > 0 ? (
        <ul className="space-y-1.5">
          {paiements.map((p) => (
            // 2026-12-21 (Kamel, capture : le paiement, sa croix, son trombone et « pas encore reçu par
            // le proprio » sur une seule ligne qui sortait de la carte, « Proprio a reçu » coupé).
            // Deux lignes droites, à toutes les largeurs : le paiement avec ses deux icônes calées à
            // droite, puis dessous où en est l'argent (chez qui, reçu par le proprio ou non).
            <li key={p.id} className="space-y-1 text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <Check className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="font-medium tabular-nums text-foreground">{formaterMontant(p.montant, p.devise)}</span> · {libelleMoyen(p.moyen)}
                  {codeDevise(p.devise) !== codeDevise(deviseLigne) ? " · autre devise que la ligne, non compté" : ""}
                  {!solde && parEtQuand([p]) ? ` · ${parEtQuand([p])}` : ""}
                </span>
                <span className="flex shrink-0 items-center">
                  <BoutonPieces pieces={p.piecesJointes ?? []} desactive={desactive} onAjouter={(urls) => onAjouterPieces(p.id, urls)} />
                  <button
                    type="button"
                    disabled={desactive}
                    onClick={() => onRetirer(p.id)}
                    aria-label={`Retirer le paiement de ${formaterMontant(p.montant, p.devise)} : ${ligne.libelle}`}
                    title="Retirer ce paiement"
                    className={BOUTON_ICONE}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              </div>
              <div className="space-y-1.5 pl-[1.125rem] pr-1.5">
                <ListePieces pieces={p.piecesJointes ?? []} desactive={desactive} onRetirer={(url) => onRetirerPiece(p.id, url)} />
                {/* Deux états sans ambiguïté (Kamel, 2026-12-15) : « Encaissé par X, pas encore reçu par le
                    proprio » puis « Reçu par le proprio : virement / espèces le … ». Un extra payé
                    directement au propriétaire est déjà reçu. Même texte dans la compta (Sanaa). */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {p.moyen === "proprietaire" ? (
                    <span className={`${PASTILLE} bg-emerald-500/10 text-emerald-700 dark:text-emerald-400`}>Payé directement au proprio</span>
                  ) : p.reverseMode ? (
                    <button
                      type="button"
                      disabled={desactive}
                      onClick={() => onReverser(p.id, null)}
                      title="Annuler : le proprio n'a pas reçu"
                      className={`${PASTILLE} bg-emerald-500/10 text-left text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400`}
                    >
                      {libelleReception(p)}
                    </button>
                  ) : reverserId === p.id ? (
                    <>
                      <span className="text-[0.6875rem] text-muted-foreground">Le proprio a reçu par :</span>
                      <button type="button" disabled={desactive} onClick={() => { setReverserId(null); onReverser(p.id, "virement"); }} className="rounded-md border border-border bg-background px-2 py-1 text-[0.6875rem] font-medium text-foreground hover:bg-muted">Virement</button>
                      <button type="button" disabled={desactive} onClick={() => { setReverserId(null); onReverser(p.id, "especes"); }} className="rounded-md border border-border bg-background px-2 py-1 text-[0.6875rem] font-medium text-foreground hover:bg-muted">Espèces</button>
                      <button type="button" onClick={() => setReverserId(null)} aria-label="Fermer" className="py-1 text-[0.6875rem] text-muted-foreground hover:text-foreground">Annuler</button>
                    </>
                  ) : (
                    <>
                      <span className={`${PASTILLE} bg-amber-500/10 text-amber-700 dark:text-amber-400`}>{libelleEnAttenteProprio(p)}</span>
                      <button type="button" disabled={desactive} onClick={() => setReverserId(p.id)} className="py-0.5 text-[0.6875rem] font-medium text-foreground underline underline-offset-2 hover:no-underline">
                        Proprio a reçu
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {horsDevise.length > 0 ? (
        <p className="text-amber-700 dark:text-amber-400">
          {horsDevise.map((p) => formaterMontant(p.montant, p.devise)).join(" + ")} reçu en {horsDevise.length > 1 ? "d'autres devises" : "une autre devise"} que la ligne ({deviseLigne}) : non compté. Change la devise de la ligne (menu à côté du prix) pour le compter.
        </p>
      ) : null}
      {solde ? (
        <p className="font-medium text-emerald-700 dark:text-emerald-400">{paiements.length > 0 && paiements.every((p) => p.par === "Stripe") ? `Payé par carte (Stripe) le ${jourEtHeure(paiements[paiements.length - 1].le)}` : ["Encaissé", parEtQuand(paiements)].filter(Boolean).join(" ")}</p>
      ) : toutSolde ? null : (
        <>
          {/* Non payé : en rouge, avec le mode prévu (Kamel, 2026-12-31). */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 font-semibold text-red-700 dark:text-red-400">
              {recu > 0 ? `Reste ${formaterMontant(reste, deviseLigne)}` : "Non payé"}
            </span>
            {(["especes", "virement"] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={desactive}
                aria-pressed={ligne.modePrevu === m}
                onClick={() => {
                  setMoyen(m);
                  onModePrevu(ligne.modePrevu === m ? null : m);
                }}
                className={cn("h-7 rounded-md border px-2 font-medium", ligne.modePrevu === m ? "border-foreground bg-foreground text-background" : "border-border bg-background text-muted-foreground hover:text-foreground")}
              >
                {m === "especes" ? "Espèces" : "Virement"}
              </button>
            ))}
            <button type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} className="h-7 font-medium text-foreground underline underline-offset-2">
              Encaisser
            </button>
          </div>
          {ouvert ? (
            <form
              className="flex flex-wrap items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!valide) return;
                onEncaisser({ montant: saisi, devise, moyen, par: (encaisseur === "__autre" ? encaisseurLibre : encaisseur) || undefined });
                setMontant("");
                setOuvert(false);
              }}
            >
              <input
                value={montant}
                onChange={(e) => setMontant(e.target.value)}
                inputMode="decimal"
                placeholder={String(reste)}
                aria-label={`Montant reçu : ${ligne.libelle}`}
                disabled={desactive}
                className={`${CHAMP_REGLEMENT} w-20 text-center tabular-nums`}
              />
              <span className="text-muted-foreground" aria-label="Devise reçue">{formaterMontant(0, devise).replace(/^0\s*/, "")}</span>
              <select value={moyen} onChange={(e) => setMoyen(e.target.value)} aria-label="Moyen de paiement" disabled={desactive} className={CHAMP_REGLEMENT}>
                {MOYENS_ENCAISSEMENT.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code === "proprietaire" ? "Propriétaire" : m.label}
                  </option>
                ))}
              </select>
              <select value={encaisseur} onChange={(e) => setEncaisseur(e.target.value)} aria-label="Encaissé par" disabled={desactive} className={CHAMP_REGLEMENT}>
                <option value="">Encaissé par : moi</option>
                {ENCAISSEURS.map((n) => (
                  <option key={n} value={n}>
                    Encaissé par : {n}
                  </option>
                ))}
                <option value="__autre">Encaissé par : autre…</option>
              </select>
              {encaisseur === "__autre" ? (
                <input value={encaisseurLibre} onChange={(e) => setEncaisseurLibre(e.target.value)} placeholder="Nom" aria-label="Nom de la personne" disabled={desactive} className={`${CHAMP_REGLEMENT} w-24`} />
              ) : null}
              <button
                type="submit"
                disabled={desactive || !valide}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2 font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Reçu
              </button>
            </form>
          ) : null}
        </>
      )}
    </div>
  );
}

// Pièces jointes d'une prestation (Kamel, 2026-12-12 : visibles avant tout encaissement) et d'un paiement (Kamel, 2026-12-11 : « il faut avoir la possibilité d'ajouter une
// pièce jointe ») : un trombone qui envoie photo ou PDF (reçu, argent remis, preuve de virement) ;
// chaque fichier reste ouvrable d'un clic et retirable d'une croix.
// 2026-12-21 : le trombone et la liste des pièces sont deux morceaux, pour que le trombone reste
// à sa place (à droite de la ligne) et que les pièces s'alignent dessous, sans décalage.
function BoutonPieces({ pieces, desactive, onAjouter }: { pieces: string[]; desactive: boolean; onAjouter: (urls: string[]) => void }) {
  const [envoi, setEnvoi] = useState(false);
  async function choisir(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fichiers.length === 0) return;
    setEnvoi(true);
    try {
      const urls: string[] = [];
      for (const f of fichiers) {
        const blob = await upload(`paiements/${Date.now()}-${f.name}`, f, { access: "public", handleUploadUrl: "/api/blob/upload" });
        urls.push(blob.url);
      }
      onAjouter(urls);
    } catch {
      toast.error("Échec de l'envoi du fichier.");
    } finally {
      setEnvoi(false);
    }
  }
  return (
    <label
      title="Ajouter une pièce jointe (reçu, photo, preuve de virement)"
      className={cn("flex h-7 min-w-7 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-md px-1 text-muted-foreground hover:bg-muted hover:text-foreground", (desactive || envoi) && "pointer-events-none opacity-40")}
    >
      {envoi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
      {pieces.length > 0 ? <span className="text-[0.6875rem] tabular-nums">{pieces.length}</span> : null}
      <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={choisir} disabled={desactive || envoi} aria-label="Ajouter une pièce jointe" />
    </label>
  );
}

function ListePieces({ pieces, desactive, onRetirer }: { pieces: string[]; desactive: boolean; onRetirer: (url: string) => void }) {
  if (pieces.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 pt-0.5">
      {pieces.map((url, i) => (
        <Piece key={url} url={url} rang={i + 1} desactive={desactive} onRetirer={() => onRetirer(url)} />
      ))}
    </div>
  );
}

// Une pièce jointe (Kamel, 2026-12-20 : « quand ils ont une pièce jointe, je veux avoir la
// possibilité de cliquer dessus pour voir la photo »). Une photo se montre en vignette et s'ouvre
// en grand dans l'app d'un toucher, sans quitter la fiche ; un PDF (ou une image que le navigateur
// ne sait pas afficher) reste un lien « Pièce N » qui s'ouvre à part. La croix la retire.
const EST_IMAGE = /\.(jpe?g|png|webp|gif|avif|heic|heif)(\?|$)/i;

function Piece({ url, rang, desactive, onRetirer }: { url: string; rang: number; desactive: boolean; onRetirer: () => void }) {
  const [ouverte, setOuverte] = useState(false);
  const [illisible, setIllisible] = useState(false);
  const image = EST_IMAGE.test(url) && !illisible;
  const croix = (
    <button
      type="button"
      disabled={desactive}
      onClick={onRetirer}
      aria-label={`Retirer la pièce ${rang}`}
      title="Retirer cette pièce"
      className={cn(
        "flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40",
        image && "absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full border border-border bg-card shadow-sm"
      )}
    >
      <X className="h-3 w-3" />
    </button>
  );
  if (!image) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[0.6875rem] max-md:py-1.5">
        <a href={url} target="_blank" rel="noreferrer" className="font-medium text-foreground underline-offset-2 hover:underline">
          Pièce {rang}
        </a>
        {croix}
      </span>
    );
  }
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOuverte(true)}
        aria-label={`Voir la pièce ${rang} en grand`}
        title="Voir en grand"
        className="h-12 w-12 overflow-hidden rounded-lg border border-border bg-muted transition-transform active:scale-95"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={`Pièce ${rang}`} loading="lazy" className="h-full w-full object-cover" onError={() => setIllisible(true)} />
      </button>
      {croix}
      <Dialog open={ouverte} onOpenChange={setOuverte}>
        <DialogContent className="max-h-[92dvh] gap-3 overflow-hidden p-3 sm:max-w-2xl">
          <DialogTitle className="pr-8 text-sm">Pièce {rang}</DialogTitle>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Pièce ${rang}`} className="max-h-[72dvh] w-full rounded-lg bg-muted object-contain" />
          <a href={url} target="_blank" rel="noreferrer" className="text-center text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            Ouvrir l&apos;original dans un nouvel onglet
          </a>
        </DialogContent>
      </Dialog>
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
  devise,
  onDevise,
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
  devise: string;
  onDevise: (v: string) => void;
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
      {/* Devise de la ligne : on la change à la main, le prix reste tel quel (aucune conversion). */}
      <select
        aria-label={`Devise : ${libelle}`}
        title="Devise de cette ligne (le prix ne change pas)"
        value={devise}
        disabled={desactive}
        onChange={(e) => onDevise(e.target.value)}
        className="h-7 rounded-md border border-border bg-background px-1 text-xs text-foreground disabled:opacity-60"
      >
        <option value="EUR">€</option>
        <option value="MAD">MAD</option>
      </select>
    </span>
  );
}


// Coût de revient et marge réelle d'une prestation, en dirhams — visible des administrateurs
// seulement (Kamel, 2026-12-14 : « si on la facture 500 MAD et que la marge est de 100 MAD, à la fin on
// voit la marge en réel »). Le coût par défaut vient des tarifs du personnel ; un clic le corrige.
function MargeExtra({ marge, desactive, onCout }: { marge: MargeLigne | undefined; desactive: boolean; onCout: (cout: number | null) => void }) {
  const [edition, setEdition] = useState(false);
  const [saisie, setSaisie] = useState("");
  if (!marge) return null;
  const m = margeMad(marge.prixMad, marge.coutMad);
  const taux = tauxMarge(marge.prixMad, marge.coutMad);
  if (edition) {
    return (
      <form
        className="flex flex-wrap items-center gap-1.5 text-[0.6875rem]"
        onSubmit={(e) => {
          e.preventDefault();
          const v = saisie.trim() === "" ? null : Number(saisie.replace(",", "."));
          if (v !== null && !Number.isFinite(v)) return;
          onCout(v);
          setEdition(false);
        }}
      >
        <span className="text-muted-foreground">Coût (MAD)</span>
        <input
          autoFocus
          inputMode="decimal"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder={marge.coutMad == null ? "ex. 200" : String(marge.coutMad)}
          className="h-6 w-20 rounded-md border border-border bg-background px-1.5 text-xs"
        />
        <button type="submit" className="rounded-md bg-primary px-2 py-0.5 text-primary-foreground">OK</button>
        <button type="button" onClick={() => setEdition(false)} className="text-muted-foreground">Annuler</button>
      </form>
    );
  }
  return (
    <button
      type="button"
      disabled={desactive}
      onClick={() => {
        setSaisie(marge.coutMad == null ? "" : String(marge.coutMad));
        setEdition(true);
      }}
      title="Corriger le coût de cette prestation"
      className="rounded-md bg-muted px-1.5 py-0.5 text-left text-[0.6875rem] tabular-nums text-muted-foreground hover:text-foreground disabled:opacity-50"
    >
      {marge.coutMad == null ? (
        "Coût à saisir"
      ) : (
        <>
          Coût {Math.round(marge.coutMad)} MAD · <span className={m != null && m < 0 ? "font-medium text-destructive" : "font-medium text-emerald-700 dark:text-emerald-400"}>marge {Math.round(m ?? 0)} MAD{taux != null ? ` (${Math.round(taux)} %)` : ""}</span>
        </>
      )}
    </button>
  );
}
