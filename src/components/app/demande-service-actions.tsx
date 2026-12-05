"use client";

import { useState, useTransition } from "react";
import { Check, RotateCcw, X, CircleCheck, Banknote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changerStatutDemandeService } from "@/lib/actions/services-voyageur";
import { montantEstime } from "@/lib/services-catalogue";

type Statut = "demandee" | "confirmee" | "refusee" | "terminee";
type Paiement = "non_demande" | "a_payer" | "payee";

// Confirmation avec montant (2026-12-05) : l'équipe pose le prix en dirhams au moment de confirmer ;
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
}: {
  id: string;
  statut: Statut;
  paiement?: Paiement;
  serviceKey?: string;
  nbPersonnes?: number;
  montantMad?: number | null;
  // Cuisinière incluse dans le loyer de cette villa : pas de prix pré-rempli (règlement sur place = rien).
  inclus?: boolean;
}) {
  const [enCours, startTransition] = useTransition();
  const [saisie, setSaisie] = useState(false);
  const estimation = serviceKey && !inclus ? montantEstime(serviceKey, nbPersonnes) : null;
  const [montant, setMontant] = useState<string>(montantMad != null ? String(montantMad) : estimation != null ? String(estimation) : "");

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
    changer("confirmee", n === null ? null : Math.round(n));
  }

  if (saisie) {
    return (
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          confirmerAvecMontant();
        }}
      >
        <div className="relative">
          <Input
            autoFocus
            inputMode="numeric"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            placeholder="Sur place"
            className="h-9 w-32 pr-11"
            aria-label="Montant en dirhams"
          />
          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted-foreground">MAD</span>
        </div>
        <Button type="submit" size="sm" className="h-9" disabled={enCours}>
          <Check className="h-3.5 w-3.5" />
          Confirmer
        </Button>
        <Button type="button" size="sm" variant="ghost" className="h-9 text-muted-foreground" disabled={enCours} onClick={() => setSaisie(false)}>
          Annuler
        </Button>
        <p className="basis-full text-[11px] text-muted-foreground">Avec un montant, le voyageur peut payer en ligne depuis son espace. Vide = règlement sur place.</p>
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
