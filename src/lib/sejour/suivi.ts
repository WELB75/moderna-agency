import { noterEvenementSejour } from "@/lib/actions/sejour-suivi";

// Côté navigateur : envoie un clic au suivi, sans jamais attendre ni échouer visiblement.
export function suivre(reservationId: string, type: string, cible: string, langue?: string): void {
  void noterEvenementSejour(reservationId, type, cible, langue).catch(() => {});
}

// Classe un lien sortant de l'espace voyageur.
export function cibleDuLien(href: string): string {
  const h = href.toLowerCase();
  if (h.startsWith("tel:")) return "appel";
  if (h.includes("wa.me") || h.includes("whatsapp")) return "whatsapp";
  if (h.includes("waze")) return "waze";
  if (h.includes("maps")) return "maps";
  const interne = h.match(/\/(g|c|dossier|caution)(\/|\?|$)/);
  if (interne) return `document-${interne[1]}`;
  return "autre";
}
