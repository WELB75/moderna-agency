"use client";

import { useEffect, useState } from "react";
import { Plane, PlaneLanding, PlaneTakeoff } from "lucide-react";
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
//
// 2026-12-21, Kamel, devant deux tuiles voisines (un départ sans piste, une arrivée avec) : « je
// veux que ce soit symétrique, faut toujours un avion même si c'est départ, tu le fais dans l'autre
// sens et en orange. L'avion de départ, faut une meilleure animation, comme s'il volait vers le
// haut avec un peu de fumée, et celui de l'arrivée en vert comme l'arrivée, incliné en mode
// atterrissage. » Donc deux sens, en miroir l'un de l'autre :
// - arrivée : l'avion vert va vers la droite, nez vers le bas, et descend sur « RAK » à droite ;
// - départ : « RAK » est à gauche, l'avion orange roule vers lui depuis la droite à mesure que le
//   départ approche, nez vers le haut, et laisse de petites bouffées de fumée derrière lui.
// Animations dans globals.css (tirets qui défilent, descente, montée, fumée), coupées si
// l'appareil demande moins de mouvement.
const FENETRE_MS = 7 * 24 * 3600 * 1000;

const TEINTES = {
  arrivee: { avion: "text-emerald-600 dark:text-emerald-400", trait: "bg-emerald-500/70", repere: "text-emerald-700 dark:text-emerald-400" },
  depart: { avion: "text-orange-500 dark:text-orange-400", trait: "bg-orange-500/70", repere: "text-orange-600 dark:text-orange-400" },
  // Séjour propriétaire ou blocage (travaux...) : même teinte que leur pastille sur la carte.
  jaune: { avion: "text-amber-500", trait: "bg-amber-500/70", repere: "text-amber-600 dark:text-amber-400" },
} as const;

// sens : « arrivee » (par défaut) ou « depart » ; quand : l'heure d'arrivée ou de départ.
// Avec un numéro de vol suivi par FlightAware (volInitial, arrivées seulement), l'avion reprend la
// vraie position, l'heure d'arrivée réelle et le retard ; sans, la piste simulée.
export function PisteVol({ quand, sens = "arrivee", className, jaune = false, reservationId, volInitial = null }: { quand: Date; sens?: "arrivee" | "depart"; className?: string; jaune?: boolean; reservationId?: string; volInitial?: VolReservation | null }) {
  const depart = sens === "depart";
  const suivi = !depart && reservationId ? reservationId : "";
  const { vol } = useVolEnDirect(suivi, suivi ? volInitial : null, quand.getTime());
  const reel = vol?.donnees ?? null;
  const [now, setNow] = useState(() => nowInMorocco());
  useEffect(() => {
    const i = setInterval(() => setNow(nowInMorocco()), 60_000);
    return () => clearInterval(i);
  }, []);

  const etatReel = reel ? etatVol(reel) : null;
  const reste = quand.getTime() - now.getTime();
  // Arrivé (posé) ou parti : l'avion est au bout de la piste, à l'arrêt.
  const fini = etatReel ? etatReel === "atterri" : reste <= 0;
  // 4 % au départ pour que l'avion reste entier dans la carte ; au bout de la piste, 97 % : il
  // s'arrête juste avant le repère « RAK », sans le chevaucher.
  const avancement = fini ? 0.97 : reel ? Math.min(0.96, Math.max(0.04, progressionVol(reel, now.getTime()))) : Math.min(0.96, Math.max(0.04, 1 - reste / FENETRE_MS));
  const retard = reel ? retardArriveeMin(reel) : null;
  const heureArrivee = reel ? hhmmMaroc(new Date(arriveeMs(reel)).toISOString()) : null;
  const teinte = TEINTES[jaune ? "jaune" : sens];
  // Position de l'avion sur la piste, depuis la gauche : en miroir pour un départ.
  const position = `${(depart ? 1 - avancement : avancement) * 100}%`;
  const fait = `${avancement * 100}%`;

  const repere = (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-[0.625rem] font-semibold tracking-[0.12em]", fini ? teinte.repere : "text-muted-foreground")}>
      {depart ? (
        <>
          RAK
          <PlaneTakeoff className="h-3 w-3" />
        </>
      ) : (
        <>
          <PlaneLanding className="h-3 w-3" />
          RAK
        </>
      )}
      {heureArrivee ? <span className={cn("tracking-normal tabular-nums", retard !== null && retard >= 15 ? "text-amber-600 dark:text-amber-400" : "")}>{heureArrivee}{retard !== null && retard >= 15 ? ` +${retard}` : ""}</span> : null}
    </span>
  );

  return (
    <div className={className} suppressHydrationWarning>
    <div className="flex items-center gap-2" aria-hidden>
      {depart ? repere : null}
      <div className="relative h-5 min-w-0 flex-1">
        {/* Le chemin déjà fait : trait plein, derrière l'avion. */}
        <div className={cn("absolute top-1/2 h-px -translate-y-1/2", depart ? "right-0" : "left-0", teinte.trait)} style={{ width: fait }} />
        {/* Le chemin restant : tirets qui avancent vers Marrakech. */}
        {!fini ? <div className={cn("piste-vol-tirets absolute top-1/2 h-px -translate-y-1/2", depart ? "piste-vol-tirets-retour left-0" : "right-0")} style={depart ? { right: fait } : { left: fait }} /> : null}
        {/* L'avion, collé à l'avancement. Arrivée : nez à droite, incliné vers le sol. Départ : nez
            à gauche, cabré, avec sa fumée. Au bout de la piste, il est à plat et immobile. */}
        <span className={cn("absolute top-1/2 -translate-x-1/2 -translate-y-1/2", teinte.avion)} style={{ left: position }}>
          {depart && !fini ? (
            <span className="piste-vol-fumee" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          ) : null}
          <span className={cn("block", !fini && (depart ? "piste-vol-decolle" : "piste-vol-atterrit"))}>
            <Plane className={cn("h-4 w-4 fill-current", depart ? (fini ? "rotate-[225deg]" : "rotate-[247deg]") : fini ? "rotate-45" : "rotate-[62deg]")} strokeWidth={1.5} />
          </span>
        </span>
      </div>
      {depart ? null : repere}
    </div>
    {reel && vol ? <TableauVol vol={reel} numero={vol.numero} compact className="mt-2" /> : null}
    </div>
  );
}
