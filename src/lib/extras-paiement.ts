import { noterActivite } from "@/lib/activite-voyageur";
import type Stripe from "stripe";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { getBaseUrl } from "@/lib/base-url";
import { AFFICHAGE_PAIEMENT, CARTE_UNIQUEMENT, autreCompte, compteNouveau, getStripeNouveau, stripeDuCompte } from "@/lib/caution/stripe";
import { eurDepuisMad } from "@/lib/services-catalogue";

// Paiement en ligne des extras (services et activités confirmés) depuis l'espace voyageur
// /sejour/[id] — pendant de la Guest Page SuperHote (« catalogue d'extras commandés et payés en
// autonomie »). Parcours : l'équipe confirme une demande en posant un montant en dirhams (/demandes)
// -> la demande passe « à payer » -> le voyageur clique « Payer » dans son espace -> Stripe Checkout
// (compte Stripe des extras, voir getStripeExtras) -> webhook / retour sur la page -> demandes marquées payées.
//
// Stripe encaisse en euros (compte déjà réglé ainsi pour les cautions) : le montant est converti au
// taux fixe de l'app (11 MAD = 1 €, voir devises.ts) ; le montant en dirhams reste la
// référence affichée au voyageur et à l'équipe.

let colonnesPretes: Promise<void> | null = null;

// Colonnes ajoutées après coup à demandes_services (table créée à la main, sans migration) : une
// seule instruction par requête (API HTTP de Neon), exécutée une fois par instance.
export function assurerColonnesExtras(): Promise<void> {
  if (!colonnesPretes) {
    colonnesPretes = (async () => {
      const db = getDb();
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS montant_mad integer`);
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS paiement_statut text NOT NULL DEFAULT 'non_demande'`);
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text`);
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text`);
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS payee_at timestamptz`);
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS photo_url text`);
      await db.execute(sql`ALTER TABLE demandes_services ADD COLUMN IF NOT EXISTS bagage_etape text`);
    })().catch((err) => {
      colonnesPretes = null; // on retentera au prochain appel
      throw err;
    });
  }
  return colonnesPretes;
}

export const METADATA_TYPE_EXTRAS = "extras";

export type LigneAPayer = { id: string; serviceLabel: string; jour: string; montantMad: number };

export async function lignesAPayer(reservationId: string): Promise<LigneAPayer[]> {
  await assurerColonnesExtras();
  const rows = await getDb()
    .select({ id: demandesServices.id, serviceLabel: demandesServices.serviceLabel, jour: demandesServices.jour, montantMad: demandesServices.montantMad })
    .from(demandesServices)
    .where(and(eq(demandesServices.reservationId, reservationId), eq(demandesServices.paiementStatut, "a_payer"), eq(demandesServices.statut, "confirmee")));
  return rows.filter((r): r is LigneAPayer => typeof r.montantMad === "number" && r.montantMad > 0);
}

export function totalMad(lignes: { montantMad: number }[]): number {
  return lignes.reduce((s, l) => s + l.montantMad, 0);
}

