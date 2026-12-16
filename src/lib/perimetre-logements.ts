// Périmètre des logements par compte (Kamel, 2026-12-12 : « Imane : que les appartements ;
// Mohamed : que les villas ; nous (Kamel, Fouad, Imad) on voit tout »). Fichier sans accès base ni
// Clerk, testé avec node --test. Remplace l'ancienne liste « villas seulement » (qui y mettait
// aussi Kamel, à sa demande du 2026-11-05) : les administrateurs voient désormais tout.

export type Perimetre = "tout" | "villas" | "appartements";

const PERIMETRE_PAR_EMAIL: Record<string, Exclude<Perimetre, "tout">> = {
  // Mohamed (grandeclasse89@gmail.com) : villas ET appartements depuis le 2026-12-14, donc plus de restriction.
  // Imane (modernaagency04@gmail.com) : villas ET appartements depuis le 2026-12-14.
};

export function perimetreDesEmails(emails: string[]): Perimetre {
  for (const e of emails) {
    const p = PERIMETRE_PAR_EMAIL[e.trim().toLowerCase()];
    if (p) return p;
  }
  return "tout";
}

// Un logement de ce type (« villa », « appartement », ou inconnu) est-il visible ? Les lignes sans
// logement (null) restent visibles pour les villas, comme avant, et cachées pour les appartements.
export function typeVisible(perimetre: Perimetre, type: string | null | undefined): boolean {
  if (perimetre === "tout") return true;
  if (perimetre === "appartements") return type === "appartement";
  return type !== "appartement";
}
