"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

// Tirer la page vers le bas pour la recharger (Kamel, 2026-12-12). Sur l'app installée sur
// l'écran d'accueil, le navigateur ne propose pas ce geste : on le refait ici. C'est un vrai
// rechargement complet, qui récupère aussi la dernière version de l'app après une mise à jour.
// Le geste ne démarre que tout en haut de la page, vers le bas, sans fenêtre ouverte ni zone
// défilante déjà descendue, pour ne jamais gêner le défilement normal ni les carrousels.
const SEUIL = 64;
const MAX = 96;

function zoneDejaDefilee(cible: EventTarget | null): boolean {
  let el = cible instanceof HTMLElement ? cible : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

export function TirerPourRecharger() {
  const [tirage, setTirage] = useState(0);
  const [recharge, setRecharge] = useState(false);
  const depart = useRef<{ x: number; y: number } | null>(null);
  const valeur = useRef(0);

  useEffect(() => {
    function debut(e: TouchEvent) {
      depart.current = null;
      if (e.touches.length !== 1 || window.scrollY > 0) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (zoneDejaDefilee(e.target)) return;
      depart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function mouvement(e: TouchEvent) {
      const d = depart.current;
      if (!d) return;
      const dy = e.touches[0].clientY - d.y;
      const dx = e.touches[0].clientX - d.x;
      // Geste plutôt horizontal, ou remontée : on laisse la main au défilement normal.
      if (Math.abs(dx) > Math.abs(dy) || dy <= 0 || window.scrollY > 0) {
        depart.current = null;
        valeur.current = 0;
        setTirage(0);
        return;
      }
      valeur.current = Math.min(dy * 0.5, MAX);
      setTirage(valeur.current);
    }
    function fin() {
      if (!depart.current) return;
      depart.current = null;
      if (valeur.current >= SEUIL) {
        setRecharge(true);
        window.location.reload();
        return;
      }
      valeur.current = 0;
      setTirage(0);
    }
    window.addEventListener("touchstart", debut, { passive: true });
    window.addEventListener("touchmove", mouvement, { passive: true });
    window.addEventListener("touchend", fin, { passive: true });
    window.addEventListener("touchcancel", fin, { passive: true });
    return () => {
      window.removeEventListener("touchstart", debut);
      window.removeEventListener("touchmove", mouvement);
      window.removeEventListener("touchend", fin);
      window.removeEventListener("touchcancel", fin);
    };
  }, []);

  if (tirage === 0 && !recharge) return null;
  const pret = tirage >= SEUIL;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed left-1/2 top-0 z-[60] flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background shadow-md"
      style={{ transform: `translate(-50%, ${recharge ? 16 : tirage - 20}px)`, opacity: recharge ? 1 : Math.min(1, tirage / 40) }}
    >
      <RefreshCw className={`h-4 w-4 ${recharge ? "animate-spin" : ""} ${pret ? "text-foreground" : "text-muted-foreground"}`} style={recharge ? undefined : { transform: `rotate(${tirage * 4}deg)` }} />
    </div>
  );
}
