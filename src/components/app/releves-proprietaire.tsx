import { DetailReleve, aRegler, nomMois } from "@/components/app/releve-detail";
import { relevesValides } from "@/lib/releve-db";

// « Mes relevés » de l'espace propriétaire : rien tant qu'aucun mois n'est validé.
export async function RelevesProprietaire({ villaId }: { villaId: string }) {
  const releves = await relevesValides(villaId);
  if (releves.length === 0) return null;
  return (
    <section className="space-y-1.5">
      <h2 className="text-sm font-semibold">Mes relevés</h2>
      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        {releves.map(({ mois, releve, cloture }) => {
          const s = aRegler(releve);
          return (
            <details key={mois}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
                <span className="font-medium">{nomMois(mois)}</span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{s.montant > 0 ? `Pour vous ${s.texte}` : s.montant < 0 ? `À régler ${s.texte}` : "Soldé"}</span>
                  {s.montant !== 0 ? <span className="block text-xs text-muted-foreground">{cloture.regleLe ? "réglé" : "avant le 10"}</span> : null}
                </span>
              </summary>
              <div className="border-t p-3">
                <DetailReleve releve={releve} pourProprietaire />
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
