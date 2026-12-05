// Notifications WhatsApp via l'API officielle Meta (WhatsApp Cloud API), sans intermédiaire
// payant type Twilio. Nécessite les variables d'environnement :
// - WHATSAPP_ACCESS_TOKEN : jeton d'accès de l'app Meta (WhatsApp Business Platform)
// - WHATSAPP_PHONE_NUMBER_ID : identifiant du numéro expéditeur (WhatsApp Manager)
// - WHATSAPP_TEMPLATE_NAME : nom du modèle de message approuvé par Meta (catégorie "Utility"),
//   avec une seule variable {{1}} recevant le texte complet de la notification
// - WHATSAPP_NOTIFY_NUMBERS : numéros à prévenir, format international sans "+", séparés par
//   des virgules (ex. "212661757246,33681818100")
//
// Si ces variables ne sont pas définies, les notifications sont silencieusement ignorées
// (ne bloque jamais la synchronisation iCal en cas d'absence de configuration ou d'échec Meta).

async function sendWhatsAppTemplate(to: string, bodyText: string): Promise<void> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;

  if (!accessToken || !phoneNumberId) {
    console.warn("Notification WhatsApp ignorée : WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID manquants.");
    return;
  }
  // Sans modèle approuvé (WHATSAPP_TEMPLATE_NAME absent, constaté le 2026-12-05) : message texte
  // simple, qui n'arrive que si le destinataire a écrit à la ligne dans les 24 h. Mieux que rien,
  // et l'erreur Meta éventuelle est écrite dans les logs au lieu d'être avalée.
  if (!templateName) {
    console.warn("WHATSAPP_TEMPLATE_NAME manquant : envoi en texte simple (fenêtre de 24 h) à", to);
    await sendWhatsAppText(to, bodyText, accessToken, phoneNumberId);
    return;
  }

  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: to.replace(/\D/g, ""),
        type: "template",
        template: {
          name: templateName,
          language: { code: "fr" },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: bodyText.slice(0, 1024) }],
            },
          ],
        },
      }),
    });
    if (!res.ok) {
      console.error("Échec envoi WhatsApp Meta:", res.status, await res.text());
    }
  } catch (err) {
    console.error("Erreur envoi WhatsApp Meta:", err);
  }
}

async function sendWhatsAppText(to: string, bodyText: string, accessToken: string, phoneNumberId: string): Promise<void> {
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ messaging_product: "whatsapp", to: to.replace(/\D/g, ""), type: "text", text: { body: bodyText.slice(0, 4000) } }),
    });
    if (!res.ok) console.error("Échec envoi WhatsApp texte Meta:", res.status, await res.text());
  } catch (err) {
    console.error("Erreur envoi WhatsApp texte Meta:", err);
  }
}

export async function notifyStaffWhatsApp(body: string): Promise<void> {
  const numbers = (process.env.WHATSAPP_NOTIFY_NUMBERS ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  if (numbers.length === 0) return;
  await Promise.all(numbers.map((n) => sendWhatsAppTemplate(n, body)));
}

// Notifie un numéro précis (ex. un technicien lors de son assignation à une intervention),
// silencieusement ignoré si le numéro est vide ou si Meta n'est pas configuré.
export async function notifyPhoneWhatsApp(phone: string | null | undefined, body: string): Promise<void> {
  if (!phone) return;
  await sendWhatsAppTemplate(phone, body);
}
