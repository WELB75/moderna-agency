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
import { buildDepartureMessage, type MessageLang } from "@/lib/message-templates";

export function DepartureMessageButton({
  phone,
  guestName,
  prominent,
  reservationId,
  envoyeAt,
}: {
  phone: string;
  guestName: string;
  prominent?: boolean;
  reservationId?: string;
  envoyeAt?: Date | null;
}) {
  const [envoye, setEnvoye] = useState(Boolean(envoyeAt));

  function handleClick(lang: MessageLang) {
    window.open(toWhatsAppUrl(phone, buildDepartureMessage(guestName, lang)), "_blank");
    if (reservationId) {
      setEnvoye(true);
      marquerMessageEnvoye(reservationId, "depart").catch(() => {});
    }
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
