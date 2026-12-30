import { ComptaOnglets } from "@/components/app/compta-onglets";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/app/link";
import { Balance, DetailReleve, LoyersNets, Partie, SousTitre, TotalDepenses, TotauxRecettes, aRegler, dirhams, nomMois, phraseBalance } from "@/components/app/releve-detail";
import { AjoutDepense, DepenseSaisie, RecetteSaisie, TauxSaisie } from "@/components/app/releve-saisie";
import { annulerReglementReleve, annulerValidationReleve, reglerReleve, validerReleve } from "@/lib/actions/releves";
import { PREMIER_MOIS_RELEVE, decalerMois, hebergementsSansReleve, moisParDefaut, moisTermine, moisValide, relevesDuMois, tauxDirhams, tauxDuMois, type ReleveVilla } from "@/lib/releve-db";

const bouton = "rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted";
const boutonPlein = "rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground";
const champ = "h-8 rounded-md border bg-background px-2 text-xs";

function aValider(v: ReleveVilla): number {
  return v.cloture || v.releve.version !== 2 ? 0 : v.releve.recettes.filter((r) => !r.valideLe).length;
}

// Relevé en préparation, dans l'ordre du cahier des charges : Recettes, Dépenses, Balance.
function Preparation({ v, mois, taux }: { v: ReleveVilla; mois: string; taux: Record<string, number> }) {
  if (v.releve.version !== 2) return null;
  const { recettes, depenses } = v.releve;
  return (
    <div className="space-y-3">
      <Partie titre="Recettes">
        {recettes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun séjour ce mois-ci.</p>
        ) : (
          <>
            <LoyersNets recettes={recettes} />
            <SousTitre>Qui a reçu chaque loyer ?</SousTitre>
            {recettes.map((r) => (
              <RecetteSaisie key={`${r.reservationId}-${r.valideLe ?? "ouverte"}-${taux.EUR}`} r={r} note={v.notes[r.reservationId]} taux={taux} />
            ))}
            <SousTitre>Résumé{aValider(v) > 0 ? " (provisoire tant que tout n'est pas validé)" : ""}</SousTitre>
          </>
        )}
        <TotauxRecettes releve={v.releve} />
      </Partie>
      <Partie titre="Dépenses">
        {depenses.length === 0 ? <p className="text-sm text-muted-foreground">Aucune dépense à facturer ce mois-ci.</p> : depenses.map((d) => <DepenseSaisie key={`${d.id}-${d.date}`} d={d} facturee />)}
        <AjoutDepense villaId={v.villaId} mois={mois} />
        <TotalDepenses releve={v.releve} />
        {v.nonFacturees.length > 0 ? (
          <details>
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Non facturées au propriétaire ({v.nonFacturees.length})</summary>
            <div className="space-y-2 pt-2">
              {v.nonFacturees.map((d) => (
                <DepenseSaisie key={`${d.id}-${d.date}`} d={d} facturee={false} />
              ))}
            </div>
          </details>
        ) : null}
      </Partie>
      <Balance releve={v.releve} />
    </div>
  );
}

