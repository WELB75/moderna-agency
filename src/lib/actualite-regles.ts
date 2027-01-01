// Ce qu'un voyageur est en train de faire dans son espace, en quelques mots, pour « Actualité » du
// tableau de bord (Kamel, 2027-01-01 : « ils sont carrément en direct de ce que le client fait »).
// type / cible : ceux de sejour_evenements, ou « ouverture » + la page ouverte (consultations_lien).
export function libelleEnDirect(type: string, cible: string): string {
  if (type === "ouverture") {
    if (cible === "fiche") return "remplit la fiche de police";
    if (cible === "contrat") return "lit le contrat";
    if (cible === "caution") return "sur la page de caution";
    return "dans son espace";
  }
  if (type === "demande") return "vient de demander un extra";
  if (cible === "document-g") return "ouvre la fiche de police";
  if (cible === "document-caution") return "ouvre la caution";
  if (cible === "cuisine") return "regarde la cuisinière";
  if (cible === "bagages") return "regarde les bagages";
  if (type === "service" || cible.startsWith("extras")) return "regarde les extras";
  if (cible === "documents") return "sur ses documents";
  if (cible === "arrivee" || cible === "maps" || cible === "waze") return "regarde les infos d'arrivée";
  if (cible === "contact" || cible === "whatsapp") return "cherche à nous contacter";
  return "dans son espace";
}

// Icône « Extras » d'une arrivée : vert = le client en a choisi un ; rouge = aucun alors que
// l'arrivée est dans moins de 3 jours (à proposer, c'est le défi de Mohamed et Imane) ; gris = aucun
// pour l'instant, rien d'urgent.
export const JOURS_EXTRAS_ROUGE = 3;
export function etatExtras(aDesExtras: boolean, checkIn: Date, maintenant: Date): "ok" | "urgent" | "na" {
  if (aDesExtras) return "ok";
  return checkIn.getTime() - maintenant.getTime() <= JOURS_EXTRAS_ROUGE * 86_400_000 ? "urgent" : "na";
}
