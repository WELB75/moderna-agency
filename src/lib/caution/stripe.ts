import Stripe from "stripe";

// Client Stripe du compte "Moderna Agency" (celui aussi relié à Beds24). La clé secrète vient
// UNIQUEMENT de l'environnement Vercel (STRIPE_SECRET_KEY) : elle ne doit jamais être écrite dans
// le code ni dans un fichier du dépôt.
export class StripeConfigError extends Error {}

let client: Stripe | null = null;

export function getStripe(): Stripe {
  if (client) return client;
  const cle = process.env.STRIPE_SECRET_KEY;
  if (!cle) throw new StripeConfigError("STRIPE_SECRET_KEY manquant dans l'environnement.");
  client = new Stripe(cle);
  return client;
}

export function secretWebhookStripe(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new StripeConfigError("STRIPE_WEBHOOK_SECRET manquant dans l'environnement.");
  return secret;
}

// Extras payés par carte dans l'espace voyageur (Kamel, 2026-12-22) : encaissés sur le compte Stripe de
// sa LLC, à part des cautions qui restent sur le compte « Moderna Agency ». Tant que
// STRIPE_EXTRAS_SECRET_KEY n'est pas posée dans Vercel, les extras passent par le compte des cautions.
let clientExtras: Stripe | null = null;

export function getStripeExtras(): Stripe {
  if (clientExtras) return clientExtras;
  const cle = process.env.STRIPE_EXTRAS_SECRET_KEY;
  if (!cle) return getStripe();
  clientExtras = new Stripe(cle);
  return clientExtras;
}

export function compteExtrasSepare(): boolean {
  return Boolean(process.env.STRIPE_EXTRAS_SECRET_KEY);
}

// Null si le webhook du compte des extras n'est pas (encore) réglé.
export function secretWebhookStripeExtras(): string | null {
  return process.env.STRIPE_EXTRAS_WEBHOOK_SECRET || null;
}

export function stripeConfigure(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}
