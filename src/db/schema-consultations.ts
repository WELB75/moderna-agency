import { pgTable, uuid, text, integer, boolean, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

// Preuve d'ouverture des liens envoyés aux voyageurs — Kamel, 2026-12-06 : « ajoute une sécurité
// chez nous, pour avoir la preuve qu'ils ont bien cliqué sur l'url, avoir l'IP, le pays, la ville,
// et l'heure où ils ont bien cliqué ». Une ligne par voyageur/appareil et par heure : si le client
// conteste (« je n'ai jamais reçu le lien », « je n'ai pas vu les conditions »), l'équipe a la date,
// l'heure, l'IP et la ville d'où le lien a été ouvert.
//
// Volontairement SANS clé étrangère vers reservations, comme le journal (schema-journal.ts) : la
// trace doit survivre à la suppression de la réservation. Table créée à la volée si elle n'existe
// pas encore (voir assurerTableConsultations dans src/lib/consultations-lien.ts) : pas de migration
// à lancer à la main sur Neon.
export const consultationsLien = pgTable(
  "consultations_lien",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reservationId: uuid("reservation_id").notNull(),
    // Quel lien a été ouvert : "sejour" (espace voyageur) pour l'instant, prévu pour les autres
    // liens client (fiche police, conditions, caution).
    cible: text("cible").notNull(),
    // IP publique vue par Vercel. "?" quand l'en-tête manque (jamais NULL : sert à l'unicité).
    ip: text("ip").notNull().default("?"),
    pays: text("pays"),
    paysCode: text("pays_code"),
    ville: text("ville"),
    region: text("region"),
    appareil: text("appareil"), // "iPhone · Safari"
    userAgent: text("user_agent"),
    // Aperçu automatique (WhatsApp, Facebook, Gmail...) et non un vrai clic du voyageur : gardé
    // pour l'explication, mais jamais compté comme preuve d'ouverture.
    robot: boolean("robot").notNull().default(false),
    // Heure marocaine "AAAA-MM-JJTHH" : regroupe les rechargements d'une même visite en une ligne
    // (compteur `vues`) au lieu d'une ligne par rafraîchissement.
    creneau: text("creneau").notNull(),
    vues: integer("vues").notNull().default(1),
    premiereVue: timestamp("premiere_vue", { withTimezone: true }).defaultNow().notNull(),
    derniereVue: timestamp("derniere_vue", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("consultations_lien_visite_idx").on(t.reservationId, t.cible, t.ip, t.creneau),
    index("consultations_lien_reservation_idx").on(t.reservationId),
    index("consultations_lien_vue_idx").on(t.derniereVue),
  ]
);
