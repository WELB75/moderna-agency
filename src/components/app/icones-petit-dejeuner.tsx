import type { ReactNode } from "react";

// Icônes du petit-déjeuner marocain (Kamel, 2026-12-18 : « des icônes propres et minimales »).
// Dessinées au trait comme celles de lucide (grille 24, trait fin, bouts ronds) parce que lucide
// n'a ni msemen, ni baghrir, ni harcha. Confiture, miel, beurre, huile d'olive et Nutella
// partagent le même petit pot, surmonté de ce qu'il contient.

const POT = <path d="M5 13.5h14l-1.1 5a2 2 0 0 1-2 1.5H8.1a2 2 0 0 1-2-1.5z" />;

const TRACES: Record<string, ReactNode> = {
  // Deux galettes carrées empilées, vues de trois quarts.
  msemen: (
    <>
      <path d="M12 4l9 4.5-9 4.5-9-4.5z" />
      <path d="M3 8.5v3l9 4.5 9-4.5v-3" />
      <path d="M3 15.5l9 4.5 9-4.5" />
      <path d="M9.5 8h.01M13 9.5h.01M14 7h.01" />
    </>
  ),
  // Crêpe ronde aux mille trous, vue de dessus.
  baghrir: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <circle cx="9" cy="8.5" r=".9" />
      <circle cx="14.5" cy="7.5" r=".7" />
      <circle cx="16" cy="12" r=".9" />
      <circle cx="11.5" cy="12.5" r=".7" />
      <circle cx="7.5" cy="13.5" r=".8" />
      <circle cx="13" cy="16.5" r=".9" />
      <circle cx="9.5" cy="17" r=".6" />
    </>
  ),
  // Galette de semoule épaisse.
  harcha: (
    <>
      <ellipse cx="12" cy="9.5" rx="8.75" ry="4.5" />
      <path d="M3.25 9.5v4c0 2.5 3.9 4.5 8.75 4.5s8.75-2 8.75-4.5v-4" />
      <path d="M8 8.5h.01M12 7.5h.01M16 8.5h.01M10 10.5h.01M14 10.5h.01" />
    </>
  ),
  // Pile de crêpes, une noisette de beurre dessus.
  crepes: (
    <>
      <ellipse cx="12" cy="8.5" rx="8.5" ry="3.25" />
      <path d="M3.5 8.5v3c0 1.8 3.8 3.25 8.5 3.25s8.5-1.45 8.5-3.25v-3" />
      <path d="M3.5 12v3c0 1.8 3.8 3.25 8.5 3.25s8.5-1.45 8.5-3.25v-3" />
      <path d="M10.5 7.5h3v1.6h-3z" />
    </>
  ),
  // Omelette pliée, sur l'assiette.
  omelette: (
    <>
      <path d="M3.5 13.5c0-4.4 3.8-8 8.5-8s8.5 3.6 8.5 8c0 1.7-1.3 3-3 3h-11a3 3 0 0 1-3-3z" />
      <path d="M7 13c.6-2.4 2.6-4 5-4" />
      <path d="M14.5 12.5h.01M16.5 10.5h.01" />
      <path d="M2.5 19.5h19" />
    </>
  ),
  fromage: (
    <>
      <path d="M3 12.5L13.5 5c4.2.3 7.5 3.5 7.5 7.5v6H3z" />
      <path d="M3 12.5h18" />
      <circle cx="8" cy="15.5" r="1" />
      <circle cx="14.5" cy="16" r=".8" />
      <path d="M12 9.5h.01" />
    </>
  ),
  // Petit pot + deux fruits rouges.
  confiture: (
    <>
      {POT}
      <circle cx="9.8" cy="8.5" r="1.9" />
      <circle cx="14.5" cy="8" r="1.9" />
      <path d="M9.8 6.6c.7-1.8 2-2.8 3.7-3.1.6 1 .9 1.7 1 2.6" />
    </>
  ),
  // Petit pot + alvéole.
  miel: (
    <>
      {POT}
      <path d="M12 3.5l3 1.75v3.5l-3 1.75-3-1.75v-3.5z" />
    </>
  ),
  // Petit pot + plaquette.
  beurre: (
    <>
      {POT}
      <path d="M7.5 10.5v-3l2.5-2h6.5v3l-2.5 2z" />
      <path d="M7.5 7.5H14l2.5-2M14 7.5v3" />
    </>
  ),
  // Petit pot + olive et sa feuille.
  "huile-olive": (
    <>
      {POT}
      <ellipse cx="11" cy="7.8" rx="2.3" ry="2.9" transform="rotate(35 11 7.8)" />
      <path d="M13 5.5c1-1.5 2.5-2.2 4.5-2 .2 2-.7 3.3-2.5 4" />
    </>
  ),
  // Petit pot + noisette.
  nutella: (
    <>
      {POT}
      <path d="M12 3.5c.4 1 1.3 1.5 2.3 2.3a3.6 3.6 0 1 1-4.6 0c1-.8 1.9-1.3 2.3-2.3z" />
      <path d="M9.8 9.3c1.4.6 3 .6 4.4 0" />
    </>
  ),
  // Petit verre à thé, feuille de menthe et vapeur.
  "the-menthe": (
    <>
      <path d="M7.5 10h9l-.9 8.7a1.5 1.5 0 0 1-1.5 1.3H9.9a1.5 1.5 0 0 1-1.5-1.3z" />
      <path d="M7.85 13.5h8.3" />
      <path d="M14 10c-.7-2.2.2-4.2 2.7-5.4 1.2 2.5.3 4.4-2.7 5.4z" />
      <path d="M9.5 7c-.8-.8-.8-1.7 0-2.5" />
    </>
  ),
  // Verre et sa rondelle d'orange.
  "jus-orange": (
    <>
      <path d="M6 8.5h10l-1 10.2a1.5 1.5 0 0 1-1.5 1.3H8.5A1.5 1.5 0 0 1 7 18.7z" />
      <path d="M6.4 12.5h9.2" />
      <path d="M13.3 8.5a3.75 3.75 0 1 1 2.9 3.4" />
      <path d="M17 8.2V4.6M17 8.2l3 1.8M17 8.2l3-1.8" />
    </>
  ),
};


export function IconePetitDej({ cle, className }: { cle: string; className?: string }) {
  const trace = TRACES[cle];
  if (!trace) return null;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {trace}
    </svg>
  );
}
