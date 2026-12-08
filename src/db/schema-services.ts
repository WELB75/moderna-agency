import { pgTable, uuid, text, integer, timestamp, index } from "drizzle-orm/pg-core";
import { reservations } from "./schema";

// Demandes de services/activités faites par le voyageur depuis son lien /sejour/[id]
// (2026-11-18, test sans tarifs : il coche, choisit le jour, l'heure et le nombre de personnes).
// Une ligne par service demandé ; l'équipe confirme ou refuse depuis /demandes.
// Table créée à la main (CREATE TABLE IF NOT EXISTS), pas via db:push.
//
// 2026-12-05 (extras payants, comme la Guest Page SuperHote) : à la confirmation, l'équipe pose
// un montant en dirhams ; le voyageur règle ensuite en ligne depuis son espace (Stripe Checkout,
// voir lib/extras-paiement.ts). Colonnes ajoutées à la volée (ALTER TABLE ... IF NOT EXISTS).
export type PaiementExtraStatut = "non_demande" | "a_payer" | "payee";

export const demandesServices = pgTable(
  "demandes_services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reservationId: uuid("reservation_id").references(() => reservations.id, { onDelete: "cascade" }).notNull(),
    serviceKey: text("service_key").notNull(), // clé du catalogue, voir lib/services-catalogue.ts
    serviceLabel: text("service_label").notNull(), // libellé figé (français) au moment de la demande
    jour: text("jour").notNull(), // AAAA-MM-JJ
    heure: text("heure").notNull(), // HH:MM, ou "flexible"
    nbPersonnes: integer("nb_personnes").notNull().default(1),
    note: text("note"),
    statut: text("statut").$type<"demandee" | "confirmee" | "refusee" | "terminee">().notNull().default("demandee"),
    // Montant confirmé par l'équipe, en dirhams (null = pas de prix posé : règlement sur place ou offert).
    montantMad: integer("montant_mad"),
    paiementStatut: text("paiement_statut").$type<PaiementExtraStatut>().notNull().default("non_demande"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    payeeAt: timestamp("payee_at", { withTimezone: true }),
    // Photo des bagages arrivés à la villa (services bagages), posée par l'équipe, visible du voyageur.
    photoUrl: text("photo_url"),
    // Bagages passant par le bureau : null (pas encore pris), "pris" (en consigne), "rendu".
    bagageEtape: text("bagage_etape").$type<"pris" | "rendu">(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("demandes_services_reservation_idx").on(t.reservationId)]
);
