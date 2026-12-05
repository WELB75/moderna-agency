"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Languages, MessageCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supprimerDemandeService, traduireEnDarija } from "@/lib/actions/demandes-message";
import { toWhatsAppUrl } from "@/lib/phone";

// Sous chaque demande : le message prêt pour la cuisinière (et pour Brahim si les courses passent
// par le coursier), en français ou en darija, à copier ou à ouvrir directement dans WhatsApp.
// Mohamed choisit lui-même à qui il l'envoie (Kamel, 2026-12-05).

const BRAHIM_PHONE = "+212666738828";

function BoutonMessage({ libelle, texte, phone, onDarija }: { libelle: string; texte: string; phone: string | null; onDarija?: boolean }) {
  const [darija, setDarija] = useState<string | null>(null);
  const [copie, setCopie] = useState<"fr" | "ar" | null>(null);
  const [enCours, startTransition] = useTransition();

  async function copier(t: string, quoi: "fr" | "ar") {
    try {
      await navigator.clipboard.writeText(t);
      setCopie(quoi);
      setTimeout(() => setCopie(null), 1800);
    } catch {
      window.prompt("Copiez le message :", t);
    }
  }

  function traduire(puis: (t: string) => void) {
    if (darija) return puis(darija);
    startTransition(async () => {
      try {
        const t = await traduireEnDarija(texte);
        setDarija(t);
        puis(t);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Traduction impossible.");
      }
    });
  }

  function whatsapp(t: string) {
    window.open(phone ? toWhatsAppUrl(phone, t) : `https://wa.me/?text=${encodeURIComponent(t)}`, "_blank");
  }

  return (
    <details className="group rounded-lg border bg-muted/30">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-medium">
        <MessageCircle className="h-3.5 w-3.5 text-muted-foreground" />
        {libelle}
        {phone ? <span className="text-muted-foreground">· {phone}</span> : null}
        <span className="ml-auto text-muted-foreground group-open:hidden">voir</span>
      </summary>
      <div className="space-y-2 border-t px-3 py-2.5">
        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-foreground">{texte}</pre>
        {darija ? (
          <pre dir="rtl" className="whitespace-pre-wrap rounded-md bg-background px-3 py-2 font-sans text-sm leading-relaxed">
            {darija}
          </pre>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" className="h-8" onClick={() => copier(texte, "fr")}>
            {copie === "fr" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            Copier FR
          </Button>
          {onDarija !== false ? (
            <Button size="sm" variant="outline" className="h-8" disabled={enCours} onClick={() => traduire((t) => copier(t, "ar"))}>
              {copie === "ar" ? <Check className="h-3.5 w-3.5" /> : <Languages className="h-3.5 w-3.5" />}
              {enCours ? "Traduction…" : "Copier en darija"}
            </Button>
          ) : null}
          <Button size="sm" className="h-8" onClick={() => whatsapp(texte)}>
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp FR
          </Button>
          <Button size="sm" className="h-8" disabled={enCours} onClick={() => traduire(whatsapp)}>
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp darija
          </Button>
        </div>
      </div>
    </details>
  );
}

export function DemandeMessageEquipe({
  messageCuisiniere,
  cuisinierePhone,
  cuisiniereNom,
  messageCoursier,
}: {
  messageCuisiniere: string;
  cuisinierePhone: string | null;
  cuisiniereNom: string | null;
  messageCoursier: string | null;
}) {
  return (
    <div className="mt-2 space-y-1.5">
      <BoutonMessage libelle={cuisiniereNom ? `Message pour ${cuisiniereNom} (cuisinière)` : "Message pour la cuisinière"} texte={messageCuisiniere} phone={cuisinierePhone} />
      {messageCoursier ? <BoutonMessage libelle="Courses pour Brahim (coursier)" texte={messageCoursier} phone={BRAHIM_PHONE} /> : null}
    </div>
  );
}

export function SupprimerDemande({ id, libelle }: { id: string; libelle: string }) {
  const [enCours, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="h-9 text-muted-foreground"
      disabled={enCours}
      title="Supprimer définitivement"
      onClick={() => {
        if (!window.confirm(`Supprimer « ${libelle} » ?`)) return;
        startTransition(async () => {
          try {
            await supprimerDemandeService(id);
            window.dispatchEvent(new Event("messages-lus"));
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur.");
          }
        });
      }}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </Button>
  );
}
