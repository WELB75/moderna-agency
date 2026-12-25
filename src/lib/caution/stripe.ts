import Stripe from "stripe";

// Deux comptes Stripe (Kamel, 2026-12-24 : « connecter Stripe à la caution, aux extras et au site ») :
//  - « llc »     : le compte de sa LLC. Dès que sa clé est posée dans Vercel, tout ce qui est NOUVEAU
//                  y passe : cautions, extras de l'espace voyageur, réservations payées sur le site.
//  - « moderna » : le compte historique « Moderna Agency » (STRIPE_SECRET_KEY). Il reste utilisé pour
//                  ce qui y a été créé : une empreinte de caution ne se lève, ne se prélève et ne se
//                  renouvelle que sur le compte où elle a été prise.
// Les clés viennent UNIQUEMENT de l'environnement Vercel : jamais dans le code ni dans le dépôt.
export class StripeConfigError extends Error {}

export type CompteStripe = "llc" | "moderna";

// Anciens noms (STRIPE_EXTRAS_*) acceptés : ce sont ceux préparés le 22/12 pour les extras seuls.
const cleLlc = () => process.env.STRIPE_LLC_SECRET_KEY || process.env.STRIPE_EXTRAS_SECRET_KEY || "";
const secretLlc = () => process.env.STRIPE_LLC_WEBHOOK_SECRET || process.env.STRIPE_EXTRAS_WEBHOOK_SECRET || "";
const cleModerna = () => process.env.STRIPE_SECRET_KEY || "";
// Le compte de la LLC ne prend le relais qu'une fois COMPLET (clé + secret du webhook) : avec la clé
// seule, un paiement serait encaissé sans que l'app en soit prévenue.
const llcComplet = () => Boolean(cleLlc() && secretLlc());

const clients: Partial<Record<CompteStripe, Stripe>> = {};

// Compte qui reçoit tout nouveau paiement.
export function compteNouveau(): CompteStripe {
  return llcComplet() ? "llc" : "moderna";
}

// Compte absent (lignes d'avant le 24/12) = compte historique.
export function stripeDuCompte(compte: CompteStripe | null | undefined): Stripe {
  const c: CompteStripe = compte === "llc" ? "llc" : "moderna";
  const deja = clients[c];
  if (deja) return deja;
  const cle = c === "llc" ? cleLlc() : cleModerna();
  if (!cle) throw new StripeConfigError(c === "llc" ? "Clé Stripe de la LLC manquante dans l'environnement." : "STRIPE_SECRET_KEY manquant dans l'environnement.");
  return (clients[c] = new Stripe(cle));
}

export function getStripeNouveau(): Stripe {
  return stripeDuCompte(compteNouveau());
}

// Compte historique « Moderna Agency ».
export function getStripe(): Stripe {
  return stripeDuCompte("moderna");
}

export function autreCompte(c: CompteStripe): CompteStripe | null {
  const autre: CompteStripe = c === "llc" ? "moderna" : "llc";
  return (autre === "llc" ? cleLlc() : cleModerna()) ? autre : null;
}

// Secrets de signature des webhooks, un par compte (null si non réglé).
export function secretsWebhook(): { compte: CompteStripe; secret: string }[] {
  const liste: { compte: CompteStripe; secret: string }[] = [];
  if (llcComplet()) liste.push({ compte: "llc", secret: secretLlc() });
  if (process.env.STRIPE_WEBHOOK_SECRET && cleModerna()) liste.push({ compte: "moderna", secret: process.env.STRIPE_WEBHOOK_SECRET });
  return liste;
}

// Un compte complet (clé + secret de webhook) suffit pour encaisser.
export function stripeConfigure(): boolean {
  return secretsWebhook().length > 0;
}

// Le site des hébergements n'encaisse que sur le compte de la LLC : tant que sa clé et son webhook
// ne sont pas dans Vercel, le site garde la simple demande de réservation.
export function paiementSiteActif(): boolean {
  return llcComplet();
}

// Nom affiché au voyageur en haut des pages de paiement (Kamel, 2026-12-25), à la place du nom du
// compte Stripe. Posé page par page : le nom général du compte Stripe (LLC) ne change pas.
export const AFFICHAGE_PAIEMENT = { display_name: "Moderna Agency" } as const;

// Carte bancaire uniquement, Apple Pay et Google Pay compris (ce sont des cartes pour Stripe) : ni
// Link, ni Klarna, ni Satispay... Une caution doit pouvoir être reprise sur la carte enregistrée.
// Sert aux trois parcours : caution, extras et site des hébergements.
export const CARTE_UNIQUEMENT = {
  allowed_payment_method_types: ["card"],
  wallet_options: { link: { display: "never" } },
} satisfies Pick<Stripe.Checkout.SessionCreateParams, "allowed_payment_method_types" | "wallet_options">;
