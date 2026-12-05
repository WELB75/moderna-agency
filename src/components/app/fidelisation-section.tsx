"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Gift, MessageCircle, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { basculerCodePromoUtilise, noterCodePromoEnvoye, offrirCodePromo, retirerCodePromo } from "@/lib/actions/fidelisation";
import { detecterLangueVoyageur } from "@/lib/actions/langue-voyageur";
import { etatCode, messageCodePromo, POURCENTAGE_FIDELITE } from "@/lib/fidelisation-regles";
import type { CodePromo } from "@/lib/fidelisation";
import { toWhatsAppUrl } from "@/lib/phone";
import { cn } from "@/lib/utils";

// Fidélisation (2026-12-05) : « Offrir -10 % » sur un séjour terminé génère un code personnel et
// ouvre WhatsApp avec le message (langue déduite des messages du voyageur, comme les autres
// modèles) ; la liste des codes montre où ils en sont et sert à marquer « utilisé » quand le
// client réserve en direct avec.

export type SejourTermine = { id: string; guestName: string; guestPhone: string | null; villaNom: string | null; checkOut: string };

type CodeSerialise = Omit<CodePromo, "expireAt" | "envoyeAt" | "utiliseAt" | "createdAt"> & { expireAt: string; envoyeAt: string | null; utiliseAt: string | null; createdAt: string };

const ETAT: Record<ReturnType<typeof etatCode>, { label: string; classe: string }> = {
  a_envoyer: { label: "À envoyer", classe: "bg-amber-100 text-amber-800" },
  envoye: { label: "Envoyé", classe: "bg-sky-100 text-sky-800" },
  utilise: { label: "Utilisé", classe: "bg-emerald-100 text-emerald-800" },
  expire: { label: "Expiré", classe: "bg-muted text-muted-foreground" },
};

