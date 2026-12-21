import type { SVGProps } from "react";

// Icônes de type de logement dessinées pour l'app (2026-12-21, Kamel : « il faut avoir des icônes
// propres d'une villa et d'un appartement, et non d'une maison et d'un immeuble »). Même trait que
// les icônes Lucide du reste de l'app (grille 24, bouts ronds), pour qu'elles se mélangent sans
// accroc :
// - villa : la villa à toit plat, son palmier et l'eau de la piscine ;
// - appartement : la porte-fenêtre et son balcon.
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
      {/* Porte-fenêtre */}
      <path d="M7.5 13V5.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V13" />
      <path d="M12 3.5V13" />
      {/* Balcon */}
      <path d="M3.5 13h17" />
      <path d="M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13" />
      <path d="M9.5 13v7M14.5 13v7" />
    </Base>
  );
}
