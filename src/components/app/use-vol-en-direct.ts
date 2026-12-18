"use client";

import { useEffect, useRef, useState } from "react";
import { rafraichirVol } from "@/lib/actions/vols";
import type { VolReservation } from "@/lib/vols";

// Garde le vol à jour tant que l'écran est ouvert : une demande toutes les 60 s au serveur, qui ne
// réinterroge FlightAware que si sa dernière réponse est trop ancienne. Rien avant 48 h de
// l'arrivée (FlightAware ne publie pas plus loin) ni 12 h après.
export function useVolEnDirect(reservationId: string, initial: VolReservation | null, arriveeMs: number) {
  const [vol, setVol] = useState<VolReservation | null>(initial);
  const enCours = useRef(false);
  const aUnNumero = Boolean(vol?.numero);

  useEffect(() => {
    if (!aUnNumero) return;
    let arrete = false;
    const tour = async () => {
      const maintenant = Date.now();
      if (document.visibilityState === "hidden" || enCours.current) return;
      if (arriveeMs - maintenant > 48 * 3600_000 || maintenant - arriveeMs > 12 * 3600_000) return;
      enCours.current = true;
      try {
        const v = await rafraichirVol(reservationId);
        if (!arrete && v) setVol(v);
      } catch {
        /* réseau coupé : on réessaie au prochain tour */
      } finally {
        enCours.current = false;
      }
    };
    void tour();
    const i = setInterval(tour, 60_000);
    return () => { arrete = true; clearInterval(i); };
  }, [reservationId, arriveeMs, aUnNumero]);

  return { vol, setVol };
}
