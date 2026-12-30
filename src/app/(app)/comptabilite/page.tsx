import { ComptaOnglets } from "@/components/app/compta-onglets";
import Link from "@/components/app/link";
import { addMonths, format, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/app/print-button";
import { Logo } from "@/components/app/logo";
import { moisHref, periodeAncre, periodeBounds } from "@/lib/caisse-periode";
import { normaliseCanal, type CanalKey } from "@/lib/canal";
import { chargerRapportCompta, recapParCanal, regleParTexte, typeLogementCompta, type LigneRapport } from "@/lib/compta-rapport";
import { sommeDetails, totalDetail, type DetailComptable } from "@/lib/compta-detail";
import { formaterMontant } from "@/lib/compta-reservation-format";
import { extrasDuRapport, libelleStatutProprio, recapNonReverses } from "@/lib/extras-compta";

// Espace Comptabilité de Sanaa (Kamel, 2026-11-04) : chaque mois elle redemande le détail de chaque
// séjour — prix location sans extra, frais de ménage check-out, extra cuisinière, extra ménage,
// extra pompe à chaleur — alors que tout est déjà dans l'app. Cette page les montre d'un coup, avec
// ce qui reste à compléter, et s'exporte en PDF ou Excel. Même période que la caisse (11 → 10) et
// mêmes séjours que le rapport par réservation : un séjour compte dans la période où le client part.

const BASE = "/comptabilite";
const eur = (n: number) => formaterMontant(n, "EUR");
const LIBELLE_CANAL: Record<CanalKey, string> = { airbnb: "Airbnb", booking: "Booking.com", direct: "Direct", autre: "Autre", bloque: "Blocage" };
// `titre` : l'intitulé complet, celui du rapport imprimé / PDF envoyé à la comptable.
// `court` : à l'écran (2026-12-04) — les intitulés complets cassaient les en-têtes du tableau en un
// mot par ligne (« Frais / de / ménage / check- / out ») et débordaient des tuiles.
const COLONNES: { cle: keyof Omit<DetailComptable, "source" | "taxes" | "autresExtras">; titre: string; court: string }[] = [
  { cle: "location", titre: "Prix location sans extra", court: "Location" },
  { cle: "menageCheckout", titre: "Frais de ménage check-out", court: "Ménage départ" },
  { cle: "cuisine", titre: "Extra cuisinière", court: "Cuisinière" },
  { cle: "menageExtra", titre: "Extra ménage", court: "Ménage extra" },
  { cle: "pompeAChaleur", titre: "Extra pompe à chaleur", court: "Pompe à chaleur" },
];

const estExtraCol = (cle: string) => cle === "cuisine" || cle === "menageExtra" || cle === "pompeAChaleur";
const extrasDe = (d: DetailComptable) => Math.round((d.cuisine + d.menageExtra + d.pompeAChaleur + d.autresExtras) * 100) / 100;
function detailExtras(d: DetailComptable): string | undefined {
  const parts = [
    d.cuisine ? `Cuisinière ${eur(d.cuisine)}` : null,
    d.menageExtra ? `Ménage extra ${eur(d.menageExtra)}` : null,
    d.pompeAChaleur ? `Pompe à chaleur ${eur(d.pompeAChaleur)}` : null,
    d.autresExtras ? `Autres ${eur(d.autresExtras)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

// Intitulé court à l'écran, complet à l'impression.
function Intitule({ court, complet }: { court: string; complet: string }) {
  return (
    <>
      <span className="print:hidden" title={complet}>{court}</span>
      <span className="hidden print:inline">{complet}</span>
    </>
  );
}

const FILTRES_TYPE = [
  { type: null, label: "Tout" },
  { type: "villa", label: "Villas" },
  { type: "appartement", label: "Appartements" },
] as const;

export default async function ComptabilitePage({ searchParams }: { searchParams: Promise<{ mois?: string; type?: string }> }) {
  const { mois, type: typeBrut } = await searchParams;
  const type = typeLogementCompta(typeBrut);
  const suffixeType = type ? `&type=${type}` : "";
  const libelleType = type === "villa" ? "Villas" : type === "appartement" ? "Appartements" : null;
  const ancre = periodeAncre(mois);
  const { debut, finAffichee } = periodeBounds(ancre);
  const rapport = await chargerRapportCompta(ancre, type);
  const lignes = rapport.lignes;
  const extrasEncaisses = await extrasDuRapport(lignes);
  const nonReverses = recapNonReverses(extrasEncaisses);
  const cle = format(ancre, "yyyy-MM");
  const total = sommeDetails(lignes.map((l) => l.detail));
  const avecAutres = total.autresExtras > 0;
  const avecTaxes = total.taxes > 0;
  // Une colonne dont le total est nul n'apprend rien : elle n'est pas affichée (elle reste dans
  // l'export Excel, où la comptable attend toujours les mêmes colonnes).
  const colonnes = COLONNES.filter((c) => c.cle === "location" || total[c.cle] !== 0);
  const canaux = recapParCanal(lignes);
  // À l'écran, les extras (cuisinière, ménage extra, pompe à chaleur, autres) tiennent dans UNE
  // colonne pour que Total, Encaissé, Reste et « Réglé par » se lisent sans défiler ; le détail
  // de chaque extra est au survol, sur la ligne des postes en haut, à l'impression et dans Excel.
  const avecExtras = extrasDe(total) > 0;

  const nonDetailles = lignes.filter((l) => l.detail.source === "non_detaille" && l.detail.location > 0);
  const deduitsDesNotes = lignes.filter((l) => l.detail.source === "note");
  const sansDetailPlateforme = lignes.filter((l) => l.plateforme && !l.revenus && l.detail.source !== "lignes");
  const resteAEncaisser = lignes.filter((l) => l.ventilation.reste > 0.01);
  const aCompleter = nonDetailles.length + sansDetailPlateforme.length + resteAEncaisser.length + deduitsDesNotes.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 print:max-w-none print:space-y-4 print:p-0">
      <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>

      <ComptaOnglets actif="/comptabilite" />

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Comptabilité</h1>
          <p className="text-sm text-muted-foreground">
            Séjours terminés du {format(debut, "d MMM", { locale: fr })} au {format(finAffichee, "d MMM yyyy", { locale: fr })} · {lignes.length} séjour{lignes.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="icon" aria-label="Période précédente">
            <Link href={`${moisHref(BASE, subMonths(ancre, 1))}${suffixeType}`}><ChevronLeft className="h-4 w-4" /></Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label="Période suivante">
            <Link href={`${moisHref(BASE, addMonths(ancre, 1))}${suffixeType}`}><ChevronRight className="h-4 w-4" /></Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/compta/detail-csv?mois=${cle}${suffixeType}`}><Download className="h-4 w-4" />Excel (CSV)</a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/compta/extras-csv?mois=${cle}${suffixeType}`}><Download className="h-4 w-4" />Extras (CSV)</a>
          </Button>
          <PrintButton />
        </div>
      </div>

      {/* Villas / appartements : deux comptabilités à part, ou tout ensemble. Même style que les
          onglets du reste de l'app (soulignement), en liens pour garder la période dans l'adresse. */}
      <nav className="flex gap-5 border-b border-border print:hidden" aria-label="Type de logement">
        {FILTRES_TYPE.map((f) => {
          const actif = f.type === type;
          return (
            <Link
              key={f.label}
              href={`${moisHref(BASE, ancre)}${f.type ? `&type=${f.type}` : ""}`}
              aria-current={actif ? "page" : undefined}
              className={`-mb-px flex h-10 items-center border-b-2 text-sm font-medium transition-colors ${actif ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>

      <div className="hidden items-center justify-between print:flex">
        <Logo size={56} />
        <div className="text-right">
          <p className="text-lg font-semibold">Comptabilité{libelleType ? ` · ${libelleType}` : ""} · détail par séjour</p>
          <p className="text-sm text-muted-foreground">
            Séjours terminés du {format(debut, "d MMMM", { locale: fr })} au {format(finAffichee, "d MMMM yyyy", { locale: fr })}
          </p>
        </div>
      </div>

      {/* Totaux de la période */}
      <section className="space-y-2" aria-label="Totaux de la période">
        {/* 2026-12-04 : les trois chiffres qui comptent d'abord, en grand ; le détail par poste
            dessous, dans un seul bandeau à filets (plus neuf tuiles de même poids). */}
        <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card print:rounded-none">
          <Cartouche label="Total facturé" valeur={eur(totalDetail(total))} fort />
          <Cartouche label="Encaissé" valeur={eur(rapport.totaux.encaisse)} fort />
          <Cartouche label="Reste à encaisser" valeur={eur(rapport.totaux.reste)} fort alerte={rapport.totaux.reste > 0} />
        </dl>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl border border-border bg-card px-3.5 py-3 sm:grid-cols-3 lg:flex lg:flex-wrap lg:gap-x-8 print:grid-cols-6 print:rounded-none">
          {colonnes.map((c) => (
            <Cartouche key={c.cle} label={<Intitule court={c.court} complet={c.titre} />} valeur={eur(total[c.cle])} />
          ))}
          {avecAutres ? <Cartouche label="Autres extras" valeur={eur(total.autresExtras)} /> : null}
          {avecTaxes ? <Cartouche label="Taxe de séjour" valeur={eur(total.taxes)} /> : null}
        </dl>
      </section>

      {/* Par canal : ce que la comptable rapproche de la banque (versements des plateformes d'un
          côté, encaissements directs de l'autre). Imprimé avec le rapport. */}
      {canaux.length > 0 ? (
        <section className="space-y-1.5" aria-label="Récapitulatif par canal">
          <h2 className="text-sm font-semibold">Par canal</h2>
          <div className="overflow-x-auto rounded-xl border print:overflow-visible print:rounded-none">
            <table className="w-full text-sm print:text-[0.625rem]">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs print:bg-transparent">
                  <th className="p-2 font-medium print:p-1">Canal</th>
                  <th className="p-2 text-right font-medium print:p-1">Séjours</th>
                  <th className="p-2 text-right font-medium print:p-1">Total facturé</th>
                  <th className="p-2 text-right font-medium print:p-1">Commission</th>
                  <th className="p-2 text-right font-medium print:p-1">Net</th>
                  <th className="p-2 text-right font-medium print:p-1">Encaissé</th>
                  <th className="p-2 text-right font-medium print:p-1">Reste</th>
                </tr>
              </thead>
              <tbody>
                {canaux.map((c) => (
                  <tr key={c.canal} className="border-b last:border-0">
                    <td className="whitespace-nowrap p-2 font-medium print:p-1">{c.libelle}</td>
                    <td className="p-2 text-right tabular-nums print:p-1">{c.sejours}</td>
                    <Montant v={c.total} />
                    <td className="whitespace-nowrap p-2 text-right tabular-nums print:p-1">
                      {c.canal === "direct" ? "–" : `− ${eur(c.commission)}`}
                      {c.commissionIncomplete ? <span title="Commission non transmise pour au moins un séjour"> *</span> : null}
                    </td>
                    <Montant v={c.net} fort />
                    <Montant v={c.encaisse} />
                    <Montant v={c.reste} alerte />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground print:text-[0.5625rem]">
            Airbnb et Booking.com encaissent le voyageur ; « Net » est le total moins leur commission, à rapprocher de leurs versements. « Direct » est encaissé par l&apos;agence.
            {canaux.some((c) => c.commissionIncomplete) ? " * Commission non transmise par la plateforme pour au moins un séjour : le net est surévalué d'autant." : ""}
          </p>
        </section>
      ) : null}

      {/* Extras encaissés sur place (Kamel, 2026-12-15) : pour chaque paiement, qui a encaissé et si le
          propriétaire a reçu l'argent (virement / espèces, avec la date). Imprimé avec le rapport. */}
      {extrasEncaisses.length > 0 ? (
        <section className="space-y-2" aria-label="Extras encaissés sur place">
          <h2 className="text-sm font-semibold">Extras encaissés sur place · {extrasEncaisses.length}</h2>
          {nonReverses.length > 0 ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm print:border-none print:bg-transparent print:p-0 print:text-[0.625rem]">
              <p className="font-medium text-amber-800 dark:text-amber-300 print:text-foreground">Encaissés mais pas encore reçus par le propriétaire</p>
              <ul className="mt-1 space-y-0.5">
                {nonReverses.map((r) => (
                  <li key={`${r.personne}|${r.devise}`} className="tabular-nums">
                    <span className="font-medium">{r.personne}</span> : {formaterMontant(r.montant, r.devise)} <span className="text-muted-foreground">({r.nb} extra{r.nb > 1 ? "s" : ""})</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-800 print:border-none print:bg-transparent print:p-0 print:text-[0.625rem] dark:text-emerald-300">
              Tous les extras de la période ont été reçus par le propriétaire.
            </p>
          )}
          <div className="overflow-x-auto rounded-xl border print:overflow-visible print:rounded-none">
            <table className="w-full text-xs print:text-[0.5625rem]">
              <thead>
                <tr className="border-b bg-muted/50 text-left print:bg-transparent">
                  <th className="p-2 font-medium print:p-1">Départ</th>
                  <th className="p-2 font-medium print:p-1">Client · logement</th>
                  <th className="p-2 font-medium print:p-1">Prestation</th>
                  <th className="p-2 text-right font-medium print:p-1">Montant</th>
                  <th className="p-2 font-medium print:p-1">Moyen · encaissé par</th>
                  <th className="p-2 font-medium print:p-1">Propriétaire</th>
                </tr>
              </thead>
              <tbody>
                {extrasEncaisses.map((e, i) => (
                  <tr key={`${e.reservationId}-${i}`} className="border-b align-top last:border-0">
                    <td className="whitespace-nowrap p-2 print:p-1">{format(e.depart, "d MMM", { locale: fr })}</td>
                    <td className="p-2 print:p-1">
                      <Link href={`/reservations/${e.reservationId}`} className="font-medium hover:underline">{e.client}</Link>
                      <span className="text-muted-foreground"> · {e.logement}</span>
                    </td>
                    <td className="p-2 print:p-1">
                      {e.prestation}
                      {e.note ? <span className="block italic text-muted-foreground">{e.note}</span> : null}
                    </td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums print:p-1">{formaterMontant(e.montant, e.devise)}</td>
                    <td className="p-2 print:p-1">
                      {e.moyen} · {e.encaissePar}
                      <span className="block text-muted-foreground">{format(new Date(e.le), "d MMM", { locale: fr })}</span>
                    </td>
                    <td className={`p-2 print:p-1 ${e.statut === "chez_encaisseur" ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                      {libelleStatutProprio(e)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Ce qui reste à compléter : visible à l'écran seulement, pas dans le PDF. */}
      {aCompleter > 0 ? (
        <section className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 print:hidden" aria-label="À compléter">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            À compléter avant d&apos;envoyer le rapport · {aCompleter}
          </div>
          <Liste titre="Séjours sans détail (seul le loyer total est connu, compté en location) :" lignes={nonDetailles} />
          <Liste titre="Airbnb / Booking.com : détail de Beds24 pas encore reçu :" lignes={sansDetailPlateforme} />
          <Liste titre="Détail lu dans la note de la réservation, à vérifier (ouvre la réservation et enregistre-le pour le confirmer) :" lignes={deduitsDesNotes} />
          <Liste titre="Reste à encaisser :" lignes={resteAEncaisser} avecReste />
          <p className="text-xs text-muted-foreground">Ouvre la réservation pour renseigner le détail financier : il apparaît ici dès l&apos;enregistrement.</p>
        </section>
      ) : lignes.length > 0 ? (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-800 print:hidden dark:text-emerald-300">
          Tout est renseigné pour cette période.
        </p>
      ) : null}

      {lignes.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun séjour terminé sur cette période{type === "villa" ? " dans les villas" : type === "appartement" ? " dans les appartements" : ""}.</p>
      ) : (
        <>
          {/* Mobile : une carte par séjour */}
          <ul className="space-y-3 md:hidden print:hidden">
            {lignes.map((l) => (
              <CarteSejour key={l.id} l={l} />
            ))}
          </ul>

          <section className="hidden space-y-4 md:block print:block" aria-label="Détail par séjour">
            <div className="overflow-x-auto rounded-xl border print:overflow-visible print:rounded-none print:border-none">
              <table className="w-full text-xs print:text-[0.625rem]">
                <thead>
                  <tr className="border-b bg-muted/50 text-left print:bg-transparent">
                    <th className="p-2 font-medium print:p-1">Départ</th>
                    <th className="p-2 font-medium print:p-1">Client · logement</th>
                    <th className="hidden p-2 font-medium print:table-cell print:p-1">Canal</th>
                    {colonnes.map((c) => (
                      <th key={c.cle} className={`whitespace-nowrap p-2 text-right font-medium print:whitespace-normal print:p-1 ${estExtraCol(c.cle) ? "hidden print:table-cell" : ""}`}><Intitule court={c.court} complet={c.titre} /></th>
                    ))}
                    {avecAutres ? <th className="hidden whitespace-nowrap p-2 text-right font-medium print:table-cell print:p-1">Autres extras</th> : null}
                    {avecExtras ? <th className="p-2 text-right font-medium print:hidden">Extras</th> : null}
                    {avecTaxes ? <th className="p-2 text-right font-medium print:whitespace-nowrap print:p-1">Taxe de séjour</th> : null}
                    <th className="p-2 text-right font-medium print:p-1">Total</th>
                    <th className="p-2 text-right font-medium print:p-1">Encaissé</th>
                    <th className="p-2 text-right font-medium print:p-1">Reste</th>
                    <th className="p-2 font-medium print:p-1">Réglé par</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l) => (
                    <tr key={l.id} className="break-inside-avoid border-b align-top last:border-0">
                      <td className="whitespace-nowrap p-2 print:p-1">{format(l.depart, "d MMM", { locale: fr })}</td>
                      <td className="p-2 print:p-1">
                        <Link href={`/reservations/${l.id}`} className="whitespace-nowrap font-medium hover:underline print:no-underline">{l.client}</Link>
                        <span className="block whitespace-nowrap text-muted-foreground">{l.logement} · {l.nuits} nuit{l.nuits > 1 ? "s" : ""}</span>
                        {l.detail.source === "non_detaille" ? <span className="block text-amber-700 dark:text-amber-400 print:text-black">non détaillé : loyer total</span> : null}
                        {l.detail.source === "note" ? <span className="block text-muted-foreground">détail lu dans la note</span> : null}
                      </td>
                      <td className="hidden whitespace-nowrap p-2 text-muted-foreground print:table-cell print:p-1">{LIBELLE_CANAL[normaliseCanal(l.canal)]}</td>
                      {colonnes.map((c) => (
                        <Montant key={c.cle} v={l.detail[c.cle]} impression={estExtraCol(c.cle)} />
                      ))}
                      {avecAutres ? <Montant v={l.detail.autresExtras} impression /> : null}
                      {avecExtras ? <Montant v={extrasDe(l.detail)} ecran titre={detailExtras(l.detail)} /> : null}
                      {avecTaxes ? <Montant v={l.detail.taxes} /> : null}
                      <Montant v={totalDetail(l.detail)} fort />
                      <Montant v={l.ventilation.encaisse} />
                      <Montant v={l.ventilation.reste > 0.009 ? l.ventilation.reste : 0} alerte />
                      <td className="max-w-[11rem] p-2 text-muted-foreground print:max-w-none print:p-1">{regleParTexte(l)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 bg-muted/40 font-semibold print:bg-transparent">
                    <td className="p-2 print:hidden" colSpan={2}>Total</td>
                    <td className="hidden p-1 print:table-cell" colSpan={3}>Total</td>
                    {colonnes.map((c) => (
                      <Montant key={c.cle} v={total[c.cle]} fort impression={estExtraCol(c.cle)} />
                    ))}
                    {avecAutres ? <Montant v={total.autresExtras} fort impression /> : null}
                    {avecExtras ? <Montant v={extrasDe(total)} fort ecran titre={detailExtras(total)} /> : null}
                    {avecTaxes ? <Montant v={total.taxes} fort /> : null}
                    <Montant v={totalDetail(total)} fort />
                    <Montant v={rapport.totaux.encaisse} fort />
                    <Montant v={rapport.totaux.reste} fort alerte />
                    <td className="p-2 print:p-1" />
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <p className="text-xs text-muted-foreground print:text-[0.5625rem]">
        Montants en euros (dirhams convertis à {rapport.madParEur.toFixed(2)} MAD pour 1 €). Extra pompe à chaleur = piscine chauffée. Pour Airbnb et Booking.com, la location et le ménage sont ceux de la plateforme, avant commission ; « Taxe de séjour » = taxes et frais que la plateforme fait payer au voyageur en plus (ce n&apos;est pas un revenu de l&apos;agence). Détail des frais de l&apos;agence (ménage, cuisine, dépenses) et prix net après commission : rapport par réservation.
      </p>
      <p className="print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link href={`/caisse/rapport/reservations?mois=${cle}`}><FileText className="h-4 w-4" />Rapport par réservation (frais et net)</Link>
        </Button>
      </p>
    </div>
  );
}

function Liste({ titre, lignes, avecReste }: { titre: string; lignes: LigneRapport[]; avecReste?: boolean }) {
  if (lignes.length === 0) return null;
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium">{titre}</p>
      <ul className="flex flex-wrap gap-1.5">
        {lignes.map((l) => (
          <li key={l.id}>
            <Link href={`/reservations/${l.id}`} className="inline-block rounded-full border bg-background px-2.5 py-0.5 text-xs hover:bg-muted">
              {l.client} · {l.logement} · {format(l.depart, "d MMM", { locale: fr })}
              {avecReste ? ` · reste ${eur(l.ventilation.reste)}` : ""}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cartouche({ label, valeur, fort, alerte }: { label: React.ReactNode; valeur: string; fort?: boolean; alerte?: boolean }) {
  if (fort) {
    return (
      <div className="min-w-0 px-3 py-3 sm:px-4 print:p-2">
        <dd className={`text-base font-semibold leading-tight tabular-nums sm:text-xl ${alerte ? "text-amber-700 dark:text-amber-400" : ""}`}>{valeur}</dd>
        <dt className="mt-0.5 text-xs text-muted-foreground print:text-[0.5625rem]">{label}</dt>
      </div>
    );
  }
  return (
    <div className="min-w-0 print:p-1">
      <dt className="text-xs text-muted-foreground print:text-[0.5625rem]">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{valeur}</dd>
    </div>
  );
}

function Montant({ v, fort, alerte, impression, ecran, titre }: { v: number; fort?: boolean; alerte?: boolean; impression?: boolean; ecran?: boolean; titre?: string }) {
  // impression : colonne du PDF seulement ; ecran : colonne de l'écran seulement.
  const visible = impression ? "hidden print:table-cell" : ecran ? "print:hidden" : "";
  return (
    <td title={titre} className={`whitespace-nowrap p-2 text-right tabular-nums print:p-1 ${visible} ${fort ? "font-semibold" : ""} ${alerte && v > 0 ? "text-amber-700 dark:text-amber-400 print:text-black" : ""}`}>
      {v === 0 ? "–" : eur(v)}
    </td>
  );
}

function CarteSejour({ l }: { l: LigneRapport }) {
  const ligne = (label: string, valeur: number, fort?: boolean) => (
    <div className={`flex items-center justify-between gap-3 ${fort ? "font-semibold" : ""}`}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{eur(valeur)}</dd>
    </div>
  );
  return (
    <li className="rounded-xl border p-3">
      <Link href={`/reservations/${l.id}`} className="block">
        <p className="font-medium">{l.client}</p>
        <p className="text-xs text-muted-foreground">
          {l.logement} · {LIBELLE_CANAL[normaliseCanal(l.canal)]} · départ le {format(l.depart, "d MMM", { locale: fr })}
        </p>
      </Link>
      <dl className="mt-2 space-y-1 text-sm">
        {COLONNES.map((c) => (l.detail[c.cle] !== 0 || c.cle === "location" ? <div key={c.cle}>{ligne(c.titre, l.detail[c.cle])}</div> : null))}
        {l.detail.autresExtras ? ligne("Autres extras", l.detail.autresExtras) : null}
        {l.detail.taxes ? ligne("Taxe de séjour", l.detail.taxes) : null}
        {ligne("Total", totalDetail(l.detail), true)}
        {ligne("Encaissé", l.ventilation.encaisse)}
        {l.ventilation.reste > 0.009 ? ligne("Reste", l.ventilation.reste) : null}
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">Réglé par</dt>
          <dd className="min-w-0 text-right">{regleParTexte(l)}</dd>
        </div>
      </dl>
      {l.detail.source === "note" ? <p className="mt-2 text-xs text-muted-foreground">Détail lu dans la note de la réservation.</p> : null}
      {l.detail.source === "non_detaille" ? <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">Non détaillé : loyer total compté en location.</p> : null}
    </li>
  );
}
