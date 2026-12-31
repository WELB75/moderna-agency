"use client";

import { useState, useTransition } from "react";
import { Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { updatePaymentInfo, markSoldeRecu, markCautionRecue } from "@/lib/actions/reservations";
import { cautionSelonDevise } from "@/lib/devises";
import { canalLabel } from "@/lib/canal";
import { formaterMontant } from "@/lib/compta-reservation-format";
import { estCanalPlateforme } from "@/lib/revenus-plateforme";
import { ajouterEncaissement, listerEncaissements, supprimerEncaissement } from "@/lib/actions/encaissements";
import { libelleMoyen, MOYENS_ENCAISSEMENT, type EtatEncaissements } from "@/lib/encaissements";
import { MAD_PAR_EUR_FIXE } from "@/lib/devises";

// Loyer encaissé directement par le propriétaire de la villa (virement ou argent), pas par l'agence.
function estRecuParProprietaire(moyen: string | null | undefined): boolean {
  return (moyen ?? "").toLowerCase().includes("propriétaire");
}

export function PaymentSummary({
  reservationId,
  loyerTotal,
  montantPaye,
  caution,
  cautionPayee,
  devisePaiement,
  moyenPaiement,
  canal,
}: {
  reservationId?: string;
  loyerTotal: string | null;
  montantPaye: string | null;
  caution: string | null;
  cautionPayee: boolean;
  devisePaiement: string;
  moyenPaiement?: string | null;
  // Airbnb / Booking.com : le loyer est encaissé par la plateforme, jamais « à payer » à l'agence
  // (Kamel, 2026-12-04) ; on ne propose donc ni reste ni « reçu en espèces ».
  canal?: string | null;
}) {
  const [isPending, startTransition] = useTransition();

  if (loyerTotal === null) {
    return null;
  }

  const total = Number(loyerTotal);
  const paye = Number(montantPaye ?? 0);
  const plateforme = estCanalPlateforme(canal);
  const solde = plateforme ? 0 : total - paye;
  const d = devisePaiement;

  function handleSoldeRecu(moyen: "especes" | "virement" | "proprietaire") {
    if (!reservationId) return;
    startTransition(async () => {
      try {
        await markSoldeRecu(reservationId, moyen);
        toast.success(moyen === "proprietaire" ? "Solde marqué reçu par le propriétaire." : "Solde marqué payé.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour.");
      }
    });
  }

  function handleCautionRecue() {
    if (!reservationId) return;
    startTransition(async () => {
      try {
        await markCautionRecue(reservationId);
        toast.success("Caution marquée reçue.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour.");
      }
    });
  }

  return (
    <div className="mt-2 space-y-2 rounded-md border p-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {plateforme ? (
          <>
            <span>Loyer {formaterMontant(total, d)}</span>
            <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              Encaissé par {canalLabel(canal)}
            </Badge>
          </>
        ) : (
          <>
            <span>
              Loyer : {formaterMontant(paye, d)} / {formaterMontant(total, d)}
            </span>
            {solde > 0.009 ? (
              <Badge variant="destructive">Reste {formaterMontant(solde, d)} à payer</Badge>
            ) : (
              <>
                <Badge variant="outline">Loyer soldé</Badge>
                {estRecuParProprietaire(moyenPaiement) ? <Badge variant="outline">Reçu par le propriétaire</Badge> : null}
              </>
            )}
          </>
        )}
      </div>
      {solde > 0.009 && reservationId ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button variant="outline" size="sm" disabled={isPending} onClick={() => handleSoldeRecu("especes")}>
            Reçu en espèces
          </Button>
          <Button variant="outline" size="sm" disabled={isPending} onClick={() => handleSoldeRecu("virement")}>
            Reçu par virement
          </Button>
          <Button variant="outline" size="sm" disabled={isPending} onClick={() => handleSoldeRecu("proprietaire")}>
            Reçu par le propriétaire
          </Button>
        </div>
      ) : null}
      {!plateforme && reservationId && total > 0 ? <PaiementsPartiels reservationId={reservationId} devise={d} reste={Math.max(0, solde)} dejaRecu={paye > 0.009} /> : null}
      {caution !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Caution : {formaterMontant(Number(caution), d)}</span>
          {cautionPayee ? (
            <Badge variant="outline">Caution reçue</Badge>
          ) : (
            <>
              <Badge variant="destructive">Caution à recevoir</Badge>
              {reservationId && (
                <Button variant="outline" size="sm" disabled={isPending} onClick={handleCautionRecue}>
                  Marquer reçue
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Loyer payé en plusieurs fois, par plusieurs moyens ou dans plusieurs devises (Kamel, 2026-12-05 :
// « une partie en virement, une partie en liquide en dirhams »). Replié par défaut : les trois
// boutons au-dessus restent le geste rapide quand tout est reçu d'un coup. Chaque paiement ajouté
// s'additionne au montant reçu ; la liste se charge à l'ouverture.
const CHAMP = "h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground disabled:opacity-60";

function PaiementsPartiels({ reservationId, devise, reste, dejaRecu }: { reservationId: string; devise: string; reste: number; dejaRecu: boolean }) {
  const deviseResa = /^(mad|dh|dhs)$/i.test(devise.trim()) ? "MAD" : devise.trim().toUpperCase() || "EUR";
  const [ouvert, setOuvert] = useState(false);
  const [etat, setEtat] = useState<EtatEncaissements | null>(null);
  const [montant, setMontant] = useState("");
  const [deviseSaisie, setDeviseSaisie] = useState(deviseResa);
  const [moyen, setMoyen] = useState("especes");
  const [enCours, startTransition] = useTransition();

  function agir(fn: () => Promise<EtatEncaissements>, succes?: string) {
    startTransition(async () => {
      try {
        setEtat(await fn());
        if (succes) toast.success(succes);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Le paiement n'a pas pu être enregistré. Réessaie.");
      }
    });
  }

  function basculer() {
    const suivant = !ouvert;
    setOuvert(suivant);
    if (suivant && !etat) agir(() => listerEncaissements(reservationId));
  }

  const n = Number(montant.replace(",", "."));
  const valide = Number.isFinite(n) && n > 0;
  // Équivalence affichée seulement entre euros et dirhams (taux fixe de l'agence).
  const equivalent =
    valide && deviseSaisie !== deviseResa && [deviseSaisie, deviseResa].every((c) => c === "EUR" || c === "MAD")
      ? deviseSaisie === "MAD"
        ? n / MAD_PAR_EUR_FIXE
        : n * MAD_PAR_EUR_FIXE
      : null;
  const resteAffiche = etat && etat.loyerTotal != null ? Math.max(0, etat.loyerTotal - etat.montantPaye) : reste;

  return (
    <div>
      <button type="button" onClick={basculer} aria-expanded={ouvert} className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
        {reste > 0.009 ? (dejaRecu ? "Ajouter un autre paiement" : "Payé en plusieurs fois ou en dirhams ?") : "Détail des paiements"}
      </button>
      {ouvert ? (
        <div className="mt-2 space-y-2">
          {etat && etat.encaissements.length > 0 ? (
            <ul className="divide-y divide-border/60">
              {etat.encaissements.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0">
                    <span className="font-medium tabular-nums">{formaterMontant(e.montant, e.devise)}</span>
                    <span className="text-muted-foreground"> · {libelleMoyen(e.moyen)}</span>
                    {e.devise !== deviseResa ? <span className="text-muted-foreground"> · compté {formaterMontant(e.montantDeviseResa, deviseResa)}</span> : null}
                  </span>
                  <button
                    type="button"
                    disabled={enCours}
                    onClick={() => agir(() => supprimerEncaissement(reservationId, e.id), "Paiement retiré.")}
                    aria-label={`Retirer le paiement de ${formaterMontant(e.montant, e.devise)}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {resteAffiche > 0.009 ? (
            <form
              className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center"
              onSubmit={(ev) => {
                ev.preventDefault();
                if (!valide) return;
                agir(async () => {
                  const r = await ajouterEncaissement(reservationId, { montant: n, devise: deviseSaisie, moyen });
                  setMontant("");
                  return r;
                }, "Paiement enregistré.");
              }}
            >
              <input
                inputMode="decimal"
                value={montant}
                onChange={(e) => setMontant(e.target.value)}
                placeholder={`Montant reçu (reste ${formaterMontant(resteAffiche, deviseResa)})`}
                aria-label="Montant reçu"
                disabled={enCours}
                className={`${CHAMP} col-span-2 min-w-0 sm:w-56`}
              />
              <select value={deviseSaisie} onChange={(e) => setDeviseSaisie(e.target.value)} aria-label="Devise du paiement" disabled={enCours} className={CHAMP}>
                <option value="EUR">Euros</option>
                <option value="MAD">Dirhams</option>
                <option value="USD">Dollars</option>
                <option value="GBP">Livres</option>
              </select>
              <select value={moyen} onChange={(e) => setMoyen(e.target.value)} aria-label="Moyen de paiement" disabled={enCours} className={CHAMP}>
                {MOYENS_ENCAISSEMENT.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline" size="sm" disabled={enCours || !valide} className="col-span-2 h-9 sm:col-span-1">
                {enCours ? "Enregistrement…" : "Ajouter ce paiement"}
              </Button>
              {equivalent !== null ? <p className="col-span-2 text-xs text-muted-foreground sm:basis-full">Compté {formaterMontant(Math.round(equivalent * 100) / 100, deviseResa)} sur le loyer ({MAD_PAR_EUR_FIXE} MAD = 1 €).</p> : null}
            </form>
          ) : null}
          {etat && etat.encaissements.length === 0 && resteAffiche <= 0.009 ? <p className="text-xs text-muted-foreground">Loyer marqué reçu en une fois, sans détail par paiement.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export function EditPaymentDialog({
  reservationId,
  loyerTotal,
  montantPaye,
  caution,
  cautionPayee,
  devisePaiement,
  moyenPaiement,
  notesPaiement,
  fraisMenage,
  libelle = "Paiement",
}: {
  // Absent : le champ n'est pas affiché et le ménage enregistré ne bouge pas.
  fraisMenage?: number | null;
  libelle?: string;
  reservationId: string;
  loyerTotal: string | null;
  montantPaye: string | null;
  caution: string | null;
  cautionPayee: boolean;
  devisePaiement: string;
  moyenPaiement: string | null;
  notesPaiement: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [cautionPayeeState, setCautionPayeeState] = useState(cautionPayee);
  const [devise, setDevise] = useState(/^(mad|dh|dhs)$/i.test((devisePaiement || "").trim()) ? "DH" : devisePaiement || "EUR");
  const [isPending, startTransition] = useTransition();
  const [cautionSaisie, setCautionSaisie] = useState(caution ?? "");

  function changerDevise(next: string) {
    setCautionSaisie((cur) => cautionSelonDevise(cur, devise, next));
    setDevise(next);
  }

  async function handleSubmit(formData: FormData) {
    formData.set("reservationId", reservationId);
    formData.set("devisePaiement", devise);
    startTransition(async () => {
      try {
        const resultat = await updatePaymentInfo(formData);
        if (resultat.erreur) {
          toast.error(resultat.erreur);
          return;
        }
        toast.success("Paiement mis à jour.");
        setOpen(false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la mise à jour.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Wallet className="h-4 w-4" />
          {libelle}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Paiement de la réservation</DialogTitle>
          <DialogDescription>
            Loyer convenu, montant reçu et caution pour cette réservation, dans la devise réellement payée par le client.
          </DialogDescription>
        </DialogHeader>
        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Devise du paiement</Label>
            <Select value={devise} onValueChange={changerDevise}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EUR">Euros (EUR)</SelectItem>
                <SelectItem value="DH">Dirhams (DH)</SelectItem>
                <SelectItem value="USD">Dollars (USD)</SelectItem>
                <SelectItem value="GBP">Livres sterling (GBP)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="loyerTotal">Loyer total ({devise})</Label>
              <Input
                id="loyerTotal"
                name="loyerTotal"
                type="number"
                step="0.01"
                defaultValue={loyerTotal ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="montantPaye">Montant reçu ({devise})</Label>
              <Input
                id="montantPaye"
                name="montantPaye"
                type="number"
                step="0.01"
                defaultValue={montantPaye ?? ""}
              />
            </div>
          </div>
          {fraisMenage !== undefined ? (
            <div className="space-y-1.5">
              <Label htmlFor="fraisMenage">Dont ménage de fin de séjour ({devise})</Label>
              <Input id="fraisMenage" name="fraisMenage" type="number" step="0.01" defaultValue={fraisMenage ?? ""} />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="caution">Caution ({devise})</Label>
            <Input
              id="caution"
              name="caution"
              type="number"
              step="0.01"
              value={cautionSaisie}
              onChange={(e) => setCautionSaisie(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="cautionPayeeCheckbox"
              checked={cautionPayeeState}
              onCheckedChange={(value) => setCautionPayeeState(value === true)}
            />
            <Label htmlFor="cautionPayeeCheckbox">Caution reçue</Label>
            <input type="hidden" name="cautionPayee" value={cautionPayeeState ? "on" : ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="moyenPaiement">Moyen de paiement</Label>
            <Input
              id="moyenPaiement"
              name="moyenPaiement"
              placeholder="Ex. Virement instantané"
              defaultValue={moyenPaiement ?? ""}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notesPaiement">Notes</Label>
            <Textarea id="notesPaiement" name="notesPaiement" rows={2} defaultValue={notesPaiement ?? ""} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending} className="w-full sm:w-auto">
              {isPending ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
