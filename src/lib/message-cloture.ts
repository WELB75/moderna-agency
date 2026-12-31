// Un voyageur qui répond juste « merci » ou « parfait » n'attend rien : pas de relance (Kamel,
// 2026-12-31). Volontairement prudent : au moindre doute (question, mot inconnu, ou question posée
// par nous juste avant), la relance reste. Testé avec node --test.

// Au moins un de ces mots pour que le message soit une conclusion.
const CONCLUSION = new Set(
  "merci ok okay okey daccord accord parfait super top nickel genial note thanks thank thx perfect great noted cool gracias danke grazie obrigado شكرا".split(" ")
);
// Mots qui peuvent les accompagner sans rien demander.
const ACCOMPAGNEMENT = new Set(
  ("beaucoup bien tres a vous toi aussi pour votre ta la le les de du des d c est ca marche pas souci soucis probleme reponse retour message infos info informations " +
    "bonne bon soiree journee nuit annee fetes bientot madame monsieur you so much very good have a nice day evening for your the reply see soon no problem " +
    "جزيلا لكم لك").split(" ")
);

function mots(texte: string): string[] {
  return texte.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function estSimpleCloture(texte: string): boolean {
  if (/[?؟]/.test(texte)) return false;
  const m = mots(texte);
  // Un pouce, un cœur... sans aucun mot.
  if (m.length === 0) return /\p{Extended_Pictographic}/u.test(texte);
  return m.length <= 12 && m.some((x) => CONCLUSION.has(x)) && m.every((x) => CONCLUSION.has(x) || ACCOMPAGNEMENT.has(x));
}

export function sansSuite(messages: { fromContact: boolean; text: string }[]): boolean {
  let i = messages.length;
  while (i > 0 && messages[i - 1].fromContact) i--;
  const duVoyageur = messages.slice(i);
  if (duVoyageur.length === 0 || !duVoyageur.every((m) => estSimpleCloture(m.text))) return false;
  // « Ok » ou « merci » en réponse à notre question peut demander une action.
  return !/[?؟]/.test(messages[i - 1]?.text ?? "");
}
