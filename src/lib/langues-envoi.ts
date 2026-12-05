// Langues d'envoi des modèles de messages voyageur (2026-12-05, comme les 6 langues de SuperHote :
// FR, EN, ES, DE, IT, PT). Les modèles existent en français et en anglais (message-templates.ts) ;
// pour les quatre autres, la version anglaise est traduite par l'IA au moment de l'envoi
// (lib/traduction-modeles.ts), liens, numéros et horaires préservés. Fichier sans import, testé
// avec node --test.

export type LangueEnvoi = "fr" | "en" | "es" | "de" | "it" | "pt";

export const LANGUES_ENVOI: { code: LangueEnvoi; libelle: string; nomFr: string; nomIa: string }[] = [
  { code: "fr", libelle: "Français", nomFr: "français", nomIa: "français" },
  { code: "en", libelle: "English", nomFr: "anglais", nomIa: "anglais" },
  { code: "es", libelle: "Español", nomFr: "espagnol", nomIa: "espagnol" },
  { code: "de", libelle: "Deutsch", nomFr: "allemand", nomIa: "allemand" },
  { code: "it", libelle: "Italiano", nomFr: "italien", nomIa: "italien" },
  { code: "pt", libelle: "Português", nomFr: "portugais", nomIa: "portugais" },
];

export function nomLangueEnvoi(code: LangueEnvoi): string {
  return LANGUES_ENVOI.find((l) => l.code === code)?.nomFr ?? code;
}

// Langue d'envoi d'après la langue détectée dans les messages du voyageur (lib/langue-voyageur.ts) :
// les six langues gérées sont envoyées telles quelles, les autres (néerlandais, arabe…) en anglais,
// rien de détecté => français.
export function langueEnvoiDepuisDetection(langue: string | null | undefined): LangueEnvoi {
  if (!langue) return "fr";
  if (langue === "fr" || langue === "en" || langue === "es" || langue === "de" || langue === "it" || langue === "pt") return langue;
  return "en";
}

// Le modèle est écrit en fr ou en en ; pour les autres langues on part de l'anglais.
export function langueModele(langue: LangueEnvoi): "fr" | "en" {
  return langue === "fr" ? "fr" : "en";
}

export function aTraduire(langue: LangueEnvoi): boolean {
  return langue !== "fr" && langue !== "en";
}

// Ce qui ne doit jamais bouger dans une traduction : liens, numéros de téléphone, codes, horaires.
// Remplacés par des jetons avant l'appel IA, remis après — la traduction ne peut donc ni les
// altérer ni les oublier (vérifié : si un jeton manque, la traduction est refusée).
const PROTEGES = /(https?:\/\/\S+|\+?\d[\d .-]{6,}\d|\b\d{1,2}[:h]\d{2}\b)/g;

export function proteger(texte: string): { texte: string; jetons: string[] } {
  const jetons: string[] = [];
  const remplace = texte.replace(PROTEGES, (m) => {
    jetons.push(m);
    return `⟦${jetons.length - 1}⟧`;
  });
  return { texte: remplace, jetons };
}

export function restaurer(texte: string, jetons: string[]): string | null {
  let out = texte;
  for (let i = 0; i < jetons.length; i++) {
    const jeton = `⟦${i}⟧`;
    if (!out.includes(jeton)) return null;
    out = out.split(jeton).join(jetons[i]);
  }
  return out;
}