function Carte({ v, mois, taux }: { v: ReleveVilla; mois: string; taux: Record<string, number> }) {
  const s = aRegler(v.releve);
  const n = aValider(v);
  const sejours = v.releve.version === 2 ? v.releve.recettes.length : v.releve.loyers.length;
  const cible = (
    <>
      <input type="hidden" name="villaId" value={v.villaId} />
      <input type="hidden" name="mois" value={mois} />
    </>
  );
  return (
    <details className="rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{v.villa}</p>
          <p className="truncate text-xs text-muted-foreground">
            {v.proprietaire || "Propriétaire non renseigné"} · {sejours} séjour{sejours > 1 ? "s" : ""}
            {n > 0 ? <span className="text-amber-700"> · {n} à valider</span> : null}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-sm font-semibold tabular-nums ${s.montant > 0 ? "text-emerald-700" : s.montant < 0 ? "text-amber-700" : "text-muted-foreground"}`}>{s.texte}</p>
          <p className="text-xs text-muted-foreground">
            {s.montant > 0 ? "À verser" : s.montant < 0 ? "Doit à Moderna" : "Rien à régler"}
            {v.cloture ? (v.cloture.regleLe ? " · réglé" : " · validé") : ""}
          </p>
        </div>
      </summary>
      <div className="space-y-3 border-t p-3">
        {v.cloture && v.nouveauCalcul ? (
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-amber-700">
            Validé avec l&apos;ancien calcul. Avec les règles actuelles : {phraseBalance(v.nouveauCalcul)}. Pour les appliquer, {v.cloture.regleLe ? "annule le règlement puis clique" : "clique"} sur « Modifier », vérifie les recettes et valide de nouveau.
          </p>
        ) : null}
        {v.cloture ? <DetailReleve releve={v.releve} /> : <Preparation v={v} mois={mois} taux={taux} />}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
          {!v.cloture ? (
            moisTermine(mois) && n > 0 ? (
              <p className="text-xs text-amber-700">Encore {n} recette{n > 1 ? "s" : ""} à valider avant de valider le relevé.</p>
            ) : moisTermine(mois) ? (
              <form action={validerReleve}>
                {cible}
                <button type="submit" className={boutonPlein}>Valider le relevé</button>
              </form>
            ) : (
              <p className="text-xs text-muted-foreground">Validable à partir du 1er {nomMois(decalerMois(mois, 1)).toLowerCase()}.</p>
            )
          ) : v.cloture.regleLe ? (
            <form action={annulerReglementReleve} className="flex items-center gap-2">
              {cible}
              <span className="text-xs text-muted-foreground">Réglé {v.cloture.regleMoyen === "especes" ? "en espèces" : "par virement"}</span>
              <button type="submit" className={bouton}>Annuler le règlement</button>
            </form>
          ) : (
            <>
              <form action={annulerValidationReleve}>
                {cible}
                <button type="submit" className={bouton}>Modifier</button>
              </form>
              <form action={reglerReleve} className="flex items-center gap-2">
                {cible}
                <select name="moyen" className={champ} aria-label="Moyen">
                  <option value="virement">Virement</option>
                  <option value="especes">Espèces</option>
                </select>
                <button type="submit" className={boutonPlein}>Marquer réglé</button>
              </form>
            </>
          )}
        </div>
      </div>
    </details>
  );
}

export default async function RelevesPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const { mois: demande } = await searchParams;
  const mois = moisValide(demande) ? demande : moisParDefaut();
  const reference = await tauxDuMois(mois);
  const [releves, taux] = await Promise.all([relevesDuMois(mois), tauxDirhams(reference)]);
  const autres = await hebergementsSansReleve(releves.map((r) => r.villaId));
  const aVerser = releves.reduce((s, v) => s + Math.max(0, aRegler(v.releve).mad), 0);
  const aRecevoir = releves.reduce((s, v) => s + Math.max(0, -aRegler(v.releve).mad), 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ComptaOnglets actif="/proprietaires/releves" />
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Relevés propriétaires</h1>
        <p className="text-sm text-muted-foreground">Le propriétaire ne voit un mois qu&apos;une fois validé.</p>
      </div>
      <div className="flex items-center justify-between gap-2">
        {mois > PREMIER_MOIS_RELEVE ? (
          <Link href={`/proprietaires/releves?mois=${decalerMois(mois, -1)}`} className={bouton} aria-label="Mois précédent">
            <ChevronLeft className="h-4 w-4" />
          </Link>
        ) : (
          <span className="w-10" />
        )}
        <p className="text-sm font-semibold">{nomMois(mois)}</p>
        <Link href={`/proprietaires/releves?mois=${decalerMois(mois, 1)}`} className={bouton} aria-label="Mois suivant">
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
      <TauxSaisie key={`${mois}-${reference?.eur}-${reference?.usd}`} mois={mois} taux={{ eur: taux.EUR, usd: taux.USD }} saisi={reference !== null} par={reference?.par ?? null} />
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border bg-card px-3 py-2">
          <p className="text-xs text-muted-foreground">À verser</p>
          <p className="text-lg font-semibold tabular-nums">{dirhams(Math.round(aVerser * 100) / 100)}</p>
        </div>
        <div className="rounded-xl border bg-card px-3 py-2">
          <p className="text-xs text-muted-foreground">À recevoir</p>
          <p className="text-lg font-semibold tabular-nums">{dirhams(Math.round(aRecevoir * 100) / 100)}</p>
        </div>
      </div>
      {releves.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun séjour ni dépense ce mois-ci.</p>
      ) : (
        <div className="space-y-2">
          {releves.map((v) => (
            <Carte key={`${v.villaId}-${mois}`} v={v} mois={mois} taux={taux} />
          ))}
        </div>
      )}
      {autres.length > 0 ? <AjoutDepense key={mois} mois={mois} choix={autres} /> : null}
    </div>
  );
}
