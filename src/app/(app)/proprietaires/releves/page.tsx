import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/app/link";
import { CalculReleve, euros, nomMois } from "@/components/app/releve-detail";
import { annulerReglementReleve, annulerValidationReleve, enregistrerLoyerReleve, reglerReleve, validerReleve } from "@/lib/actions/releves";
import { PREMIER_MOIS_RELEVE, decalerMois, moisParDefaut, moisTermine, moisValide, relevesDuMois, type ReleveVilla } from "@/lib/releve-db";

const bouton = "rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted";
const boutonPlein = "rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground";
const champ = "h-8 rounded-md border bg-background px-2 text-xs";

function sens(solde: number): { libelle: string; montant: string; couleur: string } {
  if (solde > 0) return { libelle: "À verser", montant: euros(solde), couleur: "text-emerald-700" };
  if (solde < 0) return { libelle: "Doit à Moderna", montant: euros(-solde), couleur: "text-amber-700" };
  return { libelle: "Rien à régler", montant: euros(0), couleur: "text-muted-foreground" };
}

function aVerifier(v: ReleveVilla): number {
  return v.releve.loyers.filter((l) => l.commission === null || l.loyer <= 0).length;
}

function Carte({ v, mois }: { v: ReleveVilla; mois: string }) {
  const s = sens(v.releve.solde);
  const n = v.cloture ? 0 : aVerifier(v);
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
            {v.proprietaire || "Propriétaire non renseigné"} · {v.releve.loyers.length} séjour{v.releve.loyers.length > 1 ? "s" : ""}
            {n > 0 ? <span className="text-amber-700"> · {n} à vérifier</span> : null}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-sm font-semibold tabular-nums ${s.couleur}`}>{s.montant}</p>
          <p className="text-xs text-muted-foreground">
            {s.libelle}
            {v.cloture ? (v.cloture.regleLe ? " · réglé" : " · validé") : ""}
          </p>
        </div>
      </summary>
      <div className="space-y-3 border-t p-3">
        <CalculReleve releve={v.releve} />

        {!v.cloture && v.releve.loyers.length > 0 ? (
          <div className="space-y-2 border-t pt-3">
            <p className="text-xs font-semibold">Qui a reçu chaque loyer ?</p>
            {v.releve.loyers.map((l) => (
              <form key={l.reservationId} action={enregistrerLoyerReleve} className="group space-y-1 text-xs">
                <input type="hidden" name="reservationId" value={l.reservationId} />
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/reservations/${l.reservationId}`} className="w-full truncate font-medium hover:underline">
                    {l.nom} <span className="font-normal text-muted-foreground">· {l.canal}</span>
                  </Link>
                  <select name="recuPar" defaultValue={l.recuPar} className={champ} aria-label="Reçu par">
                    <option value="proprietaire">Propriétaire</option>
                    <option value="moderna">Moderna</option>
                    <option value="partage">Les deux</option>
                  </select>
                  <input name="montantModerna" inputMode="decimal" defaultValue={l.recuPar === "partage" ? l.recuModerna : ""} placeholder="€ reçus par Moderna" className={`${champ} hidden w-36 group-has-[option[value=partage]:checked]:block`} />
                  {l.canal === "airbnb" || l.canal === "booking" ? (
                    <input name="commission" inputMode="decimal" defaultValue={l.commission ?? ""} placeholder="commission €" className={`${champ} w-28`} />
                  ) : null}
                  <button type="submit" className={bouton}>Enregistrer</button>
                </div>
                {l.commission === null ? <p className="text-amber-700">Commission de la plateforme non transmise : à saisir.</p> : null}
                {l.loyer <= 0 ? <p className="text-amber-700">Loyer non renseigné sur la réservation.</p> : null}
                {l.note ? <p className="line-clamp-2 text-muted-foreground">Note : {l.note}</p> : null}
              </form>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
          {!v.cloture ? (
            moisTermine(mois) ? (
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
  const releves = await relevesDuMois(mois);
  const aVerser = releves.reduce((s, v) => s + Math.max(0, v.releve.solde), 0);
  const aRecevoir = releves.reduce((s, v) => s + Math.max(0, -v.releve.solde), 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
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
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border bg-card px-3 py-2">
          <p className="text-xs text-muted-foreground">À verser</p>
          <p className="text-lg font-semibold tabular-nums">{euros(Math.round(aVerser * 100) / 100)}</p>
        </div>
        <div className="rounded-xl border bg-card px-3 py-2">
          <p className="text-xs text-muted-foreground">À recevoir</p>
          <p className="text-lg font-semibold tabular-nums">{euros(Math.round(aRecevoir * 100) / 100)}</p>
        </div>
      </div>
      {releves.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun séjour ni dépense ce mois-ci.</p>
      ) : (
        <div className="space-y-2">
          {releves.map((v) => (
            <Carte key={`${v.villaId}-${mois}`} v={v} mois={mois} />
          ))}
        </div>
      )}
    </div>
  );
}
