import { auth } from "@clerk/nextjs/server";
import { after, NextResponse } from "next/server";
import { executerPression } from "@/lib/pression";
import { getDb } from "@/db";
import { inboxReads } from "@/db/schema-recaps";
import { lireAttente } from "@/lib/inbox-pastille";
import { calculerAttente } from "@/lib/inbox-attente";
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

export async function GET(request: Request): Promise<NextResponse> {
  await auth.protect();
  // Les crons sont imprécis : un onglet ouvert fait aussi partir les relances dues (lib/pression.ts).
  after(() => executerPression().catch((e) => console.error("[pression]", e)));
  const force = new URL(request.url).searchParams.get("force") === "1";
  const demandes = await compterDemandesEnAttente().catch(() => 0);
  try {
    const attente = await lireAttente(calculerAttente, force);
    // Relit les lectures à chaque appel : une conversation ouverte après le chargement en cache
    // ne doit plus compter.
    const lectures = new Map((await getDb().select().from(inboxReads)).map((r) => [r.convKey, r.readAt.getTime()]));
    const count = attente.filter((c) => c.nonLu !== false && c.lastAt > (lectures.get(c.key) ?? 0)).length;
    return NextResponse.json({ count, demandes });
  } catch (error) {
    console.error("[messages/a-repondre]", error);
    return NextResponse.json({ count: 0, demandes });
  }
}
