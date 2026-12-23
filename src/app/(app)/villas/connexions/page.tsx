import { Card, CardContent } from "@/components/ui/card";
import { CopierLienBouton } from "@/components/app/copier-lien-bouton";
import { ConnexionEtapeSelect } from "@/components/app/connexion-etape-select";
import { listerClients } from "@/lib/connexion-client-db";
import { avancement } from "@/lib/connexion-client-regles";

export const dynamic = "force-dynamic";
const PLATEFORME = { airbnb: "Airbnb", booking: "Booking.com", manuel: "Manuel" } as const;

export default async function PageConnexions() {
  const clients = await listerClients();
  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Nouveaux clients à connecter</h1>
          <p className="text-sm text-muted-foreground">Le client décrit ses annonces, vous faites la liaison et faites avancer l&apos;étape : il la voit sur son lien de suivi.</p>
        </div>
        <CopierLienBouton chemin="/connecter" libelle="Copier le lien d'inscription" />
      </div>
      {clients.length === 0 ? <p className="text-sm text-muted-foreground">Aucun client pour l&apos;instant.</p> : null}
      {clients.map((c) => {
        const av = avancement(c.annonces);
        return (
          <Card key={c.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">{c.nom}{c.societe ? ` · ${c.societe}` : ""}</p>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{av.connectees}/{av.total} connectée(s)</span>
              </div>
              <p className="text-sm text-muted-foreground">{c.telephone} · {c.email}</p>
              {c.appelDemandeAt ? <p className="text-sm font-medium text-primary">Appel demandé le {c.appelDemandeAt.toLocaleDateString("fr-FR")}</p> : null}
              <CopierLienBouton chemin={`/connecter/${c.token}`} libelle="Copier son lien de suivi" />
              {c.annonces.map((a) => (
                <div key={a.id} className="space-y-2 rounded-lg border p-3">
                  <p className="break-all text-sm"><span className="font-semibold">{PLATEFORME[a.plateforme]}</span> · {a.titre ?? a.url}</p>
                  <ConnexionEtapeSelect annonceId={a.id} etape={a.etape} note={a.noteEquipe} />
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
