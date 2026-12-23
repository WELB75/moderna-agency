"use client";

import { useState, useTransition } from "react";
import { changerEtapeAnnonce } from "@/lib/actions/connexion-client";
import { ETAPES, type EtapeAnnonce } from "@/lib/connexion-client-regles";

export function ConnexionEtapeSelect({ annonceId, etape, note }: { annonceId: string; etape: EtapeAnnonce; note: string | null }) {
  const [envoi, lancer] = useTransition();
  const [e, setE] = useState<EtapeAnnonce>(etape);
  const [n, setN] = useState(note ?? "");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={e} onChange={(ev) => setE(ev.target.value as EtapeAnnonce)} className="h-10 rounded-md border bg-background px-2 text-sm">
        {ETAPES.map((x) => <option key={x.id} value={x.id}>{x.libelle}</option>)}
      </select>
      <input value={n} onChange={(ev) => setN(ev.target.value)} placeholder="Message pour le client (facultatif)" maxLength={500} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" />
      <button type="button" disabled={envoi} onClick={() => lancer(async () => { await changerEtapeAnnonce(annonceId, e, n); })} className="h-10 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{envoi ? "..." : "Enregistrer"}</button>
    </div>
  );
}
