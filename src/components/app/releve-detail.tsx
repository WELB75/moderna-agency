import type { ReactNode } from "react";
import { PlatformIcon, platformFromCanal } from "@/components/app/platform-badge";
import { CATEGORIE_LABELS } from "@/lib/caisse-labels";
import { loyerNet, netInconnu, recetteAffichee, recetteMad, type LigneDepense, type LigneRecette, type Paiement, type Releve, type ReleveEuros } from "@/lib/releve";

const SYMBOLES: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };
export const enDevise = (n: number, devise: string) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} ${SYMBOLES[devise] ?? devise}`;
export const dirhams = (n: number) => enDevise(n, "MAD");
const euros = (n: number) => enDevise(n, "EUR");
export const jourCourt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const nomMois = (mois: string) => {
  const s = new Date(`${mois}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const NOM_ENCAISSEUR = { moderna: "Moderna Agency", proprietaire: "Propriétaire" } as const;
export const NOM_MOYEN = { virement: "virement", especes: "espèces" } as const;

// Résultat à régler, le même pour les deux formats de relevé.
export function aRegler(r: Releve | ReleveEuros): { montant: number; mad: number; texte: string } {
  if (r.version === 2) return { montant: r.balance, mad: r.balance, texte: dirhams(Math.abs(r.balance)) };
  return { montant: r.solde, mad: r.solde * 11, texte: euros(Math.abs(r.solde)) };
}

const moins = (n: number) => (n === 0 ? dirhams(0) : `− ${dirhams(n)}`);

