"use client";

import { HeartHandshake, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { marquerMessageEnvoye } from "@/lib/actions/reservations";
import { cn } from "@/lib/utils";
import { toWhatsAppUrl } from "@/lib/phone";
import { offrirCodePromo, noterCodePromoEnvoye } from "@/lib/actions/fidelisation";
import { buildDepartureMessage, type MessageLang, type PromoDepart } from "@/lib/message-templates";

export function DepartureMessageButton({
  phone,
  guestName,
  prominent,
  reservationId,
  envoyeAt,
  avecCodePromo,
}: {
  phone: string;
  guestName: string;
  prominent?: boolean;
  reservationId?: string;
  envoyeAt?: Date | null;
  // Code promo -10 % seulement pour les réservations en direct (Kamel, 2026-12-15).
  avecCodePromo?: boolean;
}) {
  const [envoye, setEnvoye] = useState(Boolean(envoyeAt));

  // Ouvre WhatsApp tout de suite (Safari bloque une fenêtre ouverte après un await), puis la redirige
  // une fois le code promo personnel obtenu. Si le code échoue, le message part sans.
  async function handleClick(lang: MessageLang) {
    const win = window.open("", "_blank");
    let promo: PromoDepart | null = null;
    let codeId: string | null = null;
    if (reservationId) {
      if (avecCodePromo) try {
        const c = await offrirCodePromo(reservationId);
        promo = { code: c.code, pourcentage: c.pourcentage, expireAt: new Date(c.expireAt) };
        codeId = c.id;
      } catch {}
      setEnvoye(true);
      marquerMessageEnvoye(reservationId, "depart").catch(() => {});
    }
    const url = toWhatsAppUrl(phone, buildDepartureMessage(guestName, lang, promo));
    if (win) win.location.href = url;
    else window.open(url, "_blank");
    if (codeId) noterCodePromoEnvoye(codeId).catch(() => {});
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={prominent ? "default" : "sm"}
          className={cn(
            prominent && "w-full justify-start rounded-xl border-primary/30 py-5 text-primary hover:bg-primary/5",
            envoye && "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400"
          )}
        >
          <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
          {prominent ? <span className="flex-1 text-center">Message de départ</span> : "Message de départ"}
          <ChevronDown className="h-3 w-3 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={() => handleClick("fr")}>Français</DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleClick("en")}>English</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
