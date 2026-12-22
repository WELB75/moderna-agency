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
//
// 2026-12-21, Kamel, devant deux tuiles voisines (un départ sans piste, une arrivée avec) : « je
// veux que ce soit symétrique, faut toujours un avion même si c'est départ, tu le fais dans l'autre
// sens et en orange. L'avion de départ, faut une meilleure animation, comme s'il volait vers le
// haut avec un peu de fumée, et celui de l'arrivée en vert comme l'arrivée, incliné en mode
// atterrissage. » Donc deux sens, en miroir l'un de l'autre :
// - arrivée : l'avion vert va vers la droite, nez vers le bas, et descend sur « RAK » à droite ;
// - départ : en orange, « RAK » est à droite aussi (voir plus bas).
// Le même jour, devant le résultat sur son téléphone : « la fumée c'est pour les deux. Par contre
// c'est pas logique pour les départs, ça va rejoindre un avion : ça fait deux avions, un statique
// et l'autre en mouvement. RAK pour un départ, au pire faut remplacer par une voiture ? Genre il
// va bientôt prendre l'avion via l'aéroport. Je te laisse réfléchir à la meilleure solution. »
// Un seul avion par piste, donc, et une histoire qui se lit dans l'ordre :
// 2026-12-22, Kamel, devant la voiture qui « roulait à contre-sens » : « c'est la voiture qui va vers
// l'avion ; l'avion reste au terminal de RAK à droite et la voiture part de gauche pour se retrouver
// à droite ». Le départ n'est donc plus en miroir : comme l'arrivée, tout avance de gauche à
// droite et « RAK » est à droite ; la voiture roule capot en avant, l'avion attend nez à droite,
// sa fumée derrière lui.
// - départ : c'est une VOITURE qui roule vers l'aéroport à mesure que le départ approche ; à
//   « RAK » l'attend son avion, cabré, moteurs en route (c'est lui qui est animé et qui fume, à la
//   place de la petite icône fixe de décollage) ;
// - arrivée : l'avion laisse lui aussi sa fumée derrière lui.
// Animations dans globals.css (tirets qui défilent, descente, montée, fumée, roulis de la
// voiture), coupées si l'appareil demande moins de mouvement.
const FENETRE_MS = 7 * 24 * 3600 * 1000;

// La voiture du départ : silhouette pleine, comme l'avion, pour se lire en tout petit ; les vitres
// et le creux des roues reprennent le fond de la tuile. Dessinée capot à droite, elle roule vers la
// droite, sans être retournée.
function Voiture({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path fill="currentColor" d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.400.900l-1.400 2.900A3.700 3.700 0 0 0 2 12v4c0 .600.400 1 1 1Z" />
      <path fill="var(--card)" stroke="none" d="M5.600 8.600h3.200v2.200H4.500ZM10.300 8.600h1.900l2.100 2.200h-4Z" />
      <circle cx="7" cy="17" r="2" fill="var(--card)" />
      <circle cx="17" cy="17" r="2" fill="var(--card)" />
    </svg>
  );
}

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
  // Position de l'avion (ou de la voiture) sur la piste, depuis la gauche : même sens au départ et à l'arrivée.
  const position = `${avancement * 100}%`;
  const fait = `${avancement * 100}%`;

  const fumee = (classe?: string) => (
    <span className={cn("piste-vol-fumee", classe)} aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );

  // Le repère au bout de la piste, à droite. Arrivée : l'icône d'atterrissage et « RAK ». Départ :
  // l'avion qui attend le voyageur, nez à droite — le seul avion de la piste, cabré, avec sa fumée
  // derrière lui tant que le départ n'a pas eu lieu — puis « RAK ».
  const repere = (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-[0.625rem] font-semibold tracking-[0.12em]", fini ? teinte.repere : "text-muted-foreground")}>
      {depart ? (
        <>
          <span className={cn("relative ml-2.5 mr-0.5 block", teinte.avion)}>
            {!fini ? fumee("piste-vol-fumee-depart") : null}
            <span className={cn("block", !fini && "piste-vol-decolle")}>
              <Plane className="h-4 w-4 rotate-[23deg] fill-current" strokeWidth={1.5} />
            </span>
          </span>
          RAK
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
      <div className="relative h-5 min-w-0 flex-1">
        {/* Le chemin déjà fait : trait plein, derrière l'avion ou la voiture. */}
        <div className={cn("absolute left-0 top-1/2 h-px -translate-y-1/2", teinte.trait)} style={{ width: fait }} />
        {/* Le chemin restant : tirets qui avancent vers l'aéroport. */}
        {!fini ? <div className="piste-vol-tirets absolute right-0 top-1/2 h-px -translate-y-1/2" style={{ left: fait }} /> : null}
        {/* Ce qui avance sur la piste. Arrivée : l'avion, nez à droite, incliné vers le sol, sa
            fumée derrière lui ; posé, il est à plat et immobile. Départ : la voiture qui emmène le
            voyageur à l'aéroport, les roues sur le trait. */}
        {depart ? (
          <span className={cn("absolute top-1/2 -translate-x-1/2 -translate-y-[80%]", teinte.avion)} style={{ left: position }}>
            <span className={cn("block", !fini && "piste-vol-roule")}>
              <Voiture className="h-[1.125rem] w-[1.125rem]" />
            </span>
          </span>
        ) : (
          <span className={cn("absolute top-1/2 -translate-x-1/2 -translate-y-1/2", teinte.avion)} style={{ left: position }}>
            {!fini ? fumee("piste-vol-fumee-arrivee") : null}
            <span className={cn("block", !fini && "piste-vol-atterrit")}>
              <Plane className={cn("h-4 w-4 fill-current", fini ? "rotate-45" : "rotate-[62deg]")} strokeWidth={1.5} />
            </span>
          </span>
        )}
      </div>
      {repere}
    </div>
    {reel && vol ? <TableauVol vol={reel} numero={vol.numero} compact className="mt-2" /> : null}
    </div>
  );
}
