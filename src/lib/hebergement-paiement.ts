import type Stripe from "stripe";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { AFFICHAGE_PAIEMENT, CARTE_UNIQUEMENT, compteNouveau, stripeDuCompte, type CompteStripe } from "@/lib/caution/stripe";
import { assurerTableEncaissements } from "@/lib/encaissements-db";
import { resumeEncaissements } from "@/lib/encaissements";
import { codePromoParCode, marquerCodeUtilise } from "@/lib/fidelisation";
import { assurerTablesHebergement } from "@/lib/hebergement-db";
import { tracer, type Auteur } from "@/lib/journal";
import { creerReservation } from "@/lib/reservation-creation";
import { notifierKamelTelegram } from "@/lib/telegram";

// Réservation payée en ligne sur le site des hébergements (Kamel, 2026-12-24 : « comme ça les
// clients paient direct et ça bloque sur Airbnb, Booking et le calendrier »).
//
// Parcours : le voyageur remplit ses coordonnées -> page de paiement Stripe (compte de la LLC) ->
// la carte est AUTORISÉE, pas encore débitée -> l'app crée la réservation (les dates se ferment sur
// Beds24, donc sur Airbnb et Booking.com, et dans le calendrier) -> seulement alors la carte est
// débitée. Si les dates ont été prises pendant qu'il payait, l'autorisation est annulée : aucun
// débit, aucun remboursement à faire.
//
// Pas de fichier « use server » : rien ici n'est appelable depuis un navigateur.

export const METADATA_TYPE_RESERVATION = "reservation";
export const AUTEUR_SITE: Auteur = { type: "systeme", id: null, nom: "Site des hébergements (paiement en ligne)", email: null };

// La page de paiement reste ouverte 30 minutes (minimum imposé par Stripe) : pendant ce temps, les
// mêmes dates ne sont pas proposées au paiement à quelqu'un d'autre.
const MINUTES_PAIEMENT = 31;

export function estSessionReservation(session: Stripe.Checkout.Session): boolean {
  return session.metadata?.type === METADATA_TYPE_RESERVATION;
}

type Ligne = Record<string, unknown>;
const jjmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const euros = (n: number) => `${n.toLocaleString("fr-FR")} €`;

// Un autre voyageur est-il en train de payer ces nuits-là ? (page de paiement ouverte, non expirée)
// Les essais du même voyageur (même téléphone ou même e-mail) ne comptent pas : s'il a fermé la page
// de paiement, il doit pouvoir recommencer tout de suite.
export async function paiementEnCoursSurDates(villaId: string, arrivee: string, depart: string, contact: { telephone: string; email: string }): Promise<boolean> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT 1 FROM hebergement_demandes
    WHERE villa_id = ${villaId} AND statut = 'paiement' AND expire_at > now() AND stripe_session_id IS NOT NULL
      AND arrivee < ${depart}::date AND depart > ${arrivee}::date
      AND telephone IS DISTINCT FROM ${contact.telephone || null} AND email IS DISTINCT FROM ${contact.email || null}
    LIMIT 1
  `);
  return (r.rows as Ligne[]).length > 0;
}

// Ouvre la page de paiement Stripe d'une demande déjà enregistrée (statut « paiement ») et renvoie
// son adresse. Le montant vient de la demande, recalculé côté serveur juste avant.
export async function creerSessionReservation(d: {
  demandeId: string;
  villaId: string;
  villaNom: string;
  photo: string | null;
  arrivee: string;
  depart: string;
  nuits: number;
  voyageurs: number;
  email: string;
  totalEur: number;
  base: string;
  retour: string;
}): Promise<string> {
  const compte = compteNouveau();
  const montant = Math.round(d.totalEur * 100);
  if (!Number.isInteger(montant) || montant < 100) throw new Error("Montant invalide.");
  const chemin = `${d.base}/hebergements/${d.villaId}`;
  const session = await stripeDuCompte(compte).checkout.sessions.create({
    mode: "payment",
    locale: "fr",
    ...CARTE_UNIQUEMENT,
    branding_settings: AFFICHAGE_PAIEMENT,
    client_reference_id: d.demandeId,
    customer_email: d.email,
    expires_at: Math.floor(Date.now() / 1000) + MINUTES_PAIEMENT * 60,
    metadata: { type: METADATA_TYPE_RESERVATION, demandeId: d.demandeId },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: montant,
          product_data: {
            name: `${d.villaNom} — ${d.nuits} nuit${d.nuits > 1 ? "s" : ""}`,
            description: `Du ${jjmm(d.arrivee)} au ${jjmm(d.depart)} · ${d.voyageurs} voyageur${d.voyageurs > 1 ? "s" : ""}`,
            ...(d.photo && /^https:\/\//.test(d.photo) ? { images: [d.photo] } : {}),
          },
        },
      },
    ],
    payment_intent_data: {
      // Autorisation d'abord : le débit n'a lieu qu'une fois la réservation créée.
      capture_method: "manual",
      description: `Réservation ${d.villaNom} — du ${jjmm(d.arrivee)} au ${jjmm(d.depart)}`,
      metadata: { type: METADATA_TYPE_RESERVATION, demandeId: d.demandeId },
    },
    success_url: `${chemin}?paiement=ok&cs={CHECKOUT_SESSION_ID}`,
    cancel_url: `${chemin}?${d.retour ? `${d.retour}&` : ""}paiement=annule`,
  });
  if (!session.url) throw new Error("Stripe n'a pas renvoyé d'adresse de paiement.");
  await getDb().execute(sql`UPDATE hebergement_demandes SET stripe_session_id = ${session.id}, stripe_compte = ${compte} WHERE id = ${d.demandeId}`);
  return session.url;
}

export type EtatPaiementReservation =
  | { etat: "confirmee"; reservationId: string | null; villaNom: string; arrivee: string; depart: string; totalEur: number }
  | { etat: "en_attente" }
  | { etat: "indisponible" }
  | { etat: "inconnue" };

async function demandeDeLaSession(sessionId: string): Promise<Ligne | null> {
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT d.*, d.arrivee::text AS arrivee_t, d.depart::text AS depart_t, v.nom AS villa_nom
    FROM hebergement_demandes d JOIN villas v ON v.id = d.villa_id
    WHERE d.stripe_session_id = ${sessionId} LIMIT 1
  `);
  return (r.rows as Ligne[])[0] ?? null;
}

