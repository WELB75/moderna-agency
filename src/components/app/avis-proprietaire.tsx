import { chargerAvis } from "@/lib/avis/db";
import { moyennesParCategorie, resumer } from "@/lib/avis/stats";
import { LIBELLE_CATEGORIE, type CategorieAvis } from "@/lib/avis/normaliser";
import { CarteAvis, couleurNote10, nombreFr } from "@/components/app/avis-carte";
import { cn } from "@/lib/utils";

// Avis du logement sur le lien propriétaire (/cal/[token]) — Kamel, 2026-11-10 : « laisse les avis,
// ajoute-les sur l'url ». Tous les avis publics sont montrés ; le retour privé d'Airbnb et les
// avis masqués ne le sont jamais. Rien si aucun avis n'a encore été synchronisé.
export async function AvisProprietaire({ villaId }: { villaId: string }) {
  const tous = (await chargerAvis({ villaId })).filter((a) => !a.masque).map((a) => ({ ...a, retourPrive: null }));
  if (tous.length === 0) return null;
  const r = resumer(tous);
  const categories = moyennesParCategorie(tous);
  return (
    <section className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-sm font-semibold">Avis des voyageurs</h2>
        <p className="text-xs text-muted-foreground">
          <span className={cn("font-semibold", couleurNote10(r.moyenne10))}>{nombreFr(r.moyenne10)}/10</span> · {r.n} avis
        </p>
      </div>
      <CarteAvis avis={tous[0]} afficherLogement={false} proprietaire />
      {tous.length > 1 ? (
        <details className="group">
          <summary className="cursor-pointer list-none rounded-xl border bg-card px-3 py-2.5 text-center text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Voir plus ({Math.min(tous.length, 15) - 1})</span>
            <span className="hidden group-open:inline">Voir moins</span>
          </summary>
          <div className="mt-2 space-y-2">
            {categories.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {[...categories].sort((a, b) => b.moyenne10 - a.moyenne10).map((c) => (
                  <span key={c.cle} className="rounded-md bg-muted px-2 py-0.5 text-xs tabular-nums">
                    {LIBELLE_CATEGORIE[c.cle as CategorieAvis] ?? c.cle} <span className={cn("font-medium", couleurNote10(c.moyenne10))}>{nombreFr(c.moyenne10)}</span>
                  </span>
                ))}
              </div>
            ) : null}
            {tous.slice(1, 15).map((a) => (
              <CarteAvis key={a.id} avis={a} afficherLogement={false} proprietaire />
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
