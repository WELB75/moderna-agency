"use client";

import { Check, Loader2, Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "@/components/app/link";
import { LigneDepenseReleve, PaiementsRecus, Plateforme, dirhams } from "@/components/app/releve-detail";
import { reglerDepenseReleve, rouvrirRecette, validerRecette, type Resultat } from "@/lib/actions/releves";
import { nomCaissePerso } from "@/lib/caisses-perso";
import { DEVISES_RELEVE, arrondir, lireMontant, loyerNet, type Encaisseur, type LigneDepense, type LigneRecette } from "@/lib/releve";

const champ = "h-10 min-w-0 rounded-lg border bg-background px-2 text-base md:h-9 md:text-sm";
const bouton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted disabled:opacity-50";
const NOM_DEVISE: Record<string, string> = { MAD: "MAD", EUR: "€", USD: "$", GBP: "£" };

function useAction() {
  const [enCours, demarrer] = useTransition();
  const lancer = (action: () => Promise<Resultat>, succes: string) =>
    demarrer(async () => {
      try {
        const r = await action();
        if (r.ok) toast.success(succes);
        else toast.error(r.message);
      } catch {
        toast.error("L'enregistrement a échoué. Vérifie ta connexion puis réessaie.");
      }
    });
  return { enCours, lancer };
}

type Saisie = { par: Encaisseur; montant: string; devise: string; moyen: "virement" | "especes" };
type Cas = Encaisseur | "deux";

// « Qui a reçu ce loyer ? » : propriétaire, Moderna ou les deux, chaque paiement avec son montant, sa
// devise et son moyen. Le total en dirhams se met à jour pendant la saisie.
export function RecetteSaisie({ r, note, taux }: { r: LigneRecette; note?: string; taux: Record<string, number> }) {
  const { enCours, lancer } = useAction();
  const inconnue = r.commission === null;
  const [cas, setCas] = useState<Cas>(new Set(r.paiements.map((p) => p.par)).size > 1 ? "deux" : (r.paiements[0]?.par ?? "proprietaire"));
  const [lignes, setLignes] = useState<Saisie[]>(r.paiements.map((p) => ({ par: p.par, montant: inconnue || r.loyer <= 0 ? "" : String(p.montant), devise: p.devise, moyen: p.moyen })));
  const [commission, setCommission] = useState(r.commission === null ? "" : String(r.commission));
  const plateforme = r.plateforme === "Airbnb" || r.plateforme === "Booking";

  if (r.valideLe) {
    return (
      <div className="space-y-1 rounded-lg bg-muted/50 p-3">
        <EnTete r={r} />
        <PaiementsRecus paiements={r.paiements} />
        <div className="flex items-center justify-between gap-2 pt-1">
          <p className="flex items-center gap-1 text-xs text-emerald-700">
            <Check className="h-3.5 w-3.5 shrink-0" />
            Validé{r.validePar ? ` par ${r.validePar}` : ""} le {new Date(r.valideLe).toLocaleDateString("fr-FR", { timeZone: "Africa/Casablanca" })}
          </p>
          <button type="button" className={bouton} disabled={enCours} onClick={() => lancer(() => rouvrirRecette(r.reservationId), "Tu peux corriger cette recette.")}>
            Modifier
          </button>
        </div>
      </div>
    );
  }

  const net = loyerNet({ loyer: r.loyer, commission: lireMontant(commission) });
  const attendu = arrondir(net * (taux[r.devise] ?? taux.EUR));
  const recu = arrondir(lignes.reduce((s, l) => s + (lireMontant(l.montant) ?? 0) * taux[l.devise], 0));
  const ecart = arrondir(recu - attendu);

  const modifier = (i: number, m: Partial<Saisie>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...m } : l)));
  function choisirCas(c: Cas) {
    setCas(c);
    if (c === "deux") {
      const autre: Encaisseur = lignes[0].par === "moderna" ? "proprietaire" : "moderna";
      setLignes([...lignes.map((l) => ({ ...l, montant: "" })), { par: autre, montant: "", devise: "MAD", moyen: "especes" }]);
    } else if (cas === "deux") setLignes([{ par: c, montant: net > 0 ? String(net) : "", devise: r.devise, moyen: "virement" }]);
    else setLignes((ls) => ls.map((l) => ({ ...l, par: c })));
  }
  // La commission change le loyer attendu : un paiement unique resté à l'ancien montant attendu suit.
  function changerCommission(v: string) {
    const nouveau = loyerNet({ loyer: r.loyer, commission: lireMontant(v) });
    setCommission(v);
    if (lireMontant(v) !== null && lignes.length === 1 && lignes[0].devise === r.devise && (lignes[0].montant === "" || lireMontant(lignes[0].montant) === net)) modifier(0, { montant: String(nouveau) });
  }

  return (
    <form
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        lancer(() => validerRecette({ reservationId: r.reservationId, commission: plateforme ? commission : null, paiements: lignes }), "Recette validée.");
      }}
    >
      <EnTete r={r} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-xs text-muted-foreground">
          Reçu par
          <select value={cas} onChange={(e) => choisirCas(e.target.value as Cas)} className={`${champ} text-foreground`}>
            <option value="proprietaire">Propriétaire</option>
            <option value="moderna">Moderna Agency</option>
            <option value="deux">Les deux</option>
          </select>
        </label>
        {plateforme ? (
          <label className="flex min-w-36 flex-1 flex-col gap-1 text-xs text-muted-foreground">
            Commission {r.plateforme} ({NOM_DEVISE[r.devise] ?? r.devise})
            <input value={commission} onChange={(e) => changerCommission(e.target.value)} inputMode="decimal" className={`${champ} text-foreground`} />
          </label>
        ) : null}
      </div>
      {lignes.map((l, i) => (
        <div key={i} className="space-y-1">
          {cas === "deux" ? (
            <select value={l.par} onChange={(e) => modifier(i, { par: e.target.value as Encaisseur })} className={`${champ} w-full font-medium`} aria-label={`Paiement ${i + 1} : reçu par`}>
              <option value="proprietaire">Part du propriétaire</option>
              <option value="moderna">Part de Moderna Agency</option>
            </select>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <input value={l.montant} onChange={(e) => modifier(i, { montant: e.target.value })} inputMode="decimal" placeholder="Montant reçu" className={`${champ} w-full sm:w-0 sm:flex-1`} aria-label={`Paiement ${i + 1} : montant reçu`} />
            <select value={l.devise} onChange={(e) => modifier(i, { devise: e.target.value })} className={`${champ} flex-1 sm:flex-none`} aria-label={`Paiement ${i + 1} : devise`}>
              {DEVISES_RELEVE.map((d) => (
                <option key={d} value={d}>{NOM_DEVISE[d]}</option>
              ))}
            </select>
            <select value={l.moyen} onChange={(e) => modifier(i, { moyen: e.target.value as Saisie["moyen"] })} className={`${champ} flex-1 sm:flex-none`} aria-label={`Paiement ${i + 1} : moyen`}>
              <option value="virement">Virement</option>
              <option value="especes">Espèces</option>
            </select>
            {lignes.length > (cas === "deux" ? 2 : 1) ? (
              <button type="button" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))} className="shrink-0 p-1 text-muted-foreground hover:text-foreground" aria-label={`Retirer le paiement ${i + 1}`}>
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      ))}
      {inconnue ? <p className="text-xs text-amber-700">Commission de la plateforme non transmise : à saisir.</p> : null}
      {r.loyer <= 0 ? <p className="text-xs text-amber-700">Loyer non renseigné sur la réservation : saisis le montant reçu.</p> : null}
      {note ? <p className="line-clamp-3 text-xs text-muted-foreground">Note : {note}</p> : null}
      <p className="text-sm tabular-nums">
        Reçu : <span className="font-semibold">{dirhams(recu)}</span>
        {attendu > 0 && Math.abs(ecart) >= 1 ? <span className="text-amber-700"> · {ecart < 0 ? "il manque" : "en trop :"} {dirhams(Math.abs(ecart))} sur {dirhams(attendu)} attendus</span> : null}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={bouton} disabled={lignes.length >= 10} onClick={() => setLignes((ls) => [...ls, { par: cas === "deux" ? "moderna" : cas, montant: "", devise: "MAD", moyen: "especes" }])}>
          <Plus className="h-3.5 w-3.5" />
          Autre paiement
        </button>
        <button type="submit" disabled={enCours} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground disabled:opacity-50">
          {enCours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Valider
        </button>
      </div>
    </form>
  );
}

