"use client";

import { useState, useTransition } from "react";
import Link from "@/components/app/link";
import { useRouter } from "next/navigation";
import { Copy, MessageCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { changerStatutDevis, supprimerDevis } from "@/lib/actions/devis";
import { calculerTotauxDevis, messageDevis, STATUTS_SUIVANTS, type StatutDevis } from "@/lib/devis-calcul";
import { formaterMontant, formaterTotaux, montantLigne } from "@/lib/compta-reservation-format";
import { toWhatsAppUrl } from "@/lib/phone";
import { copierTexte } from "@/lib/copier";
import { PastilleStatutDevis } from "@/components/app/devis-liste";
import type { Devis } from "@/lib/devis-db";

function dateLongue(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: iso.length === 10 ? "UTC" : "Africa/Casablanca" });
}

const LIBELLE_ACTION: Record<StatutDevis, string> = {
  brouillon: "Remettre en brouillon",
  envoye: "Marquer envoyé",
  accepte: "Marquer accepté",
  refuse: "Marquer refusé",
  expire: "",
};

export function DevisFiche({ devis, liens }: { devis: Devis; liens?: { annonce: string | null; position: string | null } }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [lang, setLang] = useState<"fr" | "en">("fr");

  const totaux = calculerTotauxDevis(devis.lignes, devis.devise, devis.remise);
  const message = messageDevis(
    { numero: devis.numero, clientNom: devis.clientNom, villaNom: devis.villaNom, debut: devis.debut, fin: devis.fin, nuits: devis.nuits, lignes: devis.lignes, devise: devis.devise, remise: devis.remise, valideJusqu: devis.valideJusqu, lienAnnonce: liens?.annonce, lienPosition: liens?.position },
    lang
  );

  function changer(statut: StatutDevis) {
    startTransition(async () => {
      try {
        await changerStatutDevis(devis.id, statut);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  // Ouvre WhatsApp, puis passe le devis en « envoyé » s'il était encore brouillon (jamais bloquant).
  function envoyerWhatsApp() {
    if (!devis.clientTelephone) return;
    window.open(toWhatsAppUrl(devis.clientTelephone, message), "_blank");
    if (devis.statut === "brouillon" || devis.statut === "expire") changer("envoye");
  }

  function supprimer() {
    if (!window.confirm("Supprimer ce brouillon ?")) return;
    startTransition(async () => {
      try {
        await supprimerDevis(devis.id);
        router.push("/devis/liste");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const suivants = STATUTS_SUIVANTS[devis.statut].filter((s) => s !== devis.statut);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      {/* Le devis lui-même : c'est cette carte qui s'imprime. */}
      <Card>
        <CardContent className="space-y-5 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Moderna Agency" width={72} height={72} className="h-[72px] w-[72px] shrink-0" />
              <div>
                <p className="text-lg font-semibold">Moderna Agency</p>
                <p className="text-sm text-muted-foreground">Conciergerie et locations, Marrakech</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold">Devis {devis.numero}</p>
              <p className="text-sm text-muted-foreground">Établi le {dateLongue(devis.createdAt)}</p>
              {devis.valideJusqu ? <p className="text-sm text-muted-foreground">Valable jusqu&apos;au {dateLongue(devis.valideJusqu)}</p> : null}
            </div>
          </div>

          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Client</p>
              <p className="font-medium">{devis.clientNom}</p>
              {devis.clientTelephone ? <p className="text-muted-foreground">{devis.clientTelephone}</p> : null}
              {devis.clientEmail ? <p className="text-muted-foreground">{devis.clientEmail}</p> : null}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Séjour</p>
              <p className="font-medium">{devis.villaNom ?? (devis.lignes.every((l) => l.type === "extra" || l.type === "libre") ? "Extras seuls" : "Logement à définir")}</p>
              {devis.debut && devis.fin ? (
                <p className="text-muted-foreground">
                  Du {dateLongue(devis.debut)} au {dateLongue(devis.fin)} · {devis.nuits} nuit{devis.nuits > 1 ? "s" : ""}
                </p>
              ) : null}
            </div>
          </div>

          {liens?.annonce || liens?.position ? (
            <div className="space-y-1 rounded-md border p-3 text-sm">
              {liens.annonce ? (
                <p>
                  <span className="text-muted-foreground">Photos et description du logement : </span>
                  <a href={liens.annonce} className="break-all underline underline-offset-2">{liens.annonce}</a>
                </p>
              ) : null}
              {liens.position ? (
                <p>
                  <span className="text-muted-foreground">Localisation : </span>
                  <a href={liens.position} className="break-all underline underline-offset-2">{liens.position}</a>
                </p>
              ) : null}
            </div>
          ) : null}

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 font-medium">Désignation</th>
                <th className="py-2 text-right font-medium">Qté</th>
                <th className="py-2 text-right font-medium">Prix unitaire</th>
                <th className="py-2 text-right font-medium">Montant</th>
              </tr>
            </thead>
            <tbody>
              {devis.lignes.map((l, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-2">{l.libelle}</td>
                  <td className="py-2 text-right">{l.quantite}</td>
                  <td className="py-2 text-right">{formaterMontant(l.prixUnitaire, l.devise)}</td>
                  <td className="py-2 text-right">{formaterMontant(montantLigne(l), l.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="ml-auto max-w-xs space-y-1 text-sm">
            {totaux.remises.length > 0 ? (
              <>
                <div className="flex justify-between text-muted-foreground">
                  <span>Sous-total</span>
                  <span>{formaterTotaux(totaux.sousTotaux, devis.devise)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Remise{devis.remise?.code ? ` ${devis.remise.code}` : ""} (-{devis.remise?.pourcentage} %)
                  </span>
                  <span>-{formaterTotaux(totaux.remises, devis.devise)}</span>
                </div>
              </>
            ) : null}
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <span>Total</span>
              <span className="text-right">{formaterTotaux(totaux.totaux, devis.devise)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4" data-no-print>
        <Card>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Statut</h2>
              <PastilleStatutDevis statut={devis.statut} />
            </div>
            <div className="text-xs text-muted-foreground">
              {devis.crePar ? <p>Créé par {devis.crePar}</p> : null}
              {devis.envoyeAt ? <p>Envoyé le {dateLongue(devis.envoyeAt)}</p> : null}
              {devis.accepteAt ? <p>Accepté le {dateLongue(devis.accepteAt)}</p> : null}
              {devis.refuseAt ? <p>Refusé le {dateLongue(devis.refuseAt)}</p> : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suivants
                .filter((s) => s !== "expire")
                .map((s) => (
                  <Button key={s} type="button" size="sm" variant={s === "accepte" ? "default" : "outline"} disabled={enCours} onClick={() => changer(s)}>
                    {LIBELLE_ACTION[s]}
                  </Button>
                ))}
            </div>
            {devis.statut === "accepte" ? (
              <div className="space-y-1.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                <p>Devis accepté : tu peux créer la réservation.</p>
                <Button asChild size="sm" variant="outline">
                  <Link href="/reservations/nouvelle">Créer la réservation</Link>
                </Button>
                {devis.remise?.code ? <p className="text-xs">Code {devis.remise.code} : pense à le marquer utilisé dans Clients.</p> : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Envoyer au client</h2>
              <div className="flex gap-1">
                {(["fr", "en"] as const).map((l) => (
                  <Button key={l} type="button" size="sm" variant={lang === l ? "secondary" : "ghost"} onClick={() => setLang(l)}>
                    {l === "fr" ? "Français" : "English"}
                  </Button>
                ))}
              </div>
            </div>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs">{message}</pre>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" onClick={envoyerWhatsApp} disabled={!devis.clientTelephone || enCours}>
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  await copierTexte(message);
                  toast.success("Message copié.");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copier
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Imprimer / PDF
              </Button>
            </div>
            {!devis.clientTelephone ? <p className="text-xs text-muted-foreground">Pas de numéro : copie le message pour le coller dans la conversation Airbnb ou Booking.</p> : null}
          </CardContent>
        </Card>

        {devis.note ? (
          <Card>
            <CardContent className="space-y-1">
              <h2 className="text-base font-semibold">Note interne</h2>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{devis.note}</p>
            </CardContent>
          </Card>
        ) : null}

        {devis.statutBrut === "brouillon" ? (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={enCours} onClick={supprimer}>
            Supprimer ce brouillon
          </Button>
        ) : null}
      </div>
    </div>
  );
}
