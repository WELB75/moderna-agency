"use client";

import { useState, useTransition } from "react";
import { MessageCircleMore, ChevronDown, Languages } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createGendarmerieForm } from "@/lib/actions/gendarmerie";
import { marquerMessageEnvoye } from "@/lib/actions/reservations";
import { toWhatsAppUrl } from "@/lib/phone";
import { buildArrivalMessage, type MessageLang } from "@/lib/message-templates";
import { detecterLangueVoyageur } from "@/lib/actions/langue-voyageur";
import { traduireModeleMessage } from "@/lib/actions/traduction";
import { aTraduire, LANGUES_ENVOI, langueModele, nomLangueEnvoi, type LangueEnvoi } from "@/lib/langues-envoi";
import { cn } from "@/lib/utils";
import { lienEspaceVoyageur } from "@/components/app/espace-voyageur-button";
import { copierTexte } from "@/lib/copier";

// Un seul message au voyageur (Kamel, 2026-12-07) : bienvenue, horaire d'arrivée et le lien de son
// espace, qui contient la fiche police (créée ici si besoin), la localisation et le reste. Remplace
// les anciens boutons « Message d'arrivée », « Message espace voyageur » et « Localisation ».
//
// 2026-10-31 (Fouad) : le clic principal choisit la langue tout seul d'après ce que le voyageur a
// écrit (fil Airbnb/Booking, WhatsApp — voir lib/actions/langue-voyageur.ts) : français s'il
// écrit en français, anglais sinon, français par défaut si on n'a aucun message de lui. La flèche
// garde le choix manuel FR/EN.
export function ArrivalMessageButton({
  reservationId,
  villaId,
  phone,
  guestName,
  checkIn,
  now,
  ficheId,
  ficheComplete,
  repasInclus = false,
  appartement = false,
  avecLocalisation = false,
  prominent,
  envoyeAt,
}: {
  reservationId: string;
  villaId: string;
  phone: string | null;
  guestName: string;
  checkIn: Date;
  now: Date;
  ficheId: string | null;
  ficheComplete: boolean;
  repasInclus?: boolean;
  appartement?: boolean;
  avecLocalisation?: boolean;
  prominent?: boolean;
  envoyeAt?: Date | null;
}) {
  const [id, setId] = useState(ficheId);
  const [envoye, setEnvoye] = useState(Boolean(envoyeAt));
  const [isPending, startTransition] = useTransition();

  // `lang` null = détection automatique d'après les messages du voyageur.
  function handleClick(lang: LangueEnvoi | null) {
    // La fenêtre doit s'ouvrir de façon synchrone, dans le prolongement direct du clic —
    // sinon les navigateurs (Safari en particulier) ne la reconnaissent plus comme une
    // action utilisateur légitime et bloquent le passage vers l'app WhatsApp, laissant une
    // page vide bloquée sur l'écran de chargement WhatsApp. On ouvre donc un onglet vide
    // tout de suite, et on le redirige une fois la fiche (éventuellement créée) prête.
    // Sans numéro (ex. résa Airbnb importée par iCal, sans coordonnées) : pas de WhatsApp possible,
    // on copie le message pour le coller dans la conversation Airbnb.
    const win = phone ? window.open("", "_blank") : null;
    startTransition(async () => {
      try {
        let langue: LangueEnvoi = lang ?? "fr";
        if (!lang) {
          const detection = await detecterLangueVoyageur(reservationId).catch(() => null);
          if (detection?.langue) {
            langue = detection.langueEnvoi;
            toast.info(`Message en ${nomLangueEnvoi(langue)} — ${detection.explication}.`);
          } else {
            toast.info("Aucun message du voyageur trouvé : envoi en français (la flèche permet de choisir).");
          }
        }
        // La fiche doit exister pour apparaître dans l'espace voyageur.
        if (!ficheComplete && !id) {
          const created = await createGendarmerieForm(reservationId, villaId);
          setId(created.id);
        }
        // Six langues (2026-12-05) : modèle fr/en, traduit par l'IA pour es/de/it/pt (liens préservés).
        let message = buildArrivalMessage(guestName, checkIn, now, lienEspaceVoyageur(reservationId), !ficheComplete, langueModele(langue) as MessageLang, repasInclus, appartement, avecLocalisation);
        if (aTraduire(langue)) {
          const traduit = await traduireModeleMessage(message, langue).catch(() => null);
          if (traduit) message = traduit;
          else toast.warning(`Traduction en ${nomLangueEnvoi(langue)} indisponible : message envoyé en anglais.`);
        }
        if (phone) {
          const url = toWhatsAppUrl(phone, message);
          if (win) win.location.href = url;
          else window.open(url, "_blank");
        } else {
          await copierTexte(message);
          toast.success("Message copié : colle-le dans la conversation Airbnb.");
        }
        setEnvoye(true);
        marquerMessageEnvoye(reservationId, "arrivee").catch(() => {});
      } catch (err) {
        win?.close();
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const classes = cn(
    prominent && "rounded-xl border-primary/30 py-5 text-primary hover:bg-primary/5",
    envoye && "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400"
  );

  return (
    <div className={cn("flex items-stretch", prominent && "w-full")}>
      <Button
        type="button"
        variant="outline"
        size={prominent ? "default" : "sm"}
        disabled={isPending}
        title="Langue choisie automatiquement d'après les messages du voyageur"
        className={cn(classes, "rounded-r-none border-r-0", prominent && "flex-1 justify-start")}
        onClick={() => handleClick(null)}
      >
        <MessageCircleMore className="h-3.5 w-3.5 shrink-0" />
        {prominent ? <span className="flex-1 text-center">Message de bienvenue</span> : "Message de bienvenue"}
        <Languages className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size={prominent ? "default" : "sm"}
            disabled={isPending}
            aria-label="Choisir la langue du message"
            title="Choisir la langue à la main"
            className={cn(classes, "rounded-l-none px-2")}
          >
            <ChevronDown className="h-3 w-3 shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => handleClick(null)}>Automatique (d&apos;après ses messages)</DropdownMenuItem>
          {LANGUES_ENVOI.map((l) => (
            <DropdownMenuItem key={l.code} onClick={() => handleClick(l.code)}>
              {l.libelle}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
