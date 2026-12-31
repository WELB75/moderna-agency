"use server";

import { synchroniserExtrasDemandes } from "@/lib/extras-demandes";
import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { demandesServices } from "@/db/schema-services";
import { assurerColonnesExtras } from "@/lib/extras-paiement";

// Traduction en darija marocaine (écriture arabe) d'un message pour la cuisinière ou le coursier,
// à copier-coller dans WhatsApp (Kamel, 2026-12-05). Même consigne que les messages techniciens
// (maintenance-ai.ts) : darija authentique, jamais d'arabe littéraire, quantités et noms de plats
// conservés. Petit cache mémoire par texte.
const client = new Anthropic();
const cache = new Map<string, string>();

export type EcritureDarija = "arabe" | "latin";

// « latin » = darija phonétique en lettres latines, comme on l'écrit sur WhatsApp au Maroc
// (« Salam, ghadi n3awdo… », chiffres 3/7/9 pour ع/ح/ق) — Kamel, 2026-12-05.
export async function traduireEnDarija(texte: string, ecriture: EcritureDarija = "arabe"): Promise<string> {
  await auth.protect();
  const t = String(texte).trim().slice(0, 3000);
  if (!t) throw new Error("Message vide.");
  const cle = createHash("sha1").update(`${ecriture}\n${t}`).digest("hex");
  const enCache = cache.get(cle);
  if (enCache) return enCache;
  const message = await client.messages.create({
    model: "claude-haiku-5-5",
    max_tokens: 1200,
    thinking: { type: "disabled" },
    system:
      "Tu traduis un message de la conciergerie Moderna Agency (Marrakech) destiné à une cuisinière ou à un coursier, du français vers la darija marocaine " +
      (ecriture === "arabe"
        ? "authentique, écrite en caractères arabes — jamais l'arabe littéraire, jamais de français mélangé. "
        : "authentique, écrite en lettres latines (phonétique), exactement comme les Marocains l'écrivent sur WhatsApp : « Salam, ghadi… », avec les chiffres 3 pour ع, 7 pour ح, 9 pour ق, kh pour خ — jamais l'arabe littéraire, jamais de caractères arabes. ") +
      "Garde tous les chiffres, les quantités, " +
      "les jours, les heures, le nom de la villa et les noms des plats (msemen, baghrir, tajine…) tels qu'un Marocain les dit. Même mise en page " +
      "(une ligne par point). Réponds uniquement avec la traduction, sans commentaire.",
    messages: [{ role: "user", content: t }],
  });
  const block = message.content.find((b) => b.type === "text");
  const out = block && block.type === "text" ? block.text.trim() : "";
  if (!out) throw new Error("Traduction indisponible.");
  if (cache.size >= 200) cache.delete(cache.keys().next().value as string);
  cache.set(cle, out);
  return out;
}

// Supprimer une demande (test, doublon, erreur) — définitif.
export async function supprimerDemandeService(id: string): Promise<void> {
  await auth.protect();
  const [supprimee] = await getDb().delete(demandesServices).where(eq(demandesServices.id, id)).returning({ reservationId: demandesServices.reservationId });
  if (supprimee) await synchroniserExtrasDemandes(supprimee.reservationId);
  revalidatePath("/demandes");
}

// Photo des bagages arrivés à la villa (services bagages) : posée par l'équipe, affichée dans
// l'espace du voyageur. L'adresse vient d'un envoi R2 fait depuis /demandes ; null retire la photo.
export async function enregistrerPhotoBagages(id: string, url: string | null): Promise<void> {
  await auth.protect();
  if (url !== null && !/^https:\/\//.test(url)) throw new Error("Adresse de photo invalide.");
  await assurerColonnesExtras();
  await getDb().update(demandesServices).set({ photoUrl: url, updatedAt: new Date() }).where(eq(demandesServices.id, id));
  revalidatePath("/demandes");
}

// Suivi de la consigne : pris en charge, remis, ou retour en arrière en cas d'erreur.
export async function definirEtapeBagages(id: string, etape: "pris" | "rendu" | null): Promise<void> {
  await auth.protect();
  if (etape !== null && etape !== "pris" && etape !== "rendu") throw new Error("Étape inconnue.");
  await assurerColonnesExtras();
  await getDb().update(demandesServices).set({ bagageEtape: etape, updatedAt: new Date() }).where(eq(demandesServices.id, id));
  revalidatePath("/demandes");
}