function EnTete({ r }: { r: LigneRecette }) {
  return (
    <p className="text-sm">
      <Link href={`/reservations/${r.reservationId}`} className="font-medium hover:underline">{r.nom}</Link>{" "}
      <span className="text-xs text-muted-foreground"><Plateforme nom={r.plateforme} /></span>
    </p>
  );
}

// Une dépense du mois, avec sa caisse et son justificatif. « Corriger » : changer sa date (donc son
// mois) ou la facturer / ne pas la facturer au propriétaire.
export function DepenseSaisie({ d, facturee }: { d: LigneDepense; facturee: boolean }) {
  const { enCours, lancer } = useAction();
  const [date, setDate] = useState(d.date);
  return (
    <div>
      <LigneDepenseReleve
        d={d}
        detail={
          <>
            {" "}· caisse {d.caisse === "societe" ? "société" : nomCaissePerso(d.caisse)}
            {d.photos.length === 0 ? <span className="text-amber-700"> · sans justificatif</span> : null}
            {d.photos.map((url, i) => (
              <span key={url}>
                {" · "}
                <a href={url} target="_blank" rel="noreferrer" className="underline">justificatif{d.photos.length > 1 ? ` ${i + 1}` : ""}</a>
              </span>
            ))}
          </>
        }
      />
      <details className="text-xs">
        <summary className="inline-block cursor-pointer py-1 text-muted-foreground underline underline-offset-2">Corriger</summary>
        <div className="flex flex-wrap items-center gap-2 pb-2 pt-1">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={champ} aria-label={`Date de la dépense ${d.libelle}`} />
          <button type="button" className={bouton} disabled={enCours || !date || date === d.date} onClick={() => lancer(() => reglerDepenseReleve(d.id, { date }), "Date corrigée.")}>
            Changer la date
          </button>
          <button type="button" className={bouton} disabled={enCours} onClick={() => lancer(() => reglerDepenseReleve(d.id, { facturee: !facturee }), facturee ? "Dépense retirée du relevé." : "Dépense ajoutée au relevé.")}>
            {facturee ? "Ne pas facturer" : "Facturer au propriétaire"}
          </button>
        </div>
      </details>
    </div>
  );
}
