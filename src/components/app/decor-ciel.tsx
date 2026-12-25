// Décor des animations du logo Superhosts : nuages, étoiles et Terre. Partagé par le site des
// hébergements (envoi, paiement reçu) et le lancement de l'app. Volontairement sans « use client » :
// le lancement s'affiche avant que le JavaScript soit chargé.

function Nuage({ className, style }: { className: string; style: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 120 60" aria-hidden className={`heb-envol-nuage absolute top-0 ${className}`} style={style}>
      <path d="M28 52a19 19 0 1 1 7-36.7A27 27 0 0 1 86 20a16.5 16.5 0 1 1 4 32z" fill="#fff" />
    </svg>
  );
}

const NUAGES: { className: string; style: React.CSSProperties }[] = [
  { className: "left-[4%] w-40 opacity-95", style: { animation: "heb-nuage 2.6s linear -0.4s infinite", ["--heb-dx" as string]: "-6vw" } },
  { className: "right-[2%] w-56 opacity-90", style: { animation: "heb-nuage 3.4s linear -1.9s infinite", ["--heb-dx" as string]: "8vw" } },
  { className: "left-[30%] w-28 opacity-80", style: { animation: "heb-nuage 2.1s linear -1.1s infinite", ["--heb-dx" as string]: "4vw" } },
  { className: "right-[26%] w-36 opacity-85", style: { animation: "heb-nuage 2.9s linear -2.5s infinite", ["--heb-dx" as string]: "-5vw" } },
  { className: "left-[-8%] w-64 opacity-90", style: { animation: "heb-nuage 3.8s linear -3.1s infinite", ["--heb-dx" as string]: "10vw" } },
];

export function Nuages() {
  return <>{NUAGES.map((n, k) => <Nuage key={k} {...n} />)}</>;
}

// Positions fixes (pas de hasard) : même rendu côté serveur et côté navigateur.
const ETOILES = Array.from({ length: 70 }, (_, k) => ({
  x: (k * 61.803) % 100,
  y: (k * 37.17 + (k % 7) * 3.1) % 74,
  taille: k % 11 === 0 ? 3 : k % 3 === 0 ? 2 : 1.25,
  delai: -((k * 0.73) % 4),
}));

export function Etoiles({ nombre = ETOILES.length }: { nombre?: number }) {
  return (
    <div className="heb-etoiles absolute inset-0" aria-hidden>
      {ETOILES.slice(0, nombre).map((e, k) => (
        <span key={k} className="heb-etoile absolute rounded-full bg-white" style={{ left: `${e.x}%`, top: `${e.y}%`, width: e.taille, height: e.taille, animationDelay: `${e.delai}s` }} />
      ))}
    </div>
  );
}

export function Terre() {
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
