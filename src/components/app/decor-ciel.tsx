import { preload } from "react-dom";

// Décor des animations du logo Superhosts : nuages, étoiles et montée depuis le Maroc. Partagé par le site des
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

// La montée depuis le Maroc (Kamel, 2026-12-28 : « la carte doit disparaître progressivement plus on
// monte, on doit finir dans l'espace, ça doit être réaliste »). Images satellite NASA Blue Marble
// (domaine public), même projection pour les deux : le gros plan du Maroc se fond dans le globe,
// qui s'éloigne et s'efface. Tailles en rayons terrestres (--r), réglages dans globals.css (« asc-* »).
const TERRE = "/film/terre.webp";
const GROS_PLAN = "/film/maroc.webp";

// Nuages de la montée : des dégradés déjà flous, qui ne coûtent rien à déplacer.
const VOILES = [
  { gauche: "-18%", largeur: "80vw", duree: "1.9s", retard: "0.5s" },
  { gauche: "52%", largeur: "70vw", duree: "1.7s", retard: "0.8s" },
  { gauche: "14%", largeur: "55vw", duree: "1.5s", retard: "1.1s" },
  { gauche: "-10%", largeur: "65vw", duree: "1.6s", retard: "1.35s" },
  { gauche: "46%", largeur: "85vw", duree: "1.8s", retard: "1.2s" },
];

export function Ascension() {
  preload(TERRE, { as: "image" });
  preload(GROS_PLAN, { as: "image" });
  return (
    <div className="asc absolute inset-0" aria-hidden>
      <div className="asc-monde absolute left-1/2 top-[60%] size-0">
        {/* eslint-disable @next/next/no-img-element -- doit partir avec le HTML, avant le JavaScript */}
        <img src={TERRE} alt="" className="asc-globe absolute left-0 top-0 max-w-none -translate-x-1/2 -translate-y-1/2" style={{ width: "calc(var(--r) * 2.1429)" }} />
        <img src={GROS_PLAN} alt="" className="asc-pres absolute left-0 top-0 max-w-none -translate-x-1/2 -translate-y-1/2" style={{ width: "calc(var(--r) * 0.684)" }} />
        {/* eslint-enable @next/next/no-img-element */}
      </div>
      <div className="asc-brume absolute inset-0 bg-gradient-to-b from-[#7db8ee]/80 via-[#a9d2f5]/35 to-transparent" />
      <div className="asc-nuages absolute inset-0">
        {VOILES.map((v, k) => (
          <span key={k} className="asc-nuage absolute top-0 block" style={{ left: v.gauche, width: v.largeur, height: `calc(${v.largeur} * 0.45)`, animationDuration: v.duree, animationDelay: v.retard }} />
        ))}
      </div>
    </div>
  );
}

// Pose `children` exactement sur Marrakech au moment du décollage.
export function SurMarrakech({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-[calc(60%-9.2vmax)] size-0" aria-hidden>
      <div className="absolute -left-8 -top-8 size-16">{children}</div>
    </div>
  );
}
