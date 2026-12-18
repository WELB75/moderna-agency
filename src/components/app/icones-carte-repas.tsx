import type { ReactNode } from "react";

// Icônes de la carte des repas de la cuisinière (Kamel, 2026-12-18 : « des icônes propres et
// minimales », puis « il faut que ça reste cohérent » : petit-déjeuner, plats, accompagnements et
// boissons en ont tous une). Dessinées au trait comme celles de lucide (grille 24, trait fin, bouts
// ronds) parce que lucide n'a ni msemen, ni baghrir, ni tajine. Confiture, miel, beurre, huile
// d'olive et Nutella partagent le même petit pot, surmonté de ce qu'il contient ; les sodas, la
// même canette, sans logo de marque.

const POT = <path d="M5 13.5h14l-1.1 5a2 2 0 0 1-2 1.5H8.1a2 2 0 0 1-2-1.5z" />;
const CANETTE = (
  <>
    <path d="M8.5 4.5h7l1.5 2.5v10l-1.5 2.5h-7L7 17V7z" />
    <path d="M7 7h10M7 17h10" />
  </>
);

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
  // Poulet entier sur son plat.
  "poulet-roti": (
    <>
      <path d="M3.5 14c0-3.3 3.4-6 7.5-6s7.5 2.7 7.5 6c0 1.7-1.3 3-3 3h-9a3 3 0 0 1-3-3z" />
      <path d="M14 9.3c.8-1.6 2-2.8 3.6-3.3M17 11.2c1.3-1 2.7-1.4 4-1.2" />
      <circle cx="18.7" cy="5.5" r="1.1" />
      <circle cx="21.3" cy="9.4" r=".9" />
      <path d="M2.5 20h19" />
    </>
  ),
  // Deux pruneaux et leur feuille : c'est eux qui signent le plat.
  "agneau-pruneaux": (
    <>
      <ellipse cx="8.5" cy="14.5" rx="4.5" ry="5.5" transform="rotate(-20 8.5 14.5)" />
      <ellipse cx="16.5" cy="13" rx="4" ry="5" transform="rotate(20 16.5 13)" />
      <path d="M12.5 8.5c0-2.5 1.2-4.3 3.5-5" />
      <path d="M12.5 8.5c-1.8-.3-3.3-1.5-3.8-3.5 2 0 3.4 1.2 3.8 3.5z" />
    </>
  ),
  // Le plat à tajine et son couvercle.
  tajine: (
    <>
      <circle cx="12" cy="4" r="1.2" />
      <path d="M11.2 5 5.5 14.5h13L12.8 5" />
      <path d="M3 14.5h18v1c0 2.2-1.8 4-4 4H7c-2.2 0-4-1.8-4-4z" />
    </>
  ),
  // Dôme de semoule dans son plat.
  couscous: (
    <>
      <path d="M3 13.5h18c0 3.6-2.9 6.5-6.5 6.5h-5A6.5 6.5 0 0 1 3 13.5z" />
      <path d="M5.5 13.5c.6-3.7 3.3-6.5 6.5-6.5s5.9 2.8 6.5 6.5" />
      <path d="M10 10.5h.01M13.5 9.8h.01M12 12h.01M15 12h.01M9 12.5h.01" />
    </>
  ),
  // Tourte ronde au croisillon, vue de dessus.
  pastilla: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M3.84 8.84 15.16 20.16M8.84 3.84l11.32 11.32M20.16 8.84 8.84 20.16M15.16 3.84 3.84 15.16" />
    </>
  ),
  // Brochette de boulettes.
  kefta: (
    <>
      <path d="M3.5 20.5l2.7-2.7M17.8 6.2l2.7-2.7" />
      <circle cx="8.2" cy="15.8" r="2.6" />
      <circle cx="12" cy="12" r="2.6" />
      <circle cx="15.8" cy="8.2" r="2.6" />
    </>
  ),
  // Pilon marqué par le gril.
  "poulet-grille": (
    <>
      <ellipse cx="9.5" cy="9.5" rx="6.3" ry="4.8" transform="rotate(-45 9.5 9.5)" />
      <path d="M13.7 13.7l3.8 3.8" />
      <circle cx="19" cy="17.3" r="1.2" />
      <circle cx="17.3" cy="19" r="1.2" />
      <path d="M7 9l3-3M9.5 11.5l3-3" />
    </>
  ),
  // Plat à four, croûte dorée, encore fumant.
  gratin: (
    <>
      <path d="M4 11.5h16V15a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 15z" />
      <path d="M4 13H2.5M20 13h1.5" />
      <path d="M4 11.5c1.3-2 2.7-2 4 0 1.3-2 2.7-2 4 0 1.3-2 2.7-2 4 0 1.3-2 2.7-2 4 0" />
      <path d="M9.5 6c-.8-.8-.8-1.7 0-2.5M14.5 6c-.8-.8-.8-1.7 0-2.5" />
    </>
  ),
  // Bol de pâtes et sa fourchette.
  "pates-bolognaise": (
    <>
      <path d="M3 13h18c0 3.9-3.1 7-7 7h-4c-3.9 0-7-3.1-7-7z" />
      <path d="M5.5 13c0-3 2.9-5.5 6.5-5.5s6.5 2.5 6.5 5.5" />
      <path d="M8.5 13c0-1.7 1.6-3 3.5-3s3.5 1.3 3.5 3" />
      <path d="M19.5 3.5 14 9" />
    </>
  ),
  // Saladier, tomate et feuille.
  "salade-marocaine": (
    <>
      <path d="M3 12.5h18c0 4.1-3.4 7.5-7.5 7.5h-3A7.5 7.5 0 0 1 3 12.5z" />
      <circle cx="8.5" cy="8.5" r="2.5" />
      <path d="M13 12.5c0-3.3 2-5.8 5.5-6.5.8 3-.3 5.3-2.5 6.5" />
      <path d="M13 12.5l3-3.5" />
    </>
  ),
  // Aubergine.
  zaalouk: (
    <>
      <path d="M12.2 8.3c-.6 1.9-2.6 2.5-4.7 3.7-2.6 1.5-3.6 4.3-2 6.6 1.9 2.7 6 2.9 9 .5 3.2-2.6 4.3-6.5 2.3-9.3" />
      <path d="M11.5 8c1.2-2 3.8-2.5 5.7-1.2 1.4 1.9 1 4.5-.9 5.8l-1.3-1.8-1.7.5-.3-1.8z" />
      <path d="M16.8 6.3l2.2-2.8" />
    </>
  ),
  // Poivron.
  taktouka: (
    <>
      <path d="M8.5 7.5c-2.5 0-4 2-4 4.5 0 3.2 1 6 2.5 7.5 1 1 2.5 1 3.5 0 .9.9 2.1.9 3 0 1 1 2.5 1 3.5 0 1.5-1.5 2.5-4.3 2.5-7.5 0-2.5-1.5-4.5-4-4.5-1.2 0-2.2.5-3.5.5s-2.3-.5-3.5-.5z" />
      <path d="M12 8V6.2c0-1.5 1-2.7 2.7-2.7" />
      <path d="M9.5 11c-.3 2.5 0 5 1 7.5M14.5 11c.3 2.5 0 5-1 7.5" />
    </>
  ),
  // Bouteille d'eau.
  eau: (
    <>
      <path d="M10 3h4v2.2h-4z" />
      <path d="M10 5.2v1.3c0 1.2-2 2-2 4.2V19a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-8.3c0-2.2-2-3-2-4.2V5.2" />
      <path d="M8 13.5c1.3-1 2.7 1 4 0s2.7 1 4 0" />
    </>
  ),
  // Canette, bande en travers.
  coca: (
    <>
      {CANETTE}
      <path d="M7 14l10-4" />
    </>
  ),
  // Canette et rondelle d'orange.
  fanta: (
    <>
      {CANETTE}
      <circle cx="12" cy="12" r="2.8" />
      <path d="M12 9.2v5.6M9.58 10.6l4.84 2.8M9.58 13.4l4.84-2.8" />
    </>
  ),
  // Canette et palmier.
  hawai: (
    <>
      {CANETTE}
      <path d="M12 15v-4.5" />
      <path d="M12 10.5c-.3-1.2-1.3-1.8-2.7-1.6M12 10.5c.3-1.2 1.3-1.8 2.7-1.6M12 10.5c-1-.1-1.9.5-2.3 1.7M12 10.5c1-.1 1.9.5 2.3 1.7" />
    </>
  ),
};

export function IconeCarteRepas({ cle, className }: { cle: string; className?: string }) {
  const trace = TRACES[cle];
  if (!trace) return null;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {trace}
    </svg>
  );
}
