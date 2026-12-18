import { createHash, timingSafeEqual } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { runBeds24Sync } from "@/lib/beds24/sync";
import { analyserNuitsIsolees } from "@/lib/beds24/nuits-isolees";
import { invaliderCalendriersParc } from "@/lib/beds24/client";
import { invaliderInstantane, lireAttente } from "@/lib/inbox-pastille";
import { calculerAttente } from "@/lib/inbox-attente";

export const maxDuration = 60;

// Webhook Beds24 (Paramètres > Propriétés > Accès > "Booking Webhook") : appelé par Beds24 à
// chaque création/modification/annulation de réservation, pour que l'app soit à jour tout de
// suite au lieu d'attendre le cron quotidien. Le contenu envoyé par Beds24 n'est volontairement
// pas utilisé : on relance simplement la synchro complète (même code que le bouton et le cron),
// ce qui évite de faire confiance à des données reçues de l'extérieur.
//
// Protection : secret partagé passé en paramètre ?key= (Beds24 ne permet pas d'ajouter un en-tête
// d'autorisation), comparé à BEDS24_WEBHOOK_SECRET en temps constant.

function keyMatches(provided: string, expected: string): boolean {
  // Hachage préalable : timingSafeEqual exige deux buffers de même longueur, et on ne veut pas
  // révéler la longueur du secret attendu par un retour anticipé.
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

async function handle(req: NextRequest) {
  const secret = process.env.BEDS24_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ success: false, error: "BEDS24_WEBHOOK_SECRET manquant dans l'environnement." }, { status: 500 });
  }

  const key = req.nextUrl.searchParams.get("key") ?? "";
  if (!key || !keyMatches(key, secret)) {
    return NextResponse.json({ success: false, error: "Non autorisé" }, { status: 401 });
  }

  // Réservation créée/modifiée côté Beds24 : le planning doit relire les calendriers (voir le
  // cache de beds24GetCalendarsParc) plutôt que servir une occupation périmée.
  invaliderCalendriersParc();
  // Beds24 n'a pas de webhook dédié aux messages : celui-ci part aussi quand un voyageur écrit à
  // propos d'une réservation, donc on fait recalculer la pastille "Messages" au prochain appel.
  await invaliderInstantane();
  // ... et on relit la boîte de réception une fois la réponse partie : c'est ce relevé qui
  // déclenche la notification « message à répondre » (lib/inbox-pastille.ts). Sans lui, l'alerte
  // n'arriverait que lorsque quelqu'un a déjà l'app ouverte.
  after(async () => {
    await lireAttente(calculerAttente, true).catch((e) => console.error("Webhook Beds24 : boîte de réception :", e));
  });
  const result = await runBeds24Sync();
  // Nouvelle réservation = peut-être une nuit isolée créée à côté : on la débloque tout de suite
  // (voir lib/beds24/nuits-isolees.ts), sans attendre le cron ni la synchro PriceLabs.
  const nuitsIsolees = await analyserNuitsIsolees({ appliquer: true });
  if (nuitsIsolees.erreur) console.error("Webhook Beds24 : nuits isolées :", nuitsIsolees.erreur);
  if (!result.success) {
    console.error("Webhook Beds24 : échec de la synchro :", result.error);
    // Erreur de configuration (token Beds24 absent/invalide) : 500 pour que l'échec soit visible
    // dans les journaux Vercel et que Beds24 puisse retenter.
    return NextResponse.json(result, { status: 500 });
  }
  return NextResponse.json(result, { status: 200 });
}

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}
