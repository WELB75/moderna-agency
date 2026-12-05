// Règles pures de la fidélisation (-10 % sur le prochain séjour) : partagées entre le serveur
// (lib/fidelisation.ts) et les composants client (page Clients, devis). Sans import, testé avec
// node --test.

export const POURCENTAGE_FIDELITE = 10;
export const VALIDITE_MOIS = 12;

export type EtatCode = "a_envoyer" | "envoye" | "utilise" | "expire";

export function etatCode(c: { utiliseAt: Date | null; envoyeAt: Date | null; expireAt: Date }, now: Date = new Date()): EtatCode {
  if (c.utiliseAt) return "utilise";
  if (c.expireAt.getTime() < now.getTime()) return "expire";
  return c.envoyeAt ? "envoye" : "a_envoyer";
}

export function normaliserCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, "");
}

// Montant après remise, arrondi à l'unité de la devise (le devis affiche des entiers).
export function appliquerRemise(total: number, pourcentage: number): { remise: number; totalRemise: number } {
  const remise = Math.round((total * pourcentage) / 100);
  return { remise, totalRemise: total - remise };
}

// Message WhatsApp envoyé au voyageur après son séjour (fr/en — même mécanique de langue que les
// autres modèles, voir message-langue-button.tsx). Pas de lien : le code suffit, il le donne à
// l'agence au moment de réserver en direct.
export function messageCodePromo(input: { prenom: string; villaNom: string | null; code: string; pourcentage: number; expireAt: Date }, lang: "fr" | "en"): string {
  const date = input.expireAt.toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const lieuFr = input.villaNom ? ` à ${input.villaNom}` : "";
  const lieuEn = input.villaNom ? ` at ${input.villaNom}` : "";
  if (lang === "en") {
    return `Hello ${input.prenom},\n\nThank you for your stay${lieuEn} — it was a pleasure to welcome you!\n\nAs a thank-you, here is a personal code for your next stay with us: *${input.code}* — *${input.pourcentage}% off* any direct booking (villa or apartment, Marrakech), valid until ${date}.\n\nJust send us your dates on this WhatsApp number with the code, and we take care of the rest.\n\nSee you soon,\nThe Superhosts team`;
  }
  return `Bonjour ${input.prenom},\n\nMerci pour votre séjour${lieuFr} — ce fut un plaisir de vous accueillir !\n\nPour vous remercier, voici un code personnel pour votre prochain séjour chez nous : *${input.code}* — *${input.pourcentage} % de réduction* sur toute réservation en direct (villa ou appartement, Marrakech), valable jusqu'au ${date}.\n\nIl suffit de nous envoyer vos dates sur ce WhatsApp avec le code, et on s'occupe du reste.\n\nÀ très bientôt,\nL'équipe Superhosts`;
}
