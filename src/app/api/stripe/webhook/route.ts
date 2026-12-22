import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, getStripeExtras, secretWebhookStripe, secretWebhookStripeExtras, StripeConfigError } from "@/lib/caution/stripe";
import { enregistrerSessionTerminee, traiterEmpreinteAnnulee, traiterEmpreinteCapturee } from "@/lib/caution/service";
import { enregistrerPaiementExtras, estSessionExtras } from "@/lib/extras-paiement";

export const maxDuration = 30;

// Webhook Stripe (Dashboard Stripe > Développeurs > Webhooks, adresse
// https://<domaine de l'app>/api/stripe/webhook) : événements checkout.session.completed,
// payment_intent.canceled et payment_intent.succeeded. La signature est vérifiée avec
// STRIPE_WEBHOOK_SECRET : sans elle valide, la requête est rejetée et rien n'est lu.
// Route publique (voir proxy.ts), donc la signature est la seule protection.
export async function POST(req: NextRequest) {
  let event: Stripe.Event | null = null;
  let compteExtras = false; // événement signé par le compte Stripe des extras (LLC)
  try {
    const signature = req.headers.get("stripe-signature");
    if (!signature) return NextResponse.json({ error: "Signature manquante." }, { status: 400 });
    // Corps brut obligatoire : la signature porte sur les octets exacts reçus.
    const corps = await req.text();
    const secretExtras = secretWebhookStripeExtras();
    if (secretExtras) {
      try {
        event = await getStripeExtras().webhooks.constructEventAsync(corps, signature, secretExtras);
        compteExtras = true;
      } catch {
        // pas signé par ce compte : on vérifie avec celui des cautions
      }
    }
    if (!event) event = await getStripe().webhooks.constructEventAsync(corps, signature, secretWebhookStripe());
  } catch (err) {
    if (err instanceof StripeConfigError) return NextResponse.json({ error: err.message }, { status: 500 });
    return NextResponse.json({ error: "Signature invalide." }, { status: 400 });
  }

  try {
    // Compte des extras : seuls les paiements de l'espace voyageur le concernent, jamais les cautions.
    if (compteExtras) {
      if (event.type === "checkout.session.completed" && estSessionExtras(event.data.object as Stripe.Checkout.Session)) {
        await enregistrerPaiementExtras((event.data.object as Stripe.Checkout.Session).id);
      }
      return NextResponse.json({ received: true });
    }
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        // Deux usages du même compte Stripe : empreinte de caution (défaut) et extras payés depuis
        // l'espace voyageur (metadata.type = "extras", voir lib/extras-paiement.ts).
        if (estSessionExtras(session)) await enregistrerPaiementExtras(session.id);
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
