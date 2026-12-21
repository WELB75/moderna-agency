import type { SVGProps } from "react";

// Icônes de type de logement dessinées pour l'app (2026-12-21, Kamel : « il faut avoir des icônes
// propres d'une villa et d'un appartement, et non d'une maison et d'un immeuble »). Même trait que
// les icônes Lucide du reste de l'app (grille 24, bouts ronds), pour qu'elles se mélangent sans
// accroc :
// - villa : la villa à toit plat, son palmier et l'eau de la piscine ;
// - appartement : une résidence, fenêtres à l'étage, rangée de balcons et porte d'entrée en bas.
//   2026-12-21, Fouad : la première version (porte-fenêtre et balcon seuls) ne se lisait pas
//   comme un appartement ; choisie parmi quatre propositions (porte, salon, résidence, clé).
type Props = SVGProps<SVGSVGElement>;

function Base({ children, strokeWidth = 1.6, ...props }: Props) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {children}
    </svg>
  );
}

export function IconeVilla(props: Props) {
  return (
    <Base {...props}>
      {/* Palmier */}
      <path d="M5 16.5V8.5" />
      <path d="M5 8.5C4.1 6.8 2.7 6.3 1.2 6.9" />
      <path d="M5 8.5c.9-1.7 2.3-2.2 3.8-1.6" />
      <path d="M5 8.5V5.2" />
      {/* Villa à toit plat */}
      <path d="M9.5 9h13" />
      <path d="M11 9v7.5h10V9" />
      <path d="M14.5 16.5V13h3v3.5" />
      {/* Piscine */}
      <path d="M2 20.5c1.6-1.1 3.3-1.1 5 0s3.4 1.1 5 0 3.4-1.1 5 0 3.4 1.1 5 0" />
    </Base>
  );
}

export function IconeAppartement(props: Props) {
  return (
    <Base {...props}>
      {/* Résidence */}
      <path d="M4 21V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v16" />
      <path d="M2.5 21h19" />
      {/* Fenêtres de l'étage */}
      <rect x="7" y="7" width="3.5" height="3.5" rx=".5" />
      <rect x="13.5" y="7" width="3.5" height="3.5" rx=".5" />
      {/* Balcons */}
      <path d="M6 13.5h12M7 13.5v2.5M10 13.5v2.5M14 13.5v2.5M17 13.5v2.5" />
      {/* Porte d'entrée */}
      <path d="M10.5 21v-3h3v3" />
    </Base>
  );
}
