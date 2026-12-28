"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { joursVilla } from "@/lib/pricelabs/jours";
import type { TarificationVilla } from "@/lib/pricelabs/sync";
import { cn } from "@/lib/utils";

// Calendrier au mois de l'espace propriétaire (Kamel, 2026-12-28 : « leur ligne calendrier c'est pas
// top, vu qu'il n'y a que leur ligne, je pense au mois »). Une case par nuit : le voyageur quand elle
// est réservée, sinon le prix du soir.
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function couleur(canal: string | null, bloque: boolean): string {
  if (bloque) return "bg-zinc-400 text-white";
  const c = (canal ?? "").toLowerCase();
  if (c.includes("airbnb")) return "bg-rose-500 text-white";
  if (c.includes("booking")) return "bg-blue-700 text-white";
  return "bg-emerald-600 text-white";
}

export function CalendrierMoisProprietaire({ villa, aujourdhui }: { villa: TarificationVilla; aujourdhui: string }) {
  const [decalage, setDecalage] = useState(0);
  // Téléphone : toucher une barre affiche le nom complet et les dates (le survol n'existe pas).
  const [choisi, setChoisi] = useState<string | null>(null);
  const base = new Date(`${aujourdhui.slice(0, 7)}-01T00:00:00Z`);
  const premier = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + decalage, 1));
  const annee = premier.getUTCFullYear();
  const mois = premier.getUTCMonth();
  const nbJours = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const vides = (premier.getUTCDay() + 6) % 7;
  const tarifs = new Map(joursVilla(villa).map((j) => [j.date, j]));
  const unite = (villa.currency ?? "EUR").toUpperCase() === "MAD" ? "DH" : "€";

  const isoDe = (jour: number) => new Date(Date.UTC(annee, mois, jour)).toISOString().slice(0, 10);
  // Un blocage qui double une vraie réservation (import Airbnb, travaux notés par-dessus) n'est
  // pas dessiné : il masquerait le nom du voyageur.
  const clients = villa.reservations.filter((r) => !sejourSansVoyageur(r));
  const sejours = villa.reservations.filter((r) => !sejourSansVoyageur(r) || !clients.some((c) => c.checkIn < r.checkOut && r.checkIn < c.checkOut));
  const nuits = Array.from({ length: nbJours }, (_, i) => isoDe(i + 1));
  const louees = nuits.filter((iso) => clients.some((r) => r.checkIn <= iso && iso < r.checkOut)).length;
  const bloquees = nuits.filter((iso) => sejours.some((r) => sejourSansVoyageur(r) && r.checkIn <= iso && iso < r.checkOut)).length;
  const selection = sejours.find((r) => r.id === choisi);
  const jjmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  // Une ligne par semaine (lundi → dimanche) ; les jours hors du mois restent vides.
  const semaines = Array.from({ length: Math.ceil((vides + nbJours) / 7) }, (_, s) => Array.from({ length: 7 }, (_, c) => s * 7 + c - vides + 1));
  const ecart = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86400000);

  return (
    <section className="rounded-xl border bg-card p-2 sm:p-4" aria-label="Calendrier">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" disabled={decalage <= -5} onClick={() => setDecalage((d) => d - 1)} className="disabled:opacity-30 flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted" aria-label="Mois précédent">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-center">
          <p className="font-semibold leading-tight">
            {MOIS[mois]} {annee}
          </p>
          <p className="text-xs text-muted-foreground">
            {louees} nuit{louees > 1 ? "s" : ""} louée{louees > 1 ? "s" : ""} sur {nbJours}
            {bloquees > 0 ? ` · ${bloquees} bloquée${bloquees > 1 ? "s" : ""}` : ""}
          </p>
        </div>
        <button type="button" disabled={decalage >= 11} onClick={() => setDecalage((d) => d + 1)} className="disabled:opacity-30 flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted" aria-label="Mois suivant">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7">
        {JOURS.map((j) => (
          <p key={j} className="pb-1 text-center text-[0.6875rem] font-medium uppercase text-muted-foreground">
            {j}
          </p>
        ))}
      </div>
      {semaines.map((semaine, s) => {
        const debutSemaine = isoDe(semaine[0]);
        // Barre d'un séjour : du milieu du jour d'arrivée au milieu du jour de départ, coupée aux
        // bords de la semaine et du mois (positions en jours depuis le lundi).
        const barres = sejours.flatMap((r) => {
          const gauche = Math.max(ecart(debutSemaine, r.checkIn) + 0.5, 0, ecart(debutSemaine, isoDe(1)));
          const droite = Math.min(ecart(debutSemaine, r.checkOut) + 0.5, 7, ecart(debutSemaine, isoDe(nbJours)) + 1);
          return droite > gauche ? [{ r, gauche, largeur: droite - gauche }] : [];
        });
        return (
          <div key={s} className="relative grid grid-cols-7 border-t">
            {semaine.map((jour, c) => {
              if (jour < 1 || jour > nbJours) return <div key={c} />;
              const iso = isoDe(jour);
              const tarif = tarifs.get(iso);
              const louee = sejours.some((r) => r.checkIn <= iso && iso < r.checkOut);
              return (
                <div key={c} className="flex h-16 flex-col items-center justify-between py-1 sm:h-20">
                  <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-xs font-medium tabular-nums", iso === aujourdhui && "bg-foreground text-background", iso < aujourdhui && "text-muted-foreground")}>{jour}</span>
                  <span className="text-[0.625rem] tabular-nums text-muted-foreground sm:text-xs">
                    {louee || iso < aujourdhui ? "" : tarif?.unbookable ? "fermé" : tarif?.price ? `${Math.round(tarif.price)} ${unite}` : ""}
                  </span>
                </div>
              );
            })}
            {barres.map(({ r, gauche, largeur }) => (
              <button
                type="button"
                onClick={() => setChoisi((v) => (v === r.id ? null : r.id))}
                key={r.id}
                title={`${r.guestName}${r.canal ? ` · ${r.canal}` : ""}`}
                style={{ left: `calc(${(gauche / 7) * 100}% + 1px)`, width: `calc(${(largeur / 7) * 100}% - 2px)` }}
                className={cn("absolute top-7 h-6 overflow-hidden whitespace-nowrap rounded-md px-1.5 text-left text-[0.6875rem] font-semibold leading-6 sm:top-9 sm:text-xs", couleur(r.canal, sejourSansVoyageur(r)))}
              >
                {largeur >= 2 ? r.guestName : largeur >= 0.9 ? r.guestName.split(" ")[0] : r.guestName.charAt(0)}
              </button>
            ))}
          </div>
        );
      })}
      {selection ? (
        <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="font-semibold">{selection.guestName}</span> · {jjmm(selection.checkIn)} → {jjmm(selection.checkOut)}
          {selection.canal ? ` · ${selection.canal}` : ""}
        </p>
      ) : null}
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