// Crée la session Stripe Checkout pour tout ce qui est « à payer » sur la réservation et renvoie
// son adresse. Une seule session pour toutes les lignes : plus simple pour le voyageur.
export async function creerSessionPaiementExtras(reservationId: string): Promise<string> {
  const lignes = await lignesAPayer(reservationId);
  if (lignes.length === 0) throw new Error("Rien à régler pour ce séjour.");

  const db = getDb();
  const [resa] = await db
    .select({ id: reservations.id, guestName: reservations.guestName, guestEmail: reservations.guestEmail, villaNom: villas.nom })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!resa) throw new Error("Réservation introuvable.");

  const base = getBaseUrl();
  const chemin = `/sejour/${reservationId}`;
  const villa = resa.villaNom ?? "Superhosts";

  const session = await getStripeNouveau().checkout.sessions.create({
    mode: "payment",
    // Kamel, 2026-12-25 : pas de Link ici non plus (il réclamait un code envoyé à un autre téléphone).
    ...CARTE_UNIQUEMENT,
    branding_settings: AFFICHAGE_PAIEMENT,
    client_reference_id: reservationId,
    customer_email: resa.guestEmail && /\S+@\S+\.\S+/.test(resa.guestEmail) ? resa.guestEmail : undefined,
    metadata: { type: METADATA_TYPE_EXTRAS, reservationId, demandeIds: lignes.map((l) => l.id).join(",") },
    line_items: lignes.map((l) => ({
      quantity: 1,
      price_data: {
        currency: "eur",
        unit_amount: Math.max(50, Math.round(eurDepuisMad(l.montantMad) * 100)),
        product_data: {
          name: l.serviceLabel,
          description: `${villa} · ${l.jour.slice(8, 10)}/${l.jour.slice(5, 7)}/${l.jour.slice(0, 4)} · ${l.montantMad.toLocaleString("fr-FR")} MAD`,
        },
      },
    })),
    payment_intent_data: {
      description: `Extras ${villa} — ${resa.guestName}`,
      metadata: { type: METADATA_TYPE_EXTRAS, reservationId },
    },
    success_url: `${base}${chemin}?onglet=extras&paiement=ok&cs={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${chemin}?onglet=extras&paiement=annule`,
  });
  if (!session.url) throw new Error("Stripe n'a pas renvoyé d'adresse de paiement.");

  await db
    .update(demandesServices)
    .set({ stripeCheckoutSessionId: session.id, updatedAt: new Date() })
    .where(inArray(demandesServices.id, lignes.map((l) => l.id)));
  return session.url;
}

const idDe = (v: string | { id: string } | null | undefined): string | null => (typeof v === "string" ? v : (v?.id ?? null));

// Un voyageur peut finir de payer une session ouverte avant le changement de compte : si le compte des
// extras ne la connaît pas, on la cherche sur le compte des cautions.
async function relireSession(id: string): Promise<Stripe.Checkout.Session> {
  try {
    return await getStripeNouveau().checkout.sessions.retrieve(id);
  } catch (err) {
    const autre = autreCompte(compteNouveau());
    if (!autre || (err as { code?: string }).code !== "resource_missing") throw err;
    return stripeDuCompte(autre).checkout.sessions.retrieve(id);
  }
}

// Appelé par le webhook Stripe ET au retour du voyageur (idempotent) : relit la session chez
// Stripe, et si elle est payée, marque les demandes concernées comme réglées.
export async function enregistrerPaiementExtras(checkoutSessionId: string): Promise<{ payee: boolean; reservationId: string | null }> {
  await assurerColonnesExtras();
  const session = await relireSession(checkoutSessionId);
  if (session.metadata?.type !== METADATA_TYPE_EXTRAS) return { payee: false, reservationId: null };
  const reservationId = session.metadata.reservationId ?? null;
  if (session.payment_status !== "paid" || !reservationId) return { payee: false, reservationId };

  const ids = (session.metadata.demandeIds ?? "").split(",").filter(Boolean);
  if (ids.length === 0) return { payee: false, reservationId };

  await getDb()
    .update(demandesServices)
    .set({ paiementStatut: "payee", payeeAt: new Date(), stripePaymentIntentId: idDe(session.payment_intent), updatedAt: new Date() })
    .where(and(inArray(demandesServices.id, ids), eq(demandesServices.reservationId, reservationId), eq(demandesServices.paiementStatut, "a_payer")));
  const { synchroniserExtrasDemandes } = await import("@/lib/extras-demandes");
  await synchroniserExtrasDemandes(reservationId);
  await noterActivite({
    reservationId,
    type: "paiement",
    cle: `paiement-${checkoutSessionId}`,
    titre: "Extras réglés en ligne",
    detail: `${ids.length} prestation${ids.length > 1 ? "s" : ""} payée${ids.length > 1 ? "s" : ""} par carte${session.amount_total ? ` (${(session.amount_total / 100).toLocaleString("fr-FR")} ${String(session.currency ?? "").toUpperCase()})` : ""}`,
  });
  return { payee: true, reservationId };
}

export function estSessionExtras(session: Stripe.Checkout.Session): boolean {
  return session.metadata?.type === METADATA_TYPE_EXTRAS;
}