function Ligne({ libelle, valeur, fort }: { libelle: ReactNode; valeur: string; fort?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${fort ? "font-semibold" : ""}`}>
      <span className="min-w-0">{libelle}</span>
      <span className="shrink-0 whitespace-nowrap tabular-nums">{valeur}</span>
    </div>
  );
}

export function Partie({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border p-3">
      <h3 className="text-base font-semibold">{titre}</h3>
      {children}
    </section>
  );
}

export function SousTitre({ children }: { children: ReactNode }) {
  return <h4 className="text-xs font-semibold text-muted-foreground">{children}</h4>;
}

export function Plateforme({ nom }: { nom: string }) {
  const cle = platformFromCanal(nom);
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {cle ? <PlatformIcon platform={cle} className="h-3 w-3" /> : null}
      {nom}
    </span>
  );
}

// 1re partie des recettes : client, dates, plateforme, loyer net dans la devise de facturation.
export function LoyersNets({ recettes }: { recettes: LigneRecette[] }) {
  const parDevise = new Map<string, number>();
  for (const r of recettes) {
    const { montant, devise } = recetteAffichee(r);
    parDevise.set(devise, (parDevise.get(devise) ?? 0) + montant);
  }
  return (
    <div className="space-y-2 text-sm">
      {recettes.map((r) => {
        const { montant, devise } = recetteAffichee(r);
        const corrigee = r.recu && !netInconnu(r) && Math.abs(recetteMad(r) - (r.attenduMad ?? r.netMad)) >= 1;
        return (
          <div key={r.reservationId} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="break-words">{r.nom}</p>
              <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                <span className="whitespace-nowrap">
                  {jourCourt(r.arrivee)} → {jourCourt(r.depart)}
                </span>
                <Plateforme nom={r.plateforme} />
                {r.commission === null ? <span className="text-amber-700">commission inconnue</span> : null}
                {r.menageInclus && r.menage ? <span>dont ménage {enDevise(r.menage, r.devise)}</span> : null}
                {corrigee ? <span>prévu : {enDevise(r.attendu ?? r.net, r.devise)}</span> : null}
              </p>
            </div>
            <div className="shrink-0 whitespace-nowrap text-right tabular-nums">
              <p>{enDevise(montant, devise)}</p>
              {devise !== "MAD" ? <p className="text-xs text-muted-foreground">{dirhams(recetteMad(r))}</p> : null}
            </div>
          </div>
        );
      })}
      <div className="border-t pt-2">
        <Ligne libelle={recettes.some((r) => r.attendu !== undefined) ? "Montants versés, après commission des plateformes" : "Loyers net hors ménage et commission des plateformes"} valeur={[...parDevise].map(([d, n]) => enDevise(Math.round(n * 100) / 100, d)).join(" + ")} fort />
      </div>
    </div>
  );
}

export function PaiementsRecus({ paiements }: { paiements: Paiement[] }) {
  return (
    <div className="space-y-0.5 text-sm">
      {paiements.map((p, i) => (
        <Ligne key={i} libelle={<>{NOM_ENCAISSEUR[p.par]} <span className="text-muted-foreground">· {p.devise === "MAD" ? "" : `${enDevise(p.montant, p.devise)} en `}{NOM_MOYEN[p.moyen]}</span></>} valeur={dirhams(p.mad)} />
      ))}
    </div>
  );
}

// 3e partie des recettes.
export function TotauxRecettes({ releve }: { releve: Releve }) {
  return (
    <div className="space-y-1 text-sm">
      <Ligne libelle="Total recettes" valeur={dirhams(releve.totalRecettes)} fort />
      <Ligne libelle="Reçu par Moderna Agency" valeur={dirhams(releve.recuModerna)} />
      <Ligne libelle="Reçu par le propriétaire" valeur={dirhams(releve.recuProprietaire)} />
    </div>
  );
}

export const nomCategorie = (c: string) => (c === "personnel" ? "Paiement du personnel" : (CATEGORIE_LABELS[c] ?? c));

export function LigneDepenseReleve({ d, detail }: { d: LigneDepense; detail?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className="break-words">{d.libelle}</p>
        <p className="text-xs text-muted-foreground">
          {jourCourt(d.date)} · {nomCategorie(d.categorie)}
          {detail}
        </p>
      </div>
      <p className="shrink-0 whitespace-nowrap tabular-nums">{dirhams(d.mad)}</p>
    </div>
  );
}

export function TotalDepenses({ releve }: { releve: Releve }) {
  return (
    <div className="border-t pt-2 text-sm">
      <Ligne libelle="Total dépenses" valeur={dirhams(releve.totalDepenses)} fort />
    </div>
  );
}

export function phraseBalance(releve: Releve): string {
  const montant = dirhams(Math.abs(releve.balance));
  return releve.balance === 0 ? "rien à régler" : releve.balance > 0 ? `Moderna Agency doit verser ${montant} au propriétaire` : `le propriétaire doit verser ${montant} à Moderna Agency`;
}

export function Balance({ releve, pourProprietaire }: { releve: Releve; pourProprietaire?: boolean }) {
  const b = releve.balance;
  // Relevés validés avant le 2026-12-31 : le ménage n'était pas dans les recettes.
  const nouveau = (releve.regles ?? 0) >= 2;
  const menages = Math.round(releve.depenses.reduce((t, d) => t + (d.menageDe ? d.mad : 0), 0) * 100) / 100;
  const montant = dirhams(Math.abs(b));
  const phrase =
    b === 0
      ? "Rien à régler"
      : b > 0
        ? pourProprietaire ? `Moderna Agency vous verse ${montant}` : `Moderna Agency doit verser ${montant} au propriétaire`
        : pourProprietaire ? `Vous devez verser ${montant} à Moderna Agency` : `Le propriétaire doit verser ${montant} à Moderna Agency`;
  return (
    <Partie titre="Balance">
      <div className="space-y-1 text-sm">
        <Ligne libelle="Total recettes" valeur={dirhams(releve.totalRecettes)} />
        <Ligne libelle={nouveau && menages > 0 ? "Frais de gestion (20 % hors ménage)" : "Frais de gestion (20 %)"} valeur={moins(releve.gestion)} />
        <Ligne libelle="Total dépenses" valeur={moins(releve.totalDepenses)} />
        <Ligne libelle="Recettes encaissées par le propriétaire" valeur={moins(releve.recuProprietaire)} />
        {releve.dejaVerse > 0 ? <Ligne libelle="Déjà versé au propriétaire" valeur={moins(releve.dejaVerse)} /> : null}
        <div className="border-t pt-2">
          <Ligne libelle="Balance" valeur={b < 0 ? `− ${montant}` : montant} fort />
        </div>
      </div>
      <p className={`rounded-md bg-muted px-3 py-2 text-sm font-semibold ${b > 0 ? "text-emerald-700" : b < 0 ? "text-amber-700" : ""}`}>{phrase}</p>
      <div className="space-y-1 text-sm">
        <SousTitre>{pourProprietaire ? "Calcul de votre gain" : "Calcul du gain du propriétaire"}</SousTitre>
        <Ligne libelle="Total recettes" valeur={dirhams(releve.totalRecettes)} />
        {menages > 0 && !nouveau ? <Ligne libelle="Frais de ménage reçus via les plateformes" valeur={`+ ${dirhams(menages)}`} /> : null}
        <Ligne libelle={nouveau && menages > 0 ? "Frais de gestion (20 % hors ménage)" : "Frais de gestion (20 %)"} valeur={moins(releve.gestion)} />
        <Ligne libelle={menages > 0 ? "Total dépenses, ménage compris" : "Total dépenses"} valeur={moins(releve.totalDepenses)} />
        <div className="border-t pt-2">
          <Ligne libelle={pourProprietaire ? "Votre gain ce mois-ci" : "Gain du propriétaire ce mois-ci"} valeur={releve.gain < 0 ? `− ${dirhams(-releve.gain)}` : dirhams(releve.gain)} fort />
        </div>
      </div>
    </Partie>
  );
}

// Relevé en lecture seule : mois validé (équipe) et espace propriétaire.
export function DetailReleve({ releve, pourProprietaire }: { releve: Releve | ReleveEuros; pourProprietaire?: boolean }) {
  if (releve.version !== 2) return <DetailEuros releve={releve} />;
  return (
    <div className="space-y-3">
      <Partie titre="Recettes">
        <LoyersNets recettes={releve.recettes} />
        {releve.recettes.length > 0 ? (
          <>
            <SousTitre>Qui a reçu chaque loyer</SousTitre>
            {releve.recettes.map((r) => (
              <div key={r.reservationId}>
                <p className="text-sm font-medium">{r.nom}</p>
                <PaiementsRecus paiements={r.paiements} />
              </div>
            ))}
            <SousTitre>Résumé</SousTitre>
          </>
        ) : null}
        <TotauxRecettes releve={releve} />
      </Partie>
      <Partie titre="Dépenses">
        {releve.depenses.length === 0 ? <p className="text-sm text-muted-foreground">Aucune dépense ce mois-ci.</p> : releve.depenses.map((d) => <LigneDepenseReleve key={d.id} d={d} />)}
        <TotalDepenses releve={releve} />
      </Partie>
      <Balance releve={releve} pourProprietaire={pourProprietaire} />
    </div>
  );
}

// Mois validés avant le passage en dirhams : inchangés.
function DetailEuros({ releve }: { releve: ReleveEuros }) {
  return (
    <div className="space-y-1 text-sm">
      {releve.loyers.map((l) => (
        <Ligne key={l.reservationId} libelle={`${l.nom} · ${jourCourt(l.arrivee)} → ${jourCourt(l.depart)}`} valeur={euros(loyerNet(l))} />
      ))}
      <Ligne libelle="Loyers nets de commission" valeur={euros(releve.totalLoyers)} fort />
      <div className="border-t pt-1" />
      <Ligne libelle="Reçu par Moderna" valeur={euros(releve.recuModerna)} />
      <Ligne libelle="Gestion 20 %" valeur={`− ${euros(releve.gestion)}`} />
      {releve.depenses.map((d) => (
        <Ligne key={d.id} libelle={`${d.libelle} · ${jourCourt(d.date)}`} valeur={`− ${euros(d.montant)}`} />
      ))}
      {releve.dejaVerse > 0 ? <Ligne libelle="Déjà versé" valeur={`− ${euros(releve.dejaVerse)}`} /> : null}
    </div>
  );
}
