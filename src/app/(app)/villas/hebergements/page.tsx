import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CopierLienBouton } from "@/components/app/copier-lien-bouton";
import { HebergementDemandeActions } from "@/components/app/hebergement-demande-actions";
import { HebergementPhotosImport } from "@/components/app/hebergement-photos-import";
import { enregistrerFicheHebergement } from "@/lib/actions/hebergement";
import { listerDemandes, listerFiches } from "@/lib/hebergement-db";
import { OPTIONS_HEBERGEMENT, libelleDemande } from "@/lib/hebergement-regles";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // import des photos Airbnb : jusqu'à 100 photos copiées d'un coup
const euro = (n: number) => `${n.toLocaleString("fr-FR")} €`;
const jour = (iso: string) => iso.split("-").reverse().join("/");

export default async function PageHebergementsEquipe() {
  const [fiches, demandes] = await Promise.all([listerFiches(), listerDemandes()]);
  return (
    <div className="space-y-8 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Réservation en direct</h1>
          <p className="text-sm text-muted-foreground">Vitrine publique, -20 % d&apos;office. Seuls les logements publiés sont visibles.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/hebergements" target="_blank" className="inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium">Voir la vitrine</Link>
          <CopierLienBouton chemin="/hebergements" libelle="Copier le lien" />
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Demandes ({demandes.filter((d) => d.statut === "nouvelle" || (d.statut === "paiement" && d.expire)).length} à traiter)</h2>
        {demandes.length === 0 ? <p className="text-sm text-muted-foreground">Aucune demande pour l&apos;instant.</p> : null}
        {demandes.map((d) => (
          <Card key={d.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">{d.nom} · {d.villaNom}</p>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{libelleDemande(d)}</span>
              </div>
              <p className="text-sm">Du {jour(d.arrivee)} au {jour(d.depart)} · {d.voyageurs} voyageur(s) · {euro(d.totalEur)} <span className="text-muted-foreground">(plateformes : {euro(d.plateformeEur)})</span>{d.codePromo ? ` · code ${d.codePromo}` : ""}</p>
              <p className="text-sm text-muted-foreground">{[d.telephone, d.email].filter(Boolean).join(" · ")}</p>
              {d.message ? <p className="text-sm">« {d.message} »</p> : null}
              {d.statut === "nouvelle" || (d.statut === "paiement" && d.expire) ? <HebergementDemandeActions id={d.id} /> : null}
              {d.reservationId ? <Link href={`/reservations/${d.reservationId}`} className="text-sm underline">Ouvrir la réservation</Link> : null}
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Logements de la vitrine</h2>
        {fiches.map((f) => (
          <Card key={f.villaId}>
            <CardContent className="space-y-3 p-4">
              <form action={enregistrerFicheHebergement} className="space-y-3">
                <input type="hidden" name="villaId" value={f.villaId} />
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{f.nom} <span className="text-sm font-normal text-muted-foreground">{f.type === "villa" ? "Villa" : "Appartement"} · {f.chambres ?? "?"} ch.</span></p>
                  <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="publie" defaultChecked={f.publie} className="size-5" />Publié</label>
                </div>
                <textarea name="resume" defaultValue={f.resume} rows={3} maxLength={1200} placeholder="Description courte affichée aux voyageurs (sans adresse exacte ni code)." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">Chambres<input type="number" name="chambres" min={1} max={20} defaultValue={f.chambres ?? ""} className="h-10 w-20 rounded-md border bg-background px-2" /></label>
                <label className="flex items-center gap-2 text-sm">Capacité max.<input type="number" name="capacite" min={1} max={40} defaultValue={f.capacite ?? ""} placeholder={String(Math.max(2, (f.chambres ?? 1) * 2))} className="h-10 w-20 rounded-md border bg-background px-2" /></label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {OPTIONS_HEBERGEMENT.map((o) => (
                    <label key={o.id} className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm"><input type="checkbox" name="options" value={o.id} defaultChecked={f.options.includes(o.id)} />{o.libelle}</label>
                  ))}
                </div>
                <Button type="submit">Enregistrer</Button>
              </form>
              <HebergementPhotosImport villaId={f.villaId} nbPhotos={f.nbPhotos} photos={f.photos} airbnb={f.airbnb} />
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
