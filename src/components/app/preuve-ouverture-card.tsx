import { MousePointerClick } from "lucide-react";
import type { PreuveOuverture } from "@/lib/consultations-lien";
import { formatHeureMaroc } from "@/lib/journal-format";

// Preuve que le voyageur a bien ouvert le lien de son espace (Kamel, 2026-12-06) : date, heure,
// IP, ville et pays de chaque ouverture. Les aperçus automatiques (vignette WhatsApp générée dès
// que le lien est collé) sont affichés à part et jamais comptés comme une ouverture.
export function PreuveOuvertureCard({ preuve }: { preuve: PreuveOuverture }) {
  const vraies = preuve.visites.filter((v) => !v.robot);
  const apercus = preuve.visites.filter((v) => v.robot);

  const lieu = (v: { ville: string | null; region: string | null; pays: string | null }) =>
    [v.ville, v.ville && v.region && v.region !== v.ville ? `(${v.region})` : null, v.pays].filter(Boolean).join(" ") || "Lieu inconnu";

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <MousePointerClick className="h-4 w-4" />
        Preuve d&apos;ouverture du lien
      </h2>

      {preuve.ouvert ? (
        <>
          <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            Lien ouvert par le voyageur · 1<sup>re</sup> ouverture le {formatHeureMaroc(preuve.premiereOuverture!)}
            {preuve.nbOuvertures > 1 ? ` · ${preuve.nbOuvertures} ouvertures en tout, la dernière le ${formatHeureMaroc(preuve.derniereOuverture!)}` : ""}
          </p>

          <ul className="space-y-2 text-sm">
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
          Le voyageur n&apos;a pas encore ouvert son lien.
          {apercus.length > 0 ? " Le lien a seulement été prévisualisé par la messagerie (voir ci-dessous)." : ""}
        </p>
      )}

      {apercus.length > 0 ? (
        <div className="space-y-1 border-t pt-2">
          <p className="text-xs font-medium text-muted-foreground">
            Aperçus automatiques (vignette WhatsApp, Gmail…) — ce n&apos;est pas le voyageur qui a cliqué :
          </p>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {apercus.map((v) => (
              <li key={v.id}>
                {formatHeureMaroc(v.premiereVue)} · {lieu(v)} · IP {v.ip}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Enregistré à chaque ouverture de l&apos;espace voyageur (/sejour) : heure marocaine, IP publique, ville et pays donnés par
        l&apos;hébergeur, appareil et navigateur. Trace conservée même si la réservation est supprimée.
      </p>
    </div>
  );
}
