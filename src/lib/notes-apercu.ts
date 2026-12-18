// Aperçu d'une note dans la ligne de résumé d'une carte de réservation (tableau de bord).
// Kamel, 2026-12-18, devant une carte sur téléphone : « c'est le bazar ». Depuis que l'espace
// voyageur recopie ses choix dans les notes (lib/notes-voyageur.ts), chaque carte affichait en
// résumé « [Espace voyageur] WhatsApp +49…, e-mail … » : le numéro est déjà sur la carte (icône
// WhatsApp) et l'e-mail n'aide pas à préparer l'arrivée. L'aperçu garde donc ce qui se prépare —
// les notes de l'équipe d'abord, puis les services choisis — et laisse de côté coordonnées,
// réduction demandée et propositions refusées. La note complète reste dans le détail de la carte.
const PREFIXE = "[Espace voyageur]";
const SANS_INTERET = /^(WhatsApp\b|Souhaite une réduction|.*refusé par le voyageur$)/i;

export function apercuNote(notes: string | null | undefined): string | null {
  const lignes = (notes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const equipe = lignes.filter((l) => !l.startsWith(PREFIXE));
  const voyageur = lignes
    .filter((l) => l.startsWith(PREFIXE))
    .map((l) => l.slice(PREFIXE.length).trim())
    .filter((l) => l && !SANS_INTERET.test(l));
  const apercu = [...equipe, ...voyageur].join(" · ");
  return apercu || null;
}
