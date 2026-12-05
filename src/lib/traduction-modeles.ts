import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import { LANGUES_ENVOI, proteger, restaurer, type LangueEnvoi } from "@/lib/langues-envoi";

// Traduction d'un modèle de message voyageur (version anglaise) vers l'espagnol, l'allemand,
// l'italien ou le portugais (2026-12-05, « 30+ messages auto en 6 langues » de SuperHote). Même
// modèle que la boîte de réception (translate-ai.ts). Liens, numéros et horaires sont remplacés
// par des jetons avant l'appel et remis ensuite : une traduction qui en perd un est refusée et
// l'appelant retombe sur l'anglais. Petit cache mémoire par texte + langue : le même message
// d'arrivée est souvent renvoyé plusieurs fois.

const client = new Anthropic();
const cache = new Map<string, string>();
const CACHE_MAX = 200;

export async function traduireModele(texteEn: string, langue: LangueEnvoi): Promise<string | null> {
  if (langue === "fr" || langue === "en") return texteEn;
  const cle = createHash("sha1").update(`${langue}\n${texteEn}`).digest("hex");
  const enCache = cache.get(cle);
  if (enCache) return enCache;

  const nom = LANGUES_ENVOI.find((l) => l.code === langue)?.nomIa ?? langue;
  const { texte, jetons } = proteger(texteEn);
  try {
    const message = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 2000,
      thinking: { type: "disabled" },
      system:
        `Tu traduis de l'anglais vers la langue suivante : ${nom}. C'est un message de la conciergerie ` +
        "Superhosts / Moderna Agency à un voyageur (arrivée, bienvenue, localisation, départ, caution) : ton poli et " +
        "chaleureux, fidèle au sens, même mise en page (retours à la ligne, puces, emojis), sans rien ajouter ni retirer. " +
        "Les jetons de la forme ⟦0⟧, ⟦1⟧… sont des liens ou des numéros : recopie-les exactement, tels quels, à leur place. " +
        "Réponds uniquement avec la traduction, sans guillemets ni commentaire.",
      messages: [{ role: "user", content: texte }],
    });
    const block = message.content.find((b) => b.type === "text");
    const brut = block && block.type === "text" ? block.text.trim() : "";
    if (!brut) return null;
    const final = restaurer(brut, jetons);
    if (!final) return null;
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(cle, final);
    return final;
  } catch (err) {
    console.error("Traduction du modèle impossible :", err);
    return null;
  }
}
