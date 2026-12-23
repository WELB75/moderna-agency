"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { accepterDemandeHebergement, refuserDemandeHebergement } from "@/lib/actions/hebergement";

export function HebergementDemandeActions({ id }: { id: string }) {
  const [envoi, lancer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button disabled={envoi} onClick={() => lancer(async () => { const r = await accepterDemandeHebergement(id); setErreur(r.ok ? null : r.erreur ?? "Impossible."); })}>Accepter et créer la réservation</Button>
        <Button variant="outline" disabled={envoi} onClick={() => lancer(async () => { await refuserDemandeHebergement(id); })}>Refuser</Button>
      </div>
      {erreur ? <p role="alert" className="text-sm text-destructive">{erreur}</p> : null}
    </div>
  );
}
