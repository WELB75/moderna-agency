"use client";

import { useEffect, useRef } from "react";
import { Etoiles, Terre } from "@/components/app/decor-ciel";
import { Logo } from "@/components/app/logo";

// Paiement reçu (Kamel, 2026-12-25) : deuxième étape du voyage. Avant le paiement, le logo traverse
// les nuages ; après, il quitte la Terre (en bas de l'écran) et file vers les étoiles. L'écran
// s'efface ensuite sur la carte de confirmation. Un appui n'importe où passe l'animation.

const DUREE_MS = 6200;
const DUREE_CALME_MS = 3200;

export function EnvolEtoiles({ onFin }: { onFin: () => void }) {
  const fin = useRef(onFin);
  useEffect(() => { fin.current = onFin; }, [onFin]);
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => fin.current(), calme ? DUREE_CALME_MS : DUREE_MS);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = avant;
    };
  }, []);
  return (
    <div onClick={() => fin.current()} className="heb-espace fixed inset-0 z-[80] cursor-pointer overflow-hidden bg-gradient-to-b from-[#03040f] via-[#0a0f2c] to-[#1c2a5c]" role="status" aria-live="assertive">
      <Etoiles />
      <Terre />
      <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
        <div className="heb-fusee relative">
          <span className="heb-trainee absolute left-1/2 top-[88%] h-[34vh] w-10 -translate-x-1/2 rounded-full bg-gradient-to-b from-white/90 via-[#ffb3d1]/50 to-transparent blur-md" />
          <span className="relative block drop-shadow-[0_0_26px_rgba(255,190,215,0.6)]"><Logo size={96} /></span>
        </div>
      </div>
      <svg viewBox="0 0 32 32" className="heb-arrivee absolute left-1/2 top-[15%] -ml-6 size-12 drop-shadow-[0_0_16px_rgba(255,255,255,0.95)]" aria-hidden>
        <path d="M16 1l3 12 12 3-12 3-3 12-3-12-12-3 12-3z" fill="#fff" />
      </svg>
      <div className="heb-recu absolute inset-x-0 top-[34%] z-10 px-8 text-center text-white">
        <p className="text-[1.75rem] font-semibold leading-tight">C&apos;est bien reçu !</p>
        <p className="mx-auto mt-2.5 max-w-xs text-balance text-base leading-snug text-white/85">Votre demande et votre paiement sont bien arrivés. Notre équipe revient vers vous très vite.</p>
      </div>
    </div>
  );
}
