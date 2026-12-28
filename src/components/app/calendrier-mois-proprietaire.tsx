"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { joursVilla } from "@/lib/pricelabs/jours";
import type { TarificationVilla } from "@/lib/pricelabs/sync";
import { cn } from "@/lib/utils";

// Calendrier au mois de l'espace propriétaire (Kamel, 2026-12-28 : « leur ligne calendrier c'est pas
// top, vu qu'il n'y a que leur ligne, je pense au mois »). Une case par nuit : le voyageur quand elle
// est réservée, sinon le prix du soir.
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function couleur(canal: string | null): string {
  const c = (canal ?? "").toLowerCase();
  if (c.includes("airbnb")) return "bg-rose-500 text-white";
  if (c.includes("booking")) return "bg-blue-700 text-white";
  if (c.includes("propri") || c.includes("bloc")) return "bg-zinc-400 text-white";
  return "bg-emerald-600 text-white";
}

export function CalendrierMoisProprietaire({ villa, aujourdhui }: { villa: TarificationVilla; aujourdhui: string }) {
  const [decalage, setDecalage] = useState(0);
  const base = new Date(`${aujourdhui.slice(0, 7)}-01T00:00:00Z`);
  const premier = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + decalage, 1));
  const annee = premier.getUTCFullYear();
  const mois = premier.getUTCMonth();
  const nbJours = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const vides = (premier.getUTCDay() + 6) % 7;
  const tarifs = new Map(joursVilla(villa).map((j) => [j.date, j]));
  const unite = (villa.currency ?? "EUR").toUpperCase() === "MAD" ? "DH" : "€";

  const cases = Array.from({ length: nbJours }, (_, i) => {
    const iso = `${annee}-${String(mois + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
    return {
      iso,
      numero: i + 1,
      resa: villa.reservations.find((r) => r.checkIn <= iso && iso < r.checkOut),
      depart: villa.reservations.find((r) => r.checkOut === iso),
      tarif: tarifs.get(iso),
    };
  });
  const louees = cases.filter((c) => c.resa).length;

  return (
    <section className="rounded-xl border bg-card p-2 sm:p-4" aria-label="Calendrier">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setDecalage((d) => d - 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted" aria-label="Mois précédent">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-center">
          <p className="font-semibold">
            {MOIS[mois]} {annee}
          </p>
          <p className="text-xs text-muted-foreground">
            {louees} nuit{louees > 1 ? "s" : ""} réservée{louees > 1 ? "s" : ""} sur {nbJours}
          </p>
        </div>
        <button type="button" onClick={() => setDecalage((d) => d + 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted" aria-label="Mois suivant">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {JOURS.map((j) => (
          <p key={j} className="pb-1 text-center text-[0.6875rem] font-medium uppercase text-muted-foreground">
            {j}
          </p>
        ))}
        {Array.from({ length: vides }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {cases.map((c, i) => {
          const debut = c.resa && (c.resa.checkIn === c.iso || i === 0 || (vides + i) % 7 === 0);
          return (
            <div
              key={c.iso}
              title={c.resa ? `${c.resa.guestName}${c.resa.canal ? ` · ${c.resa.canal}` : ""}` : undefined}
              className={cn(
                "flex min-h-14 min-w-0 flex-col justify-between rounded-md border p-1 sm:min-h-20 sm:p-1.5",
                c.iso < aujourdhui && "opacity-50",
                c.iso === aujourdhui && "ring-2 ring-foreground"
              )}
            >
              <span className="text-xs font-medium tabular-nums">{c.numero}</span>
              {c.resa ? (
                <span className={cn("block h-5 truncate rounded px-1 text-[0.625rem] font-medium leading-5 sm:text-xs", couleur(c.resa.canal))}>{debut ? c.resa.guestName : ""}</span>
              ) : (
                <span className="truncate text-right text-[0.625rem] tabular-nums text-muted-foreground sm:text-xs">
                  {c.depart ? <span className="float-left">départ</span> : null}
                  {c.tarif?.unbookable ? "fermé" : c.tarif?.price ? `${Math.round(c.tarif.price)} ${unite}` : ""}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {[["Airbnb", "bg-rose-500"], ["Booking.com", "bg-blue-700"], ["En direct", "bg-emerald-600"], ["Propriétaire / bloqué", "bg-zinc-400"]].map(([l, c]) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", c)} />
            {l}
          </span>
        ))}
      </div>
    </section>
  );
}
