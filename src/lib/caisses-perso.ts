// Caisses personnelles (Kamel, 2026-12-11 : « une caisse spécifique pour Mohamed, Imane, Kamel et
// Brahim » ; « Mohamed doit avoir que sa caisse et Imane pareil »). Chaque personne a sa propre
// caisse d'espèces : l'avance qu'on lui confie moins ses dépenses et ses restitutions, plus
// l'argent encaissé chez les clients qu'elle n'a pas encore reversé (extras, voir
// reservation_encaissements). Fichier sans accès base ni Clerk, testé avec node --test.

export type CaissePerso = "mohamed" | "imane" | "kamel" | "brahim";

export const CAISSES_PERSO: { code: CaissePerso; nom: string; email: string | null }[] = [
  { code: "kamel", nom: "Kamel", email: "tmshparis@gmail.com" },
  { code: "mohamed", nom: "Mohamed", email: "grandeclasse89@gmail.com" },
  { code: "imane", nom: "Imane", email: "modernaagency04@gmail.com" },
  // Brahim n'a pas de compte : sa caisse est tenue par l'équipe.
  { code: "brahim", nom: "Brahim", email: null },
];

export function estCaissePerso(valeur: string): valeur is CaissePerso {
  return CAISSES_PERSO.some((c) => c.code === valeur);
}

export function nomCaissePerso(code: string): string {
  return CAISSES_PERSO.find((c) => c.code === code)?.nom ?? code;
}

// Comptes qui ne voient QUE leur propre caisse : pas de caisse société, pas de rapports, pas la
// caisse des autres. Les administrateurs et managers voient tout comme avant.
const COMPTES_CAISSE_SEULE: Record<string, CaissePerso> = {
  "grandeclasse89@gmail.com": "mohamed",
  "modernaagency04@gmail.com": "imane",
};

export function caisseSeuleDeLEmail(emails: string[]): CaissePerso | null {
  for (const e of emails) {
    const c = COMPTES_CAISSE_SEULE[e.trim().toLowerCase()];
    if (c) return c;
  }
  return null;
}

// « Mohamed Coach », « mohamed », « Imane Haimoudi » → la caisse dont c'est le prénom (ou null).
export function caisseDuPrenom(nom: string | null | undefined): CaissePerso | null {
  const prenom = (nom ?? "").trim().split(/\s+/)[0]?.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return CAISSES_PERSO.find((c) => c.code === prenom)?.code ?? null;
}
