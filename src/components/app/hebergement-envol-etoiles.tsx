"use client";

import { useEffect, useRef } from "react";
import { Logo } from "@/components/app/logo";

// Paiement reçu (Kamel, 2026-12-25) : deuxième étape du voyage. Avant le paiement, le logo traverse
// les nuages ; après, il quitte la Terre (en bas de l'écran) et file vers les étoiles. L'écran
// s'efface ensuite sur la carte de confirmation. Un appui n'importe où passe l'animation.

const DUREE_MS = 6200;
const DUREE_CALME_MS = 3200;

// Positions fixes (pas de hasard) : même rendu côté serveur et côté navigateur.
const ETOILES = Array.from({ length: 70 }, (_, k) => ({
  x: (k * 61.803) % 100,
  y: (k * 37.17 + (k % 7) * 3.1) % 74,
  taille: k % 11 === 0 ? 3 : k % 3 === 0 ? 2 : 1.25,
  delai: -((k * 0.73) % 4),
}));

function Terre() {
  return (
    <div className="absolute left-1/2 top-[74%] aspect-square w-[max(190vw,60rem)] max-w-[110rem] -translate-x-1/2" aria-hidden>
      <div className="absolute inset-0 rounded-full shadow-[0_0_70px_16px_rgba(110,185,255,0.55),0_0_180px_60px_rgba(70,140,255,0.28)]" />
      <svg viewBox="0 0 1000 1000" className="absolute inset-0 size-full">
        <defs>
          <radialGradient id="heb-ocean" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0b2f63" />
            <stop offset="78%" stopColor="#15599f" />
            <stop offset="95%" stopColor="#3f97d9" />
            <stop offset="100%" stopColor="#a5dcff" />
          </radialGradient>
          <linearGradient id="heb-nuit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#04081c" stopOpacity="0" />
            <stop offset="26%" stopColor="#04081c" stopOpacity="0.62" />
          </linearGradient>
          <clipPath id="heb-globe"><circle cx="500" cy="500" r="499" /></clipPath>
        </defs>
        <g clipPath="url(#heb-globe)">
          <circle cx="500" cy="500" r="500" fill="url(#heb-ocean)" />
          <g className="heb-terre-tourne">
            {/* Europe, péninsule ibérique et îles */}
            <path d="M470 62l16-14 20 3 8-15 24-8 30 6 34-3 42 14 30 24-8 15-28 3-15 15-22-5-7 13-15-9-14-17-13 3 15 22-9 4-22-24-20 1-13 16-22 6-15-9z" fill="#5d9b62" />
            <path d="M462 34l11-13 10 5-3 17-13 5zM446 40l9-3 1 10-9 3z" fill="#6aa86d" />
            {/* Afrique du Nord et de l'Ouest */}
            <path d="M452 116l27-13 38-5 23 6 5 13 28 9 13-8 40 7 22 5 14 30 25 42-9 14 34 5-12 32-38 44-8 42-30 48-34 14-20-42-7-52-25-26-52 2-36-27-14-35 8-39z" fill="#c9a869" />
            <path d="M428 208l40 8 60 2 70 6 50 4-12 24-34 36-8 42-30 48-34 14-20-42-7-52-25-26-40 2-28-20z" fill="#6f9f58" />
            {/* Amériques, à l'ouest */}
            <path d="M150 170l40-46 48-34 40-12 16 14-26 22 10 16-34 26-12 32-32 22-6 36-26-10-22-34z" fill="#5d9b62" />
            <path d="M306 52l34-18 22 6-10 22-32 14z" fill="#eaf4f8" />
            {/* Asie, à l'est */}
            <path d="M676 62l46 12 58 34 62 56 40 58-20 34-40-8-18 38-26-34-34-10-22-34-36-6-20-36 14-26-20-26z" fill="#7aa562" />
          </g>
          <g className="heb-terre-nuages" fill="none" stroke="#fff" strokeLinecap="round" opacity="0.5">
            <path d="M300 92q50-26 104-22" strokeWidth="9" />
            <path d="M330 112q36-16 66-14" strokeWidth="6" />
            <path d="M560 78q60-6 112 22" strokeWidth="8" />
            <path d="M600 60q36 0 62 12" strokeWidth="5" />
            <path d="M432 178q66-20 130-6" strokeWidth="7" />
            <path d="M690 172q44 18 74 48" strokeWidth="9" />
            <path d="M214 176q30-34 62-48" strokeWidth="7" />
          </g>
          <circle cx="500" cy="500" r="500" fill="url(#heb-nuit)" />
        </g>
        <circle cx="500" cy="500" r="498.5" fill="none" stroke="#d5f0ff" strokeOpacity="0.75" strokeWidth="2" />
      </svg>
    </div>
  );
}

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
      <div className="heb-etoiles absolute inset-0" aria-hidden>
        {ETOILES.map((e, k) => (
          <span key={k} className="heb-etoile absolute rounded-full bg-white" style={{ left: `${e.x}%`, top: `${e.y}%`, width: e.taille, height: e.taille, animationDelay: `${e.delai}s` }} />
        ))}
      </div>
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