function etatDepuis(d: Ligne): EtatPaiementReservation {
  if (d.statut === "acceptee") {
    // Prise par l'autre appel (webhook / retour) et pas encore finie : le voyageur patiente.
    if (!d.reservation_id && d.paiement === "autorise") return { etat: "en_attente" };
    return { etat: "confirmee", reservationId: (d.reservation_id as string | null) ?? null, villaNom: String(d.villa_nom), arrivee: String(d.arrivee_t), depart: String(d.depart_t), totalEur: Number(d.total_eur) };
  }
  if (d.statut === "refusee") return { etat: "indisponible" };
  return { etat: "en_attente" };
}

// Appelé par le webhook Stripe ET au retour du voyageur sur le site (même code, idempotent). Ne
// croit jamais le navigateur : la session est relue chez Stripe, et la réservation n'est créée que
// si la carte est bien autorisée. Une seule exécution peut prendre la demande (UPDATE atomique).
export async function finaliserReservationPayee(sessionId: string): Promise<EtatPaiementReservation> {
  const d = await demandeDeLaSession(sessionId);
  if (!d) return { etat: "inconnue" };
  if (d.statut !== "paiement") return etatDepuis(d);

  const compte: CompteStripe = d.stripe_compte === "llc" ? "llc" : "moderna";
  const stripe = stripeDuCompte(compte);
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] });
  const pi = session.payment_intent && typeof session.payment_intent !== "string" ? session.payment_intent : null;
  if (!estSessionReservation(session) || session.metadata?.demandeId !== d.id || !pi || pi.status !== "requires_capture") return { etat: "en_attente" };
  const total = Number(d.total_eur);
  if (pi.amount !== Math.round(total * 100) || pi.currency !== "eur") {
    await notifierKamelTelegram(`⚠️ Site des hébergements : montant Stripe inattendu pour ${d.nom} (${d.villa_nom}). Paiement ${pi.id} laissé en attente, à vérifier dans Stripe.`);
    return { etat: "en_attente" };
  }

  const db = getDb();
  const pris = await db.execute(sql`
    UPDATE hebergement_demandes SET statut = 'acceptee', paiement = 'autorise', stripe_payment_intent_id = ${pi.id}, traite_par = 'paiement en ligne', traite_at = now()
    WHERE id = ${d.id} AND statut = 'paiement' RETURNING id
  `);
  if ((pris.rows as Ligne[]).length === 0) {
    const relu = await demandeDeLaSession(sessionId); // prise par l'autre appel (webhook / retour)
    return relu ? etatDepuis(relu) : { etat: "inconnue" };
  }

  const sejour = `${d.villa_nom}, du ${jjmm(String(d.arrivee_t))} au ${jjmm(String(d.depart_t))}`;
  let reservationId: string;
  try {
    const f = new FormData();
    f.set("villaId", String(d.villa_id));
    f.set("guestName", String(d.nom));
    f.set("guestPhone", String(d.telephone ?? ""));
    f.set("guestEmail", String(d.email ?? ""));
    f.set("checkIn", `${d.arrivee_t}T15:00:00.000Z`);
    f.set("checkOut", `${d.depart_t}T11:00:00.000Z`);
    f.set("nbAdultes", String(d.voyageurs));
    f.set("canal", "Direct");
    f.set("loyerTotal", String(total));
    f.set("devisePaiement", "EUR");
    f.set("notes", `Réservée et payée en ligne (site des hébergements)${d.code_promo ? `, code ${d.code_promo}` : ""}.${d.message ? ` Message : ${d.message}` : ""}`);
    reservationId = (await creerReservation(f, { auteur: AUTEUR_SITE })).id;
  } catch (e) {
    // Dates prises pendant le paiement (ou création impossible) : la carte n'est pas débitée.
    await stripe.paymentIntents.cancel(pi.id).catch((err) => console.error("[hebergement] autorisation non annulée :", err));
    await db.execute(sql`UPDATE hebergement_demandes SET statut = 'refusee', paiement = 'annule' WHERE id = ${d.id}`);
    await notifierKamelTelegram(
      `⚠️ Site des hébergements : ${d.nom} a payé pour ${sejour} (${euros(total)}) mais la réservation n'a pas pu être créée (${e instanceof Error ? e.message : "erreur"}). Sa carte n'a PAS été débitée. À rappeler : ${d.telephone ?? d.email ?? "pas de contact"}.`
    );
    return { etat: "indisponible" };
  }
  await db.execute(sql`UPDATE hebergement_demandes SET reservation_id = ${reservationId} WHERE id = ${d.id}`);

  try {
    await stripe.paymentIntents.capture(pi.id);
    await db.execute(sql`UPDATE hebergement_demandes SET paiement = 'paye' WHERE id = ${d.id}`);
    // Le loyer est noté comme reçu par carte : l'équipe n'a plus rien à encaisser pour le logement.
    await assurerTableEncaissements();
    await db.execute(sql`
      INSERT INTO reservation_encaissements (reservation_id, montant, devise, moyen, montant_devise_resa, par)
      VALUES (${reservationId}, ${total}, 'EUR', 'carte', ${total}, 'Paiement en ligne (Stripe)')
    `);
    await db
      .update(reservations)
      .set({ montantPaye: total.toFixed(2), moyenPaiement: resumeEncaissements([{ montant: total, devise: "EUR", moyen: "carte" }]), updatedAt: new Date() })
      .where(eq(reservations.id, reservationId));
    await tracer({ categorie: "paiement", action: "encaissement_ajoute", libelle: "Loyer payé en ligne (Stripe)", resume: `${d.nom} · ${euros(total)}`, reservationId, villaId: String(d.villa_id), villaNom: String(d.villa_nom), auteur: AUTEUR_SITE });
    await notifierKamelTelegram(`💳 Réservation payée en ligne : ${sejour}, ${d.voyageurs} voyageur(s), ${euros(total)} encaissés par carte — ${d.nom} (${d.telephone ?? d.email ?? ""}).`);
  } catch (e) {
    console.error("[hebergement] débit impossible après création de la réservation :", e);
    await db.execute(sql`UPDATE hebergement_demandes SET paiement = 'echec_capture' WHERE id = ${d.id}`);
    await notifierKamelTelegram(
      `⚠️ Site des hébergements : réservation créée pour ${d.nom} (${sejour}) mais le débit de ${euros(total)} n'est pas passé. À encaisser dans Stripe (paiement ${pi.id}) sous 7 jours, sinon l'autorisation expire.`
    );
  }

  if (d.code_promo) {
    try {
      const c = await codePromoParCode(String(d.code_promo));
      if (c) await marquerCodeUtilise(c.id, "Réservation payée en ligne", true);
    } catch (e) {
      console.error("[hebergement] code promo non marqué :", e);
    }
  }
  return { etat: "confirmee", reservationId, villaNom: String(d.villa_nom), arrivee: String(d.arrivee_t), depart: String(d.depart_t), totalEur: total };
}
