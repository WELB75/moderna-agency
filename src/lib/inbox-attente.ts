import { chargerBoiteReception } from "@/app/(app)/chat/messages-boite-reception";
import { sansSuite } from "@/lib/message-cloture";
import type { Attente } from "@/lib/inbox-pastille";

// Nombre de conversations NON LUES, pour la pastille "Messages" du menu (Kamel, 2026-10-15 : "une
// pastille quand on reçoit des nouveaux messages", puis 2026-10-16 : "quand je lis le message ça
// doit descendre"). Non lue = le voyageur a écrit en dernier et la conversation n'a pas été
// ouverte depuis (table inbox_reads). Le chargement complet de la boîte de réception (Beds24...)
// est gardé en base, partagé par tous les onglets et toutes les instances (voir
// lib/inbox-pastille.ts) : recalculé au plus toutes les 20 minutes, ou tout de suite après un
// nouveau message WhatsApp / une réservation Beds24. La lecture "lu / non lu" est, elle, relue en
// base à chaque appel : ouvrir une conversation fait descendre le compteur tout de suite.
// WhatsApp : l'IA est coupée et le webhook ignore les messages, une vieille conversation restée
// "en attente" ne doit pas allumer la pastille indéfiniment.
const WHATSAPP_JOURS = 3;

export async function calculerAttente(): Promise<Attente[]> {
  const { items } = await chargerBoiteReception();
  const limite = Date.now() - WHATSAPP_JOURS * 86_400_000;
  return items
    .filter((c) => c.awaitingReply)
    .filter((c) => c.channel !== "whatsapp" || new Date(c.lastAt).getTime() >= limite)
    .map((c) => ({ key: c.key, lastAt: new Date(c.lastAt).getTime(), channel: c.channel, nom: c.name ?? null, logement: c.logement ?? null, type: c.logementType ?? null, nonLu: c.unread, equipe: ["Ménage", "Cuisine", "Technicien"].includes(c.statusLabel), sansSuite: sansSuite(c.messages) }));
}

