import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { secretsWebhook, stripeDuCompte } from "@/lib/caution/stripe";
import { enregistrerSessionTerminee, traiterEmpreinteAnnulee, traiterEmpreinteCapturee } from "@/lib/caution/service";
import { enregistrerPaiementExtras, estSessionExtras } from "@/lib/extras-paiement";
import { estSessionReservation, finaliserReservationPayee } from "@/lib/hebergement-paiement";

export const maxDuration = 60;

// Webhook Stripe (Dashboard Stripe > Développeurs > Webhooks, adresse
// https://<domaine de l'app>/api/stripe/webhook) : événements checkout.session.completed,
// payment_intent.canceled et payment_intent.succeeded. Les deux comptes (LLC et « Moderna Agency »)
// appellent la même adresse : la signature est vérifiée avec le secret de chacun, et sans signature
// valide la requête est rejetée et rien n'est lu. Route publique (voir proxy.ts) : la signature
// est la seule protection. Chaque traitement retrouve lui-même le compte de l'objet concerné.
export async function POST(req: NextRequest) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Signature manquante." }, { status: 400 });
  const secrets = secretsWebhook();
  if (secrets.length === 0) return NextResponse.json({ error: "Stripe non configuré." }, { status: 500 });
  // Corps brut obligatoire : la signature porte sur les octets exacts reçus.
  const corps = await req.text();
  let event: Stripe.Event | null = null;
  for (const { compte, secret } of secrets) {
    try {
      event = await stripeDuCompte(compte).webhooks.constructEventAsync(corps, signature, secret);
      break;
    } catch {
      // pas signé par ce compte : on essaie le suivant
    }
  }
  if (!event) return NextResponse.json({ error: "Signature invalide." }, { status: 400 });

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        // Trois usages : réservation payée sur le site, extras de l'espace voyageur, et par défaut
        // l'empreinte de caution.
        if (estSessionReservation(session)) await finaliserReservationPayee(session.id);
        else if (estSessionExtras(session)) await enregistrerPaiementExtras(session.id);
        else await enregistrerSessionTerminee(session.id);
        break;
      }
      case "payment_intent.canceled":
        await traiterEmpreinteAnnulee(event.data.object as Stripe.PaymentIntent);
        break;
      case "payment_intent.succeeded":
        await traiterEmpreinteCapturee(event.data.object as Stripe.PaymentIntent);
        break;
      default:
        break; // autres événements : accusés sans traitement
    }
  } catch (err) {
    // Réponse 500 : Stripe réessaie automatiquement (plusieurs heures), le traitement est idempotent.
    console.error(`Webhook Stripe ${event.type} : échec du traitement`, err);
    return NextResponse.json({ error: "Traitement échoué." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
