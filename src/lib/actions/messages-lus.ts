"use server";

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { inboxReads } from "@/db/schema-recaps";

// Marque une conversation de la boîte de réception comme lue (ouverte) : la pastille "Messages"
// du menu descend d'un cran. N'envoie rien, ne répond à personne.
//
// 2026-12-21, Fouad : « des fois je clique et ça me met comme si j'ai pas lu le message ». La
// conversation est « non lue » tant que son dernier message (lastAt) est plus récent que la
// lecture. Or lastAt n'est pas toujours sur la même horloge que le serveur : heure des messages
// Beds24, date de mise à jour de la conversation WhatsApp (qui bouge aussi sans nouveau message).
// On enregistre donc la lecture à l'heure du dernier message vu s'il est « en avance » : elle reste
// lue jusqu'à un message vraiment nouveau. Plafond d'un jour pour ignorer une date aberrante.
export async function marquerConversationLue(convKey: string, dernierMessageVu?: string | null): Promise<void> {
  await auth.protect();
  const cle = convKey.trim();
  if (!cle || cle.length > 200) return;
  const maintenant = Date.now();
  const vu = dernierMessageVu ? new Date(dernierMessageVu).getTime() : NaN;
  const lecture = new Date(Number.isFinite(vu) ? Math.max(maintenant, Math.min(vu, maintenant + 86_400_000)) : maintenant);
  await getDb()
    .insert(inboxReads)
    .values({ convKey: cle, readAt: lecture })
    .onConflictDoUpdate({ target: inboxReads.convKey, set: { readAt: lecture } });
}
