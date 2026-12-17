import Link from "@/components/app/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ExternalLink } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BandeauChiffres } from "@/components/app/dashboard-ui";
import { CopyLinkButton } from "@/components/app/copy-link-button";
import { SecuriteLogements, SecuriteWhatsAppButton } from "@/components/app/securite-logements";
import { dernierEnvoiParAgent } from "@/lib/securite-envois-util";
import { getSecuriteOverview, type SecuriteLogementResume } from "@/lib/security-data";
import { getSuiviSecurite, type DomaineSuiviSecurite } from "@/lib/securite-agents";
import { ficheACompleter } from "@/lib/securite-fiche";
import { nowInMorocco } from "@/lib/now";
import { cn } from "@/lib/utils";

// Sécurité — nouvelle version : tous les logements intégrés (Beds24) des domaines suivis, plus
// seulement les villas de Moderna II. Villa Kamel et les autres logements retirés n'y figurent
// plus (voir logementEstIntegre). Un onglet et un lien par domaine : chaque domaine a ses propres
// agents de sécurité, on ne mélange jamais deux domaines sur un même lien.
export default async function SecuritePage() {
  const now = nowInMorocco();
  const [domaines, suivi] = await Promise.all([getSecuriteOverview(), getSuiviSecurite(now)]);
  const tous = domaines.flatMap((d) => d.logements);

  const sejourDuJour = (l: SecuriteLogementResume) =>
    l.statut === "arrivee" || l.statut === "occupe" || l.statut === "depart";
  const arrivees = tous.filter((l) => l.statut === "arrivee").length;
  const occupes = tous.filter(sejourDuJour).length;
  const aCompleter = tous.filter((l) => ficheACompleter(l.sejour)).length;
  const personnesEnregistrees = tous
    .filter(sejourDuJour)
    .reduce((s, l) => s + (l.sejour?.personnesEnregistrees ?? 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Sécurité</h1>
        <p className="text-sm text-muted-foreground">
          {format(now, "EEEE d MMMM yyyy", { locale: fr })} — qui arrive, qui est sur place et où en sont les fiches
          police. Un lien par domaine à envoyer à son agent de sécurité : ne jamais mélanger les domaines.
        </p>
      </div>

      <BandeauChiffres
        items={[
          { label: "Arrivées aujourd'hui", valeur: arrivees },
          { label: "Logements occupés", valeur: `${occupes}/${tous.length}` },
          { label: "Fiches police à compléter", valeur: aCompleter, ton: aCompleter > 0 ? "urgent" : undefined },
          { label: "Personnes enregistrées", valeur: personnesEnregistrees },
        ]}
      />

      {domaines.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun domaine pour l&apos;instant.</p>
      ) : (
        <Tabs defaultValue={domaines[0].id}>
          <TabsList className="w-full flex-nowrap justify-start overflow-x-auto">
            {domaines.map((d) => {
              const alertes = d.logements.filter((l) => ficheACompleter(l.sejour)).length;
              return (
                <TabsTrigger
                  key={d.id}
                  value={d.id}
                  className="shrink-0 gap-2"
                >
                  {d.nom}
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">{d.logements.length}</span>
                  {alertes > 0 ? (
                    <span className="h-2 w-2 rounded-full bg-red-500" aria-label={`${alertes} fiche(s) à compléter`} />
                  ) : null}
                </TabsTrigger>
              );
            })}
          </TabsList>

          {domaines.map((d) => {
            const nbVillas = d.logements.filter((l) => l.type === "villa").length;
            const nbApparts = d.logements.length - nbVillas;
            return (
              <TabsContent key={d.id} value={d.id} className="space-y-4 pt-2">
                <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">Liens pour la sécurité de {d.nom}</p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          nbVillas ? `${nbVillas} villa${nbVillas > 1 ? "s" : ""}` : null,
                          nbApparts ? `${nbApparts} appartement${nbApparts > 1 ? "s" : ""}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Aucun logement"}{" "}
                        — liens toujours à jour, sans connexion.
                      </p>
                    </div>
                    <Link
                      href={`/securite/domaine/${d.id}`}
                      target="_blank"
                      className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline md:min-h-0"
                    >
                      Voir comme la sécurité
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <CopyLinkButton
                      path={`/securite/domaine/${d.id}`}
                      label="Copier le lien général"
                      successMessage={`Lien copié — envoie-le une fois à la sécurité de ${d.nom}.`}
                    />
                    <CopyLinkButton
                      path={`/securite/domaine/${d.id}?jour=1`}
                      label="Copier le lien du jour"
                      successMessage={`Lien copié — n'affiche que les arrivées du jour pour ${d.nom}.`}
                    />
                    {d.securitePhone ? (
                      <SecuriteWhatsAppButton securitePhone={d.securitePhone} domaineId={d.id} domaineNom={d.nom} />
                    ) : null}
                  </div>
                </div>

                <ResumeEnvois suivi={suivi.find((s) => s.id === d.id)} />

                {d.logements.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun logement pour ce domaine.</p>
                ) : (
                  <SecuriteLogements logements={d.logements} />
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </div>
  );
}

// Résumé des envois WhatsApp à la sécurité du domaine, vers la page de suivi (barres, conversations).
function ResumeEnvois({ suivi }: { suivi: DomaineSuiviSecurite | undefined }) {
  if (!suivi) return null;
  const prochains = suivi.dossiers.filter((x) => x.aVenir);
  const aEnvoyer = prochains.filter((x) => x.envois.length === 0).length;
  const lus = prochains.filter((x) => {
    const l = dernierEnvoiParAgent(x, suivi.agents);
    return l.length > 0 && l.every((e) => e.envoi?.statut === "lu");
  }).length;
  const echecs = prochains.filter((x) => dernierEnvoiParAgent(x, suivi.agents).some((e) => e.envoi?.statut === "echec")).length;
  return (
    <Link
      href="/securite/envois"
      className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-primary/40 sm:p-4"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold">Envois à la sécurité</p>
        <p className="text-xs text-muted-foreground">
          {suivi.agents.length} agent{suivi.agents.length > 1 ? "s" : ""} · {prochains.length} arrivée{prochains.length > 1 ? "s" : ""} à venir
          {aEnvoyer > 0 ? ` · ${aEnvoyer} à envoyer` : ""}
          {lus > 0 ? ` · ${lus} lu${lus > 1 ? "s" : ""}` : ""}
          {echecs > 0 ? ` · ${echecs} échec${echecs > 1 ? "s" : ""}` : ""}
        </p>
      </div>
      <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", aEnvoyer > 0 || echecs > 0 ? "bg-amber-500/10 text-amber-700 dark:text-amber-400" : "bg-primary/10 text-primary")}>
        Suivi →
      </span>
    </Link>
  );
}


