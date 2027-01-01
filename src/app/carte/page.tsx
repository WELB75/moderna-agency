import type { Metadata } from "next";
import { IconeCarteRepas } from "@/components/app/icones-carte-repas";
import { CARTE_REPAS, TARIF_CUISINIERE_JOUR_MAD, type ArticleCarte, TAUX_MAD_PAR_EUR } from "@/lib/services-catalogue";
import { CREDITS_FORMULES, FORMULES_PETIT_DEJ, PRIX_SUPPLEMENT_MAD, SUPPLEMENTS_PETIT_DEJ } from "@/lib/formules-petit-dej";

// La carte de la cuisinière en consultation, à envoyer par lien (Kamel, 2027-01-01). Aucune donnée
// de voyageur ni commande ici : la réservation des repas reste dans l'espace voyageur.
export const metadata: Metadata = { title: "La carte de la cuisinière · Superhosts", description: "Petit-déjeuner et déjeuner préparés dans votre hébergement." };

const euros = (mad: number) => (mad / TAUX_MAD_PAR_EUR).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export default function CartePage() {
  return (
    <main className="mx-auto max-w-xl space-y-8 px-4 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">La carte de la cuisinière</h1>
        <p className="text-base">
          <strong>{euros(TARIF_CUISINIERE_JOUR_MAD)} €</strong> ({TARIF_CUISINIERE_JOUR_MAD} MAD) par jour pour tout le groupe, sauf si elle est incluse dans votre séjour.
        </p>
        <p className="text-sm text-muted-foreground">Petit-déjeuner, déjeuner ou les deux. Annulation et modification possibles jusqu&apos;à 3 jours avant le jour réservé.</p>
      </header>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Petit-déjeuner</h2>
          <p className="text-sm text-muted-foreground">Prix par personne et par jour, courses comprises.</p>
        </div>
        {FORMULES_PETIT_DEJ.map((f) => (
          <article key={f.key} className="overflow-hidden rounded-2xl border bg-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.photo} alt={f.fr} loading="lazy" className="aspect-[3/2] w-full object-cover" />
            <div className="space-y-1.5 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-semibold">{f.fr}</h3>
                <p className="shrink-0 tabular-nums">
                  <strong>{f.mad} MAD</strong> <span className="text-sm text-muted-foreground">≈ {euros(f.mad)} €</span>
                </p>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{f.articles.map((a) => a.fr).join(" · ")}</p>
            </div>
          </article>
        ))}
        <p className="text-sm">
          <strong>Suppléments</strong> ({PRIX_SUPPLEMENT_MAD} MAD la portion, par jour) : {SUPPLEMENTS_PETIT_DEJ.map((x) => x.fr.toLowerCase()).join(", ")}.
        </p>
        <p className="text-xs text-muted-foreground">Photos d&apos;illustration : {CREDITS_FORMULES}</p>
      </section>

      <Liste titre="Déjeuner" aide="Un plat principal par jour, servi avec une entrée. Courses non comprises." articles={CARTE_REPAS.platsPrincipaux} />
      <Liste titre="Accompagnements" aide="Un par personne." articles={CARTE_REPAS.accompagnements} />
      <Liste titre="Boissons" aide="À votre convenance." articles={CARTE_REPAS.boissons} />

      <p className="rounded-2xl border bg-muted/40 p-4 text-sm leading-relaxed">
        Pour le déjeuner et les boissons, vous faites vos courses, ou notre coursier s&apos;en charge : vous réglez alors les courses et ses frais de livraison.
      </p>
      <p className="text-sm text-muted-foreground">Pour réserver, passez par votre espace voyageur ou écrivez-nous sur WhatsApp.</p>
    </main>
  );
}

function Liste({ titre, aide, articles }: { titre: string; aide: string; articles: ArticleCarte[] }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{titre}</h2>
        <p className="text-sm text-muted-foreground">{aide}</p>
      </div>
      <ul className="divide-y rounded-2xl border bg-card">
        {articles.map((a) => (
          <li key={a.key} className="flex items-center gap-3 px-4 py-3">
            <IconeCarteRepas cle={a.key} className="h-6 w-6 shrink-0 text-muted-foreground" />
            <div>
              <p>{a.fr}</p>
              {a.detail ? <p className="text-sm text-muted-foreground">{a.detail.fr}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
