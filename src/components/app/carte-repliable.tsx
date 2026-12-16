"use client";

import { useState } from "react";

// <details> dont le contenu n'est monté qu'à la première ouverture (2026-12-09, Kamel : « tout
// fluide », surtout sur téléphone). L'accueil affiche une dizaine de cartes de réservation, et
// chacune portait tout son détail (équipe, extras, messages, boutons) dans la page même repliée :
// environ 4 000 éléments à dessiner et à faire défiler pour une semaine ordinaire. Le détail est
// toujours préparé par le serveur ; il n'entre dans la page qu'au moment où on déplie la carte, et
// y reste ensuite (ce qu'on a commencé à saisir n'est pas perdu en repliant).
export function CarteRepliable({
  defaultOpen = false,
  className,
  summary,
  children,
}: {
  defaultOpen?: boolean;
  className?: string;
  // L'élément <summary> complet (toujours affiché).
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  const [monte, setMonte] = useState(defaultOpen);
  return (
    <details
      open={defaultOpen || undefined}
      className={className}
      onToggle={(e) => {
        if (e.currentTarget.open) setMonte(true);
      }}
    >
      {summary}
      {monte || defaultOpen ? children : null}
    </details>
  );
}