function fmt(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function FidelisationSection({ sejours, codes }: { sejours: SejourTermine[]; codes: CodeSerialise[] }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [tout, setTout] = useState(false);

  const codesParResa = new Map(codes.filter((c) => c.reservationOrigineId).map((c) => [c.reservationOrigineId as string, c]));
  const sansCode = sejours.filter((s) => !codesParResa.has(s.id));
  const affiches = tout ? sansCode : sansCode.slice(0, 8);

  // Génère (ou retrouve) le code, puis ouvre WhatsApp avec le message dans la langue du voyageur.
  // La fenêtre est ouverte de façon synchrone au clic (Safari), redirigée ensuite.
  function offrir(s: SejourTermine, lang: "fr" | "en" | null) {
    const win = s.guestPhone ? window.open("", "_blank") : null;
    startTransition(async () => {
      try {
        const code = await offrirCodePromo(s.id);
        let langue: "fr" | "en" = lang ?? "fr";
        if (!lang) {
          const d = await detecterLangueVoyageur(s.id).catch(() => null);
          if (d?.langue) langue = d.messageLang;
        }
        const message = messageCodePromo({ prenom: s.guestName.trim().split(/\s+/)[0] ?? "", villaNom: s.villaNom, code: code.code, pourcentage: code.pourcentage, expireAt: new Date(code.expireAt) }, langue);
        if (s.guestPhone) {
          const url = toWhatsAppUrl(s.guestPhone, message);
          if (win) win.location.href = url;
          else window.open(url, "_blank");
          await noterCodePromoEnvoye(code.id);
        } else {
          await navigator.clipboard.writeText(message);
          toast.success("Pas de numéro : message copié, colle-le dans la conversation de la plateforme.");
          await noterCodePromoEnvoye(code.id);
        }
        router.refresh();
      } catch (err) {
        win?.close();
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function renvoyer(c: CodeSerialise, lang: "fr" | "en") {
    const message = messageCodePromo({ prenom: c.guestName.trim().split(/\s+/)[0] ?? "", villaNom: c.villaNom, code: c.code, pourcentage: c.pourcentage, expireAt: new Date(c.expireAt) }, lang);
    if (c.guestPhone) window.open(toWhatsAppUrl(c.guestPhone, message), "_blank");
    else navigator.clipboard.writeText(message).then(() => toast.success("Message copié."));
    noterCodePromoEnvoye(c.id).then(() => router.refresh()).catch(() => {});
  }

  function lancer(action: () => Promise<void>, succes?: string) {
    startTransition(async () => {
      try {
        await action();
        if (succes) toast.success(succes);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="h-4 w-4 text-primary" />
            Offrir -{POURCENTAGE_FIDELITE} % sur le prochain séjour
          </CardTitle>
          <CardDescription>Séjours terminés sans code : un clic génère le code personnel et ouvre WhatsApp avec le message (langue du voyageur, valable 12 mois, réservation en direct).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sansCode.length === 0 ? <p className="text-sm text-muted-foreground">Tous les séjours récents ont leur code.</p> : null}
          {affiches.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{s.guestName}</p>
                <p className="text-xs text-muted-foreground">
                  {s.villaNom ?? "Logement non renseigné"} · parti le {fmt(s.checkOut)}
                  {!s.guestPhone ? " · sans numéro" : ""}
                </p>
              </div>
              <div className="flex items-stretch">
                <Button size="sm" disabled={enCours} className="rounded-r-none" onClick={() => offrir(s, null)}>
                  <MessageCircle className="h-3.5 w-3.5" />
                  Offrir -{POURCENTAGE_FIDELITE} %
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline" disabled={enCours} className="rounded-l-none border-l-0 px-2" aria-label="Choisir la langue">
                      ▾
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => offrir(s, "fr")}>Français</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => offrir(s, "en")}>English</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
          {sansCode.length > 8 && !tout ? (
            <Button variant="ghost" size="sm" onClick={() => setTout(true)}>
              Voir les {sansCode.length - 8} autres
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Codes offerts ({codes.length})</CardTitle>
          <CardDescription>À la réservation en direct, le code se vérifie dans le devis rapide ; marque-le « utilisé » ici une fois la résa faite.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {codes.length === 0 ? <p className="text-sm text-muted-foreground">Aucun code pour l&apos;instant.</p> : null}
          {codes.map((c) => {
            const etat = etatCode({ utiliseAt: c.utiliseAt ? new Date(c.utiliseAt) : null, envoyeAt: c.envoyeAt ? new Date(c.envoyeAt) : null, expireAt: new Date(c.expireAt) });
            return (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-mono tracking-wider"
                      title="Copier le code"
                      onClick={() => navigator.clipboard.writeText(c.code).then(() => toast.success("Code copié."))}
                    >
                      {c.code}
                      <Copy className="h-3 w-3 text-muted-foreground" />
                    </button>
                    <Badge className={cn("border-0", ETAT[etat].classe)}>{ETAT[etat].label}</Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.guestName}
                    {c.villaNom ? ` · ${c.villaNom}` : ""} · -{c.pourcentage} % · jusqu&apos;au {fmt(c.expireAt)}
                    {c.utiliseNote ? ` · ${c.utiliseNote}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {etat !== "utilise" ? (
                    <>
                      <Button size="sm" variant="outline" disabled={enCours} onClick={() => renvoyer(c, "fr")} title="Renvoyer le message (FR)">
                        <MessageCircle className="h-3.5 w-3.5" />
                        FR
                      </Button>
                      <Button size="sm" variant="outline" disabled={enCours} onClick={() => renvoyer(c, "en")} title="Resend the message (EN)">
                        <MessageCircle className="h-3.5 w-3.5" />
                        EN
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-500/40 text-emerald-700"
                        disabled={enCours}
                        onClick={() => {
                          const note = window.prompt("Réservation faite avec ce code (dates, logement) :", "") ?? undefined;
                          lancer(() => basculerCodePromoUtilise(c.id, true, note), "Code marqué utilisé.");
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Utilisé
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" disabled={enCours} onClick={() => lancer(() => basculerCodePromoUtilise(c.id, false))}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Remettre valable
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                    disabled={enCours}
                    onClick={() => {
                      if (window.confirm(`Supprimer le code ${c.code} ?`)) lancer(() => retirerCodePromo(c.id), "Code supprimé.");
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
