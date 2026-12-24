import { MousePointerClick } from "lucide-react";
import { CopierLienSejourButton } from "@/components/app/espace-voyageur-button";
import type { PreuveOuverture } from "@/lib/consultations-lien";
import { formatHeureMaroc } from "@/lib/journal-format";

// Preuve que le client a bien ouvert les liens qu'on lui a envoyés (Kamel, 2026-12-06) : date,
// heure, IP, ville et pays de chaque ouverture, lien par lien (espace voyageur, fiche police,
// conditions, caution). Les aperçus automatiques (vignette WhatsApp générée dès que le lien est
// collé dans la conversation) sont affichés à part et jamais comptés comme une ouverture.
export type LienConsulte = { cible: string; libelle: string; preuve: PreuveOuverture };

const lieu = (v: { ville: string | null; region: string | null; pays: string | null }) =>
  [v.ville, v.ville && v.region && v.region !== v.ville ? `(${v.region})` : null, v.pays].filter(Boolean).join(" ") || "Lieu inconnu";

function BlocLien({ libelle, preuve }: LienConsulte) {
  const vraies = preuve.visites.filter((v) => !v.robot);
  const apercus = preuve.visites.filter((v) => v.robot);

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">{libelle}</p>

      {preuve.ouvert ? (
        <>
          <p className="rounded-md bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            Ouvert le {formatHeureMaroc(preuve.premiereOuverture!)}
            {preuve.nbOuvertures > 1 ? ` · ${preuve.nbOuvertures} ouvertures, la dernière le ${formatHeureMaroc(preuve.derniereOuverture!)}` : ""}
          </p>
          <ul className="space-y-1 text-sm">
            {vraies.map((v) => (
              <li key={v.id} className="flex flex-col gap-0.5">
                <span className="font-medium">
                  {formatHeureMaroc(v.premiereVue)}
                  {v.vues > 1 ? ` · ${v.vues} pages vues` : ""}
                </span>
                <span className="text-xs text-muted-foreground">
                  {lieu(v)} · IP {v.ip}
                  {v.appareil ? ` · ${v.appareil}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Jamais ouvert par le client — seulement prévisualisé par la messagerie.
        </p>
      )}

      {apercus.length > 0 ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">
            {apercus.length} aperçu{apercus.length > 1 ? "x" : ""} automatique{apercus.length > 1 ? "s" : ""} (vignette WhatsApp, Gmail…) — pas un clic du
            client
          </summary>
          <ul className="mt-1 space-y-0.5 pl-3">
            {apercus.map((v) => (
              <li key={v.id}>
                {formatHeureMaroc(v.premiereVue)} · {lieu(v)} · IP {v.ip}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

export function PreuveOuvertureCard({ reservationId, liens }: { reservationId: string; liens: LienConsulte[] }) {
  return (
    <div id="ouverture-liens" className="scroll-mt-24 space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <MousePointerClick className="h-4 w-4" />
          Preuve d&apos;ouverture des liens
        </h2>
        <CopierLienSejourButton reservationId={reservationId} label="Copier le lien du séjour" />
      </div>

      {liens.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun lien ouvert pour l&apos;instant.</p>
      ) : (
        <div className="space-y-4">
          {liens.map((l) => (
            <BlocLien key={l.cible} {...l} />
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Enregistré à chaque ouverture d&apos;un lien envoyé au client (espace voyageur, fiche police, conditions, caution) : heure
        marocaine, IP publique, ville et pays donnés par l&apos;hébergeur, appareil et navigateur. Trace conservée même si la
        réservation est supprimée.
      </p>
    </div>
  );
}
