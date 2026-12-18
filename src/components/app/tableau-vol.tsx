"use client";

import { PlaneLanding, PlaneTakeoff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VolDonnees } from "@/lib/flightaware";
import { etatTableau, etatVol, heureAvecJour, hhmmMaroc, retardDepartMin, type TonTableau } from "@/lib/vol-etat";

// Tableau d'affichage « comme à l'aéroport » (Kamel, 2026-12-18 : « qu'on comprenne qu'il y a un
// retard, avec des infos comme dans un aéroport, bien visible ») : numéro du vol, trajet, statut en
// gros (RETARDÉ +2 h 15 clignote), heure prévue barrée et nouvelle heure. Toutes les heures sont celles
// du Maroc (UTC+0 depuis le 20/09/2026).
const STATUT: Record<TonTableau, string> = {
  ok: "bg-emerald-500/20 text-emerald-300",
  retard: "bg-amber-400 text-neutral-950",
  vol: "bg-sky-400/20 text-sky-200",
  pose: "bg-emerald-500/20 text-emerald-300",
  annule: "bg-red-500 text-white",
};

function Ligne({ icone: Icone, titre, prevu, nouveau, change }: { icone: typeof PlaneLanding; titre: string; prevu: string; nouveau: string; change: boolean }) {
  return (
    <div className="flex items-center gap-2 font-mono text-[0.8125rem] tabular-nums">
      <Icone className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
      <span className="w-14 shrink-0 text-[0.6875rem] tracking-widest text-neutral-400">{titre}</span>
      <span className={cn(change ? "text-neutral-500 line-through" : "text-white")}>{prevu}</span>
      {change ? (
        <>
          <span className="text-neutral-500">→</span>
          <span className="font-bold text-amber-300">{nouveau}</span>
        </>
      ) : null}
    </div>
  );
}

export function TableauVol({ vol, numero, compact = false, className }: { vol: VolDonnees; numero: string; compact?: boolean; className?: string }) {
  const e = etatTableau(vol);
  const etat = etatVol(vol);
  const depChange = (retardDepartMin(vol) ?? 0) >= 15 && etat === "programme";
  const arrNouvelle = vol.posee ?? vol.arrReel ?? vol.arrEstime;
  const arrChange = (e.retardMin ?? 0) >= 15 || (e.retardMin ?? 0) <= -15;
  const retard = e.ton === "retard";

  return (
    <div className={cn("rounded-lg bg-neutral-900 px-3 py-2.5 text-white shadow-sm", retard && "ring-2 ring-amber-400/70", className)} role="status" aria-label={`Vol ${numero} : ${e.libelle}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <p className="font-mono text-[0.8125rem] font-semibold tracking-wider">
          {numero}
          <span className="ml-2 font-normal text-neutral-400">{vol.origine.iata} → {vol.destination.iata}</span>
        </p>
        <span className={cn("rounded px-2 py-1 font-mono text-[0.75rem] font-bold tracking-wider", STATUT[e.ton], retard && "animate-pulse")}>{e.libelle}</span>
      </div>
      {compact ? (
        <p className="mt-1.5 font-mono text-[0.8125rem] tabular-nums">
          <span className="text-[0.6875rem] tracking-widest text-neutral-400">ARRIVÉE </span>
          <span className={cn(arrChange ? "text-neutral-500 line-through" : "text-white")}>{hhmmMaroc(vol.arrPrevu)}</span>
          {arrChange ? <span className="font-bold text-amber-300"> → {heureAvecJour(arrNouvelle, vol.arrPrevu)}</span> : null}
        </p>
      ) : (
        <div className="mt-2 space-y-1">
          {etat === "programme" || etat === "decolle" ? <Ligne icone={PlaneTakeoff} titre="DÉPART" prevu={hhmmMaroc(vol.depPrevu)} nouveau={heureAvecJour(vol.depEstime ?? vol.depReel, vol.depPrevu)} change={depChange} /> : null}
          <Ligne icone={PlaneLanding} titre="ARRIVÉE" prevu={hhmmMaroc(vol.arrPrevu)} nouveau={heureAvecJour(arrNouvelle, vol.arrPrevu)} change={arrChange} />
          <p className="pt-0.5 text-[0.6875rem] text-neutral-500">Heures du Maroc{vol.terminalArrivee ? ` · terminal ${vol.terminalArrivee}` : ""}</p>
        </div>
      )}
    </div>
  );
}
