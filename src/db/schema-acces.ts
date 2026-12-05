import { pgTable, uuid, text, timestamp, uniqueIndex, jsonb } from "drizzle-orm/pg-core";
import type { RoleAcces } from "@/lib/acces-roles";

// Comptes autorisés à ouvrir le back-office (2026-10-21, « commençons par la sécurité ») :
// jusqu'ici, n'importe quel compte Clerk avait accès à tout, et l'inscription était ouverte à
// tous sur admin.superhosts.ma/sign-up. Un compte inconnu qui se connecte est maintenant inscrit
// ici "en_attente" et ne voit que la page /acces-refuse, jusqu'à ce qu'un administrateur le
// valide dans la page Accès. Voir src/lib/acces.ts et src/proxy.ts.
//
// Table créée à la volée (assurerTableAcces) : pas de migration à lancer sur Neon.
export const accesEquipe = pgTable(
  "acces_equipe",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(), // toujours en minuscules
    nom: text("nom"),
    // admin | manager | membre (= manager, ancien défaut) | prestataire | proprietaire — voir lib/acces-roles.ts.
    role: text("role").$type<RoleAcces>().notNull().default("membre"),
    // Rôle propriétaire : les logements dont ce compte est propriétaire (son espace /mon-espace
    // mène aux liens /p/[token] et /cal/[token] de ces logements). Colonne ajoutée à la volée.
    villaIds: jsonb("villa_ids").$type<string[]>().default([]).notNull(),
    statut: text("statut").$type<"autorise" | "en_attente" | "refuse">().notNull().default("en_attente"),
    clerkUserId: text("clerk_user_id"),
    decidePar: text("decide_par"),
    decideLe: timestamp("decide_le", { withTimezone: true }),
    derniereTentative: timestamp("derniere_tentative", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("acces_equipe_email_idx").on(t.email)]
);
