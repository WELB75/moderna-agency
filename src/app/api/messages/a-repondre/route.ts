import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { inboxReads } from "@/db/schema-recaps";
import { chargerBoiteReception } from "@/app/(app)/chat/messages-boite-reception";
import { lireAttente, type Attente } from "@/lib/inbox-pastille";
import { and, eq, ne, sql } from "drizzle-orm";
import { reservations } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";

// Pastille « Demandes voyageurs » (Kamel, 2026-12-05 : « une vignette avec 1 pour que Mohamed
// puisse le lire directement sur l'application ») : demandes en attente depuis l'espace voyageur.
async function compterDemandesEnAttente(): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(demandesServices)
    .innerJoin(reservations, eq(demandesServices.reservationId, reservations.id))
    .where(and(eq(demandesServices.statut, "demandee"), ne(reservations.status, "annulee")));
  return row?.n ?? 0;
}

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

async function calculerAttente(): Promise<Attente[]> {
  const { items } = await chargerBoiteReception();
  const limite = Date.now() - WHATSAPP_JOURS * 86_400_000;
  return items
    .filter((c) => c.unread)
    .filter((c) => c.channel !== "whatsapp" || new Date(c.lastAt).getTime() >= limite)
    .map((c) => ({ key: c.key, lastAt: new Date(c.lastAt).getTime(), channel: c.channel }));
}

export async function GET(request: Request): Promise<NextResponse> {
  await auth.protect();
  const force = new URL(request.url).searchParams.get("force") === "1";
  const demandes = await compterDemandesEnAttente().catch(() => 0);
  try {
    const attente = await lireAttente(calculerAttente, force);
    // Relit les lectures à chaque appel : une conversation ouverte après le chargement en cache
    // ne doit plus compter.
    const lectures = new Map((await getDb().select().from(inboxReads)).map((r) => [r.convKey, r.readAt.getTime()]));
    const count = attente.filter((c) => c.lastAt > (lectures.get(c.key) ?? 0)).length;
    return NextResponse.json({ count, demandes });
  } catch (error) {
    console.error("[messages/a-repondre]", error);
    return NextResponse.json({ count: 0, demandes });
  }
}
