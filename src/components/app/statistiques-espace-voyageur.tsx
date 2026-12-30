import type { LigneStat, StatsEspaceVoyageur } from "@/lib/sejour-evenements";
import { SERVICE_PAR_CLE } from "@/lib/services-catalogue";
import Link from "@/components/app/link";

// Ce que les voyageurs regardent dans leur espace /sejour/[id] (Kamel, 2026-12-10). Les pourcentages
// sont en « % des voyageurs qui ont ouvert leur espace » : un onglet à 80 % a été vu par 8 voyageurs sur 10.
const ONGLETS: Record<string, string> = { sejour: "Séjour", arrivee: "Arrivée", extras: "Extras", documents: "Documents", contact: "Contact" };
const VOLETS: Record<string, string> = { bagages: "Bagages", cuisine: "Cuisinière" };
const LIENS: Record<string, string> = { whatsapp: "WhatsApp", appel: "Appel", maps: "Google Maps", waze: "Waze", "document-g": "Fiche police", "document-c": "Conditions", "document-dossier": "Dossier", "document-caution": "Caution", autre: "Autre lien" };
const LANGUES: Record<string, string> = { fr: "Français", en: "English", es: "Español", de: "Deutsch", it: "Italiano", pt: "Português" };

function libelle(type: string, cible: string): string {
  if (type === "onglet") return ONGLETS[cible] ?? cible;
  if (type === "volet") return VOLETS[cible] ?? cible;
  if (type === "lien") return LIENS[cible] ?? cible;
  if (type === "langue") return LANGUES[cible] ?? cible;
  return SERVICE_PAR_CLE.get(cible)?.fr ?? cible;
}

function Bloc({ titre, aide, lignes, base }: { titre: string; aide: string; lignes: LigneStat[]; base: number }) {
  const max = Math.max(1, ...lignes.map((l) => l.reservations));
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">{titre}</h3>
      <p className="mb-3 text-xs text-muted-foreground">{aide}</p>
      {lignes.length === 0 ? (
        <p className="text-xs text-muted-foreground">Pas encore de données.</p>
      ) : (
        <ul className="space-y-2.5">
          {lignes.map((l) => (
            <li key={l.cible}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{libelle(l.type, l.cible)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <span className="font-semibold text-foreground">{l.reservations}</span> voy.{base > 0 ? ` · ${Math.min(100, Math.round((l.reservations / base) * 100))} %` : ""} · {l.clics} clic{l.clics > 1 ? "s" : ""}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground/80" style={{ width: `${(l.reservations / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function StatistiquesEspaceVoyageur({ stats, annee, mois, type }: { stats: StatsEspaceVoyageur; annee: number; mois: number; type: string }) {
  const par = (t: string) => stats.lignes.filter((l) => l.type === t);
  const base = stats.voyageursOuverts;
  const href = (j: number) => `/statistiques?annee=${annee}&mois=${mois + 1}&type=${type}&jours=${j}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Espace voyageur : ce qui intéresse les clients</h2>
          <p className="text-sm text-muted-foreground">
            {base} voyageur{base > 1 ? "s" : ""} ont ouvert leur espace sur les {stats.jours} derniers jours. Aucun cookie, rien de personnel : les clics sont rattachés à la réservation.
          </p>
        </div>
        <div className="flex gap-1 text-xs">
          {[30, 90, 365].map((j) => (
            <Link key={j} href={href(j)} className={`rounded-full border px-3 py-1 ${stats.jours === j ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}>
              {j === 365 ? "1 an" : `${j} j`}
            </Link>
          ))}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Bloc titre="Onglets consultés" aide="Voyageurs ayant vu chaque onglet." lignes={par("onglet")} base={base} />
        <Bloc titre="Bagages ou cuisinière" aide="Volet ouvert dans l'onglet Extras." lignes={par("volet")} base={base} />
        <Bloc titre="Services ouverts" aide="Prestations dépliées pour regarder le détail." lignes={par("service")} base={base} />
        <Bloc titre="Demandes envoyées" aide="Ce qui a vraiment été commandé." lignes={par("demande")} base={base} />
        <Bloc titre="Contacts et liens" aide="WhatsApp, itinéraire, documents." lignes={par("lien")} base={base} />
        <Bloc titre="Langues choisies" aide="Langue sélectionnée par le voyageur." lignes={par("langue")} base={base} />
      </div>
    </div>
  );
}
