import type { ReactNode } from "react";
import { Smartphone } from "lucide-react";
import type { ActiviteVoyageur, CoordonneesVoyageur } from "@/lib/activite-voyageur";
import { LIBELLE_PROPOSITION } from "@/lib/propositions-voyageur";
import { formatHeureMaroc } from "@/lib/journal-format";
import { MarquerActiviteVue } from "@/components/app/marquer-activite-vue";
import { cn } from "@/lib/utils";

// Tout ce que le voyageur a fait dans son espace /sejour/[id] : coordonnées, fiche de police,
// services demandés / modifiés / annulés, propositions acceptées ou refusées. Chaque ligne est
// « notée par le système Espace voyageur » (Kamel, 2026-12-17).
export function ActiviteVoyageurCard({
  reservationId,
  activite,
  coordonnees,
  propositions,
  actions,
}: {
  reservationId: string;
  activite: ActiviteVoyageur[];
  coordonnees: CoordonneesVoyageur | null;
  propositions: { cle: string; reponse: "accepte" | "refuse" | null }[];
  // Boutons envoyer / copier la fiche voyageur.
  actions?: ReactNode;
}) {
  const nonVues = activite.filter((a) => !a.vu).length;
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Smartphone className="h-4 w-4" />
          Espace voyageur
          {nonVues > 0 ? <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[0.6875rem] font-semibold text-white">{nonVues} nouveau{nonVues > 1 ? "x" : ""}</span> : null}
        </h2>
        {nonVues > 0 ? <MarquerActiviteVue reservationId={reservationId} /> : null}
      </div>

      {actions}

      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-lg bg-muted/50 px-3 py-2">
          <p className="text-xs text-muted-foreground">WhatsApp</p>
          <p className={cn("font-medium", !coordonnees && "text-amber-700")}>{coordonnees ? coordonnees.whatsapp : "Pas encore renseigné"}</p>
        </div>
        <div className="rounded-lg bg-muted/50 px-3 py-2">
          <p className="text-xs text-muted-foreground">E-mail et réduction</p>
          <p className="font-medium">
            {coordonnees ? `${coordonnees.email ?? "Pas d'e-mail"}${coordonnees.veutAvantage ? " · veut sa réduction" : ""}` : "Pas encore renseigné"}
          </p>
          {coordonnees?.veutAvantage && coordonnees.avantagePour ? <p className="text-xs text-muted-foreground">Pour : {coordonnees.avantagePour}</p> : null}
        </div>
      </div>

      {propositions.length > 0 ? (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Propositions faites au voyageur</p>
          <ul className="flex flex-wrap gap-1.5">
            {propositions.map((p) => (
              <li
                key={p.cle}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium",
                  p.reponse === "accepte" ? "bg-emerald-100 text-emerald-800" : p.reponse === "refuse" ? "bg-red-100 text-red-800" : "bg-muted text-muted-foreground"
                )}
              >
                {LIBELLE_PROPOSITION[p.cle] ?? p.cle} · {p.reponse === "accepte" ? "intéressé" : p.reponse === "refuse" ? "refusé" : "proposé, sans réponse"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ul className="space-y-2 text-sm">
        {activite.map((a) => (
          <li key={a.id} className={cn("flex flex-col gap-0.5 border-l-2 pl-3", a.vu ? "border-muted" : "border-emerald-600")}>
            <span className="font-medium">
              {a.titre} <span className="font-normal text-muted-foreground">· {formatHeureMaroc(a.createdAt)}</span>
            </span>
            {a.detail ? <span className="text-xs text-muted-foreground">{a.detail}</span> : null}
            <span className="text-[0.6875rem] text-muted-foreground">Noté par le système Espace voyageur</span>
          </li>
        ))}
        {activite.length === 0 ? <li className="text-muted-foreground">Le voyageur n'a encore rien fait dans son espace.</li> : null}
      </ul>
    </div>
  );
}
