"use server";

import { auth } from "@clerk/nextjs/server";
import { statutAcces } from "@/lib/acces";
import { enregistrerAbonnement, marquerNotificationsVues, pousserTest, supprimerAbonnement } from "@/lib/notifications";

// Actions de la cloche (compte de l'équipe connecté ; src/proxy.ts a déjà vérifié l'accès).

async function compte(): Promise<{ userId: string; email: string }> {
  const { userId } = await auth();
  if (!userId) throw new Error("Non connecté.");
  const acces = await statutAcces(userId);
  if (!acces.autorise || !acces.email) throw new Error("Compte non autorisé.");
  return { userId, email: acces.email };
}

// Le navigateur vient d'accepter les notifications : on garde l'abonnement de cet appareil.
// L'adresse d'envoi doit être celle d'un service de notifications de navigateur (https), rien d'autre.
export async function abonnerPush(abonnement: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, appareil: string): Promise<{ ok: boolean; erreur?: string }> {
  try {
    const { userId, email } = await compte();
    const endpoint = abonnement?.endpoint ?? "";
    const p256dh = abonnement?.keys?.p256dh ?? "";
    const cleAuth = abonnement?.keys?.auth ?? "";
    let hote = "";
    try {
      const u = new URL(endpoint);
      if (u.protocol === "https:") hote = u.hostname;
    } catch {
      hote = "";
    }
    const connu = /(^|\.)(push\.apple\.com|googleapis\.com|mozilla\.com|notify\.windows\.com)$/.test(hote);
    if (!connu || endpoint.length > 2000 || !p256dh || !cleAuth || p256dh.length > 300 || cleAuth.length > 100) return { ok: false, erreur: "Abonnement refusé par l'app." };
    await enregistrerAbonnement(userId, email, { endpoint, p256dh, auth: cleAuth }, appareil);
    return { ok: true };
  } catch (e) {
    console.error("[notifications] abonnement impossible :", e);
    return { ok: false, erreur: "Impossible d'enregistrer cet appareil." };
  }
}

export async function desabonnerPush(endpoint: string): Promise<void> {
  const { userId } = await compte();
  await supprimerAbonnement(userId, endpoint);
}

export async function marquerVues(): Promise<void> {
  const { userId } = await compte();
  await marquerNotificationsVues(userId);
}

export async function envoyerTestPush(): Promise<{ appareils: number; recus: number }> {
  const { userId } = await compte();
  return pousserTest(userId);
}
