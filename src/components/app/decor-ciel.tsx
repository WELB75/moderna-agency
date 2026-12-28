import { CARTE_HAUTEUR, MARRAKECH, MAROC, VOISINS } from "@/components/app/carte-maroc-traces";

// Décor des animations du logo Superhosts : nuages, étoiles et carte du Maroc. Partagé par le site des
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

// La carte du Maroc, pays bien détaché de ses voisins (Kamel, 2026-12-28 : « qu'on voit bien le Maroc
// et que l'étoile superhosts décolle de là-bas »). `children` est posé exactement sur Marrakech :
// c'est le point de départ de l'envol, quelle que soit la taille de l'écran.
export function CarteMaroc({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div className={`absolute left-1/2 top-[46%] w-[min(94vw,54vh,38rem)] -translate-x-1/2 ${className ?? ""}`} aria-hidden>
      <div className="carte-zoom relative" style={{ transformOrigin: `${MARRAKECH.x}% ${MARRAKECH.y}%` }}>
        <svg viewBox={`0 0 1000 ${CARTE_HAUTEUR}`} className="block w-full overflow-visible">
          <path d={VOISINS} fill="#232f5c" stroke="#46548c" strokeWidth="2" strokeLinejoin="round" />
          {/* Le contour est dessiné sous le remplissage : seule sa moitié extérieure reste visible. */}
          <path d={MAROC} fill="none" stroke="#ffd9e6" strokeWidth="14" strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 22px rgba(255,150,190,0.85))" }} />
          <path d={MAROC} fill="#9b1c50" stroke="#9b1c50" strokeWidth="1.5" />
        </svg>
      </div>
      <div className="absolute size-0" style={{ left: `${MARRAKECH.x}%`, top: `${MARRAKECH.y}%` }}>
        <span className="carte-onde absolute -left-7 -top-7 size-14 rounded-full border-2 border-white" />
        <span className="absolute -left-1.5 -top-1.5 size-3 rounded-full bg-white shadow-[0_0_12px_4px_rgba(255,255,255,0.7)]" />
        <div className="absolute -left-8 -top-8 size-16">{children}</div>
      </div>
    </div>
  );
}

// Même cadre que la carte, sans la dessiner : pose `children` sur Marrakech, au-dessus d'un autre
// plan (le ciel et ses nuages, dans l'ouverture de l'app).
export function SurMarrakech({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-[46%] w-[min(94vw,54vh,38rem)] -translate-x-1/2" style={{ aspectRatio: `1000 / ${CARTE_HAUTEUR}` }} aria-hidden>
      <div className="absolute size-0" style={{ left: `${MARRAKECH.x}%`, top: `${MARRAKECH.y}%` }}>
        <div className="absolute -left-8 -top-8 size-16">{children}</div>
      </div>
    </div>
  );
}
