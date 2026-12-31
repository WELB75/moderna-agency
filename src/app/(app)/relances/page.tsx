import Link from "next/link";
import { BoutonIgnorer } from "@/components/app/bouton-ignorer";
import { Button } from "@/components/ui/button";
import { etatPression, tachesEcartees } from "@/lib/pression";
import { duree, minutesOuvrees, NOM_RESPONSABLE, DELAI_ESCALADE_MIN } from "@/lib/pression-regles";
import { ecarter } from "./actions";

export const dynamic = "force-dynamic";

function lien(cle: string): string {
  if (cle.startsWith("demande-")) return "/demandes";
  if (cle.startsWith("message-")) return "/chat";
  return `/reservations/${cle.replace(/^(documents|menage)-/, "")}`;
}

// Ce que chacun doit encore faire, avec son nom et le temps qui court. Visible de toute l'équipe.
export default async function RelancesPage() {
  const taches = await etatPression();
  const ecartees = await tachesEcartees();
  const maintenant = new Date();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">À traiter</h1>
        <p className="text-sm text-muted-foreground">Relance toutes les 30 min de 9 h à 21 h. Au bout de 2 h, le retard est signalé à toute l'équipe.</p>
      </div>
      {(["mohamed", "imane"] as const).map((r) => {
        const siennes = taches.filter((t) => t.responsable === r).sort((a, b) => a.vueAt.getTime() - b.vueAt.getTime());
        return (
          <section key={r} className="space-y-2">
            <h2 className="font-semibold">
              {NOM_RESPONSABLE[r]} · {r === "mohamed" ? "villas" : "appartements"} ({siennes.length})
            </h2>
            {siennes.length === 0 ? <p className="text-sm text-muted-foreground">Rien en attente.</p> : null}
            {siennes.map((t) => {
              const minutes = minutesOuvrees(t.vueAt, maintenant);
              return (
                <div key={t.cle} className="space-y-2 rounded-lg border p-3">
                  <Link href={lien(t.cle)} className="block">
                    <p className="text-sm">{t.libelle}</p>
                    <p className={`text-xs ${minutes >= DELAI_ESCALADE_MIN ? "font-semibold text-red-600" : "text-muted-foreground"}`}>
                      {t.nb === 0 ? "Pas encore relancé" : `Depuis ${duree(minutes)} · ${t.nb} relance${t.nb > 1 ? "s" : ""}`}
                    </p>
                  </Link>
                  <div className="flex items-center justify-between gap-3">
                    <Button asChild size="sm">
                      <Link href={lien(t.cle)}>Ouvrir</Link>
                    </Button>
                    <form action={ecarter}>
                      <input type="hidden" name="cle" value={t.cle} />
                      <BoutonIgnorer libelle={t.libelle} />
                    </form>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      {ecartees.length > 0 ? (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold">Ignorées (7 jours)</h2>
          {ecartees.map((e) => (
            <p key={e.cle} className="text-xs text-muted-foreground">{e.par}</p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
