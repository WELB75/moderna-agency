"use client";

import { useEffect, useState } from "react";
import { Plane, PlaneLanding } from "lucide-react";
import { nowInMorocco } from "@/lib/now";
import { cn } from "@/lib/utils";
import type { VolReservation } from "@/lib/vols";
import { etatVol, hhmmMaroc, progressionVol, retardArriveeMin, arriveeMs } from "@/lib/vol-etat";
import { useVolEnDirect } from "@/components/app/use-vol-en-direct";
import { TableauVol } from "@/components/app/tableau-vol";

// Piste de vol d'une arrivée (Kamel, 2026-12-10) : « la petite ligne d'avion quand il vole » —
// l'avion avance vers Marrakech à mesure que l'arrivée approche : celui qui arrive demain est
// presque posé, celui de dans six jours vient de décoller. L'échelle est la semaine affichée
// (7 jours) ; au-delà, l'avion reste au départ. Une fois l'heure d'arrivée passée, il est posé.
// Animations dans globals.css (tirets qui défilent, léger tangage), coupées si l'appareil
// demande moins de mouvement.
const FENETRE_MS = 7 * 24 * 3600 * 1000;

// jaune : séjour propriétaire ou blocage (travaux...), même teinte que leur pastille sur la carte.
// Avec un numéro de vol suivi par FlightAware (volInitial), l'avion reprend la vraie position, l'heure
// d'arrivée réelle et le retard ; sans, la piste simulée d'origine.
export function PisteVol({ arrivee, className, jaune = false, reservationId, volInitial = null }: { arrivee: Date; className?: string; jaune?: boolean; reservationId?: string; volInitial?: VolReservation | null }) {
  const { vol } = useVolEnDirect(reservationId ?? "", reservationId ? volInitial : null, arrivee.getTime());
  const reel = vol?.donnees ?? null;
  const [now, setNow] = useState(() => nowInMorocco());
  useEffect(() => {
    const i = setInterval(() => setNow(nowInMorocco()), 60_000);
    return () => clearInterval(i);
  }, []);

  const etatReel = reel ? etatVol(reel) : null;
  const reste = arrivee.getTime() - now.getTime();
  const pose = etatReel ? etatReel === "atterri" : reste <= 0;
  // 4 % au départ pour que l'avion reste entier dans la carte, 100 % une fois posé.
  const avancement = pose ? 1 : reel ? Math.min(0.96, Math.max(0.04, progressionVol(reel, now.getTime()))) : Math.min(0.96, Math.max(0.04, 1 - reste / FENETRE_MS));
  const retard = reel ? retardArriveeMin(reel) : null;
  const heureArrivee = reel ? hhmmMaroc(new Date(arriveeMs(reel)).toISOString()) : null;

  return (
    <div className={className} suppressHydrationWarning>
    <div className="flex items-center gap-2" aria-hidden>
      <div className="relative h-4 min-w-0 flex-1">
        {/* Le chemin déjà fait : trait plein. */}
        <div className={cn("absolute left-0 top-1/2 h-px -translate-y-1/2", pose ? "bg-emerald-500/70" : jaune ? "bg-amber-500/70" : "bg-primary/60 dark:bg-pink-300/60")} style={{ width: `${avancement * 100}%` }} />
        {/* Le chemin restant : tirets qui avancent vers Marrakech. */}
        {!pose ? <div className="piste-vol-tirets absolute right-0 top-1/2 h-px -translate-y-1/2" style={{ left: `${avancement * 100}%` }} /> : null}
        {/* L'avion, collé à l'avancement : sa pointe regarde vers la droite. */}
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${avancement * 100}%` }}>
          <Plane className={cn("h-3.5 w-3.5 rotate-45 fill-current", pose ? "text-emerald-600 dark:text-emerald-400" : jaune ? "piste-vol-avion text-amber-500" : "piste-vol-avion text-primary dark:text-pink-300")} />
        </span>
      </div>
      <span className={cn("inline-flex shrink-0 items-center gap-1 text-[0.625rem] font-semibold tracking-[0.12em]", pose ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
        <PlaneLanding className="h-3 w-3" />
        RAK
        {heureArrivee ? <span className={cn("font-mono tracking-normal", retard !== null && retard >= 15 ? "text-amber-600 dark:text-amber-400" : "")}>{heureArrivee}{retard !== null && retard >= 15 ? ` +${retard}` : ""}</span> : null}
      </span>
    </div>
    {reel && vol ? <TableauVol vol={reel} numero={vol.numero} compact className="mt-2" /> : null}
    </div>
  );
}
