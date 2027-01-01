"use client";

import { useState, useTransition } from "react";
import { Check, RotateCcw, X, CircleCheck, Banknote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changerStatutDemandeService } from "@/lib/actions/services-voyageur";
import { eurDepuisMad, madDepuisEur, montantEstime } from "@/lib/services-catalogue";

type Statut = "demandee" | "confirmee" | "refusee" | "terminee";
type Paiement = "non_demande" | "a_payer" | "payee";

// Confirmation avec montant (2026-12-05) : l'équipe pose le prix au moment de confirmer, en euros
// (Kamel, 2026-12-23 ; la base garde les dirhams, au taux de l'agence) ;
// pré-rempli avec l'estimation du catalogue, vide = à régler sur place / offert. Une fois payé en
// ligne, plus de montant modifiable.
export function DemandeServiceActions({
  id,
  statut,
  paiement = "non_demande",
  serviceKey,
  nbPersonnes = 1,
  montantMad,
  inclus = false,
  jours,
  aide,
}: {
  id: string;
  statut: Statut;
  paiement?: Paiement;
  serviceKey?: string;
  nbPersonnes?: number;
  montantMad?: number | null;
  // Cuisinière incluse dans le loyer de cette villa : pas de prix pré-rempli (règlement sur place = rien).
  inclus?: boolean;
  // Piscine chauffée « tout le séjour » : nombre de jours facturés, le prix du jour est multiplié.
  jours?: number;
  // Rappel affiché dans le formulaire de prix (ex. repas déjà compté dans le tarif du jour).
  aide?: string;
}) {
  const [enCours, startTransition] = useTransition();
  const [saisie, setSaisie] = useState(false);
  const prixJourMad = serviceKey && !inclus ? montantEstime(serviceKey, nbPersonnes) : null;
  const prixJour = prixJourMad !== null ? eurDepuisMad(prixJourMad) : null;
  const estimation = prixJour !== null ? prixJour * (jours ?? 1) : null;
  const [montant, setMontant] = useState<string>(montantMad != null ? String(eurDepuisMad(montantMad)) : estimation != null ? String(estimation) : "");

  function changer(s: Statut, m?: number | null) {
    startTransition(async () => {
      try {
        await changerStatutDemandeService(id, s, m);
        setSaisie(false);
        window.dispatchEvent(new Event("messages-lus")); // rafraîchit la pastille « Demandes voyageurs »
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function confirmerAvecMontant() {
    const n = montant.trim() === "" ? null : Number(montant.replace(/\s/g, "").replace(",", "."));
    if (n !== null && (!Number.isFinite(n) || n < 0)) {
      toast.error("Montant invalide.");
      return;
    }
    changer("confirmee", n === null ? null : madDepuisEur(Math.round(n)));
  }

  if (saisie) {
    const saisi = Number(montant.replace(/\s/g, "").replace(",", "."));
    return (
      <form
        className="space-y-3 rounded-xl border bg-muted/40 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          confirmerAvecMontant();
        }}
      >
        {statut === "confirmee" && jours && prixJour ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
            <span className="text-muted-foreground tabular-nums">
              {jours} jour{jours > 1 ? "s" : ""} × {prixJour.toLocaleString("fr-FR")} € <span className="text-xs">(départ non compté)</span>
            </span>
            {estimation !== null && saisi !== estimation ? (
              <button type="button" className="font-semibold text-primary tabular-nums underline-offset-4 hover:underline" onClick={() => setMontant(String(estimation))}>
                Mettre {estimation.toLocaleString("fr-FR")} €
              </button>
            ) : (
              <span className="font-semibold tabular-nums">{estimation?.toLocaleString("fr-FR")} €</span>
            )}
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <div className="relative col-span-2 sm:w-44">
            <Input
              autoFocus
              inputMode="numeric"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="Sur place"
              className="h-10 pr-12 font-semibold tabular-nums"
              aria-label="Montant total en euros"
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">€</span>
          </div>
          <Button type="submit" className="h-10" disabled={enCours}>
            <Check className="h-4 w-4" />
            Confirmer
          </Button>
          <Button type="button" variant="ghost" className="h-10 text-muted-foreground" disabled={enCours} onClick={() => setSaisie(false)}>
            Annuler
          </Button>
        </div>
        {aide ? <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{aide}</p> : null}
        <p className="text-xs text-muted-foreground">Le voyageur paie ce montant en ligne depuis son espace. Laisse vide pour un règlement sur place.</p>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {statut === "demandee" ? (
        <>
          {/* Contour bordeaux, pas un aplat : six « Confirmer » pleins l'un sous l'autre écrasaient la
              liste (2026-12-04). « Indisponible » passe en bouton discret. */}
          <Button size="sm" variant="outline" className="h-9 border-primary/40 text-primary hover:bg-primary/10 hover:text-primary" disabled={enCours} onClick={() => setSaisie(true)}>
            <Check className="h-3.5 w-3.5" />
            Confirmer
          </Button>
          <Button size="sm" variant="ghost" className="h-9 text-muted-foreground" disabled={enCours} onClick={() => changer("refusee")}>
            <X className="h-3.5 w-3.5" />
            Indisponible
          </Button>
        </>
      ) : null}
      {statut === "confirmee" ? (
        <>
          {paiement !== "payee" ? (
            <Button size="sm" variant="ghost" className="h-9 text-muted-foreground" disabled={enCours} onClick={() => setSaisie(true)}>
              <Banknote className="h-3.5 w-3.5" />
              {montantMad ? "Modifier le prix" : "Poser un prix"}
            </Button>
          ) : null}
          <Button size="sm" variant="outline" className="h-9" disabled={enCours} onClick={() => changer("terminee")}>
            <CircleCheck className="h-3.5 w-3.5" />
            Terminé
          </Button>
        </>
      ) : null}
      {statut !== "demandee" ? (
        <Button size="sm" variant="ghost" className="h-9" disabled={enCours} onClick={() => changer("demandee")}>
          <RotateCcw className="h-3.5 w-3.5" />
          Remettre en attente
        </Button>
      ) : null}
    </div>
  );
}
