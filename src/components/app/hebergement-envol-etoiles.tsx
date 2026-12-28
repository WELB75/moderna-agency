"use client";

import { useEffect, useRef } from "react";
import { Ascension, Etoiles, SurMarrakech } from "@/components/app/decor-ciel";
import { Logo } from "@/components/app/logo";

// Paiement reçu (Kamel, 2026-12-25) : deuxième étape du voyage. Avant le paiement, le logo traverse
// les nuages ; après, il décolle de Marrakech et on monte avec lui jusque dans l'espace. L'écran
// s'efface ensuite sur la carte de confirmation. Un appui n'importe où passe l'animation.

const DUREE_MS = 7000;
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
    <div onClick={() => fin.current()} className="heb-espace fixed inset-0 z-[80] cursor-pointer overflow-hidden bg-gradient-to-b from-[#010208] via-[#040716] to-[#0b1230]" role="status" aria-live="assertive">
      <div className="asc-etoiles absolute inset-0"><Etoiles /></div>
      <Ascension />
      <SurMarrakech>
        <div className="heb-fusee relative">
          <span className="heb-trainee absolute left-1/2 top-[88%] h-[26vh] w-8 -translate-x-1/2 bg-[radial-gradient(50%_60%_at_50%_30%,rgba(255,255,255,0.85),rgba(255,179,209,0.35)_55%,transparent_100%)]" />
          <span className="relative block rounded-[18px] shadow-[0_0_28px_6px_rgba(255,190,215,0.55)]"><Logo size={64} /></span>
        </div>
      </SurMarrakech>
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
