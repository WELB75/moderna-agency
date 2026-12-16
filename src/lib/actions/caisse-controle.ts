"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries } from "@/db/schema";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { estCaissePerso, nomCaissePerso } from "@/lib/caisses-perso";
import { exigerAccesCaisse } from "@/lib/caisses-perso-acces";
import { assurerTablesControle, theoriquePersonne } from "@/lib/caisses-controle-db";
import { tracer } from "@/lib/journal";

// Comptage physique : la personne saisit ce qu'elle a vraiment en main, SANS voir le théorique
// (sinon elle ajuste). L'écart est calculé et gardé ; les administrateurs le voient dans les alertes.
export async function enregistrerComptage(personne: string, devise: string, compte: number): Promise<{ ecart: number; theorique: number }> {
  await auth.protect();
  if (!estCaissePerso(personne)) throw new Error("Caisse invalide.");
  await exigerAccesCaisse(personne);
  if (!Number.isFinite(compte) || compte < 0 || compte > 10_000_000) throw new Error("Montant invalide.");
  await assurerTablesControle();
  const user = await currentUser();
  const { total } = await theoriquePersonne(personne, devise);
  const ecart = Math.round((compte - total) * 100) / 100;
  await getDb().execute(sql`
    INSERT INTO caisse_comptages (personne, devise, compte, theorique, ecart, par)
    VALUES (${personne}, ${devise}, ${compte.toFixed(2)}, ${total.toFixed(2)}, ${ecart.toFixed(2)}, ${user?.fullName ?? user?.username ?? "Équipe"})
  `);
  await tracer({ categorie: "caisse", action: "caisse_comptee", libelle: `Caisse de ${nomCaissePerso(personne)} comptée`, resume: `${compte.toFixed(2)} ${devise} comptés, ${total.toFixed(2)} attendus, écart ${ecart.toFixed(2)}` });
  revalidatePath("/caisse");
  return { ecart, theorique: total };
}

// Restaure un mouvement supprimé (et son écriture liée) depuis la corbeille. Administrateurs seulement.
export async function restaurerMouvement(corbeilleId: string): Promise<void> {
  const { userId } = await auth();
  if (!userId) throw new Error("Connexion requise.");
  const acces = await statutAcces(userId);
  if (!estAdmin(normaliserRole(acces.role))) throw new Error("Réservé aux administrateurs.");
  await assurerTablesControle();
  const db = getDb();
  const ligne = (await db.execute(sql`SELECT entree, liee, restaure_le FROM caisse_corbeille WHERE id = ${corbeilleId}::uuid`)).rows[0] as
    | { entree: Record<string, unknown>; liee: Record<string, unknown> | null; restaure_le: string | null }
    | undefined;
  if (!ligne) throw new Error("Mouvement introuvable.");
  if (ligne.restaure_le) throw new Error("Déjà restauré.");
  const retablir = async (e: Record<string, unknown>) => {
    const existe = await db.select({ id: cashEntries.id }).from(cashEntries).where(eq(cashEntries.id, String(e.id))).limit(1);
    if (existe.length > 0) return;
    // Sans le lien d'abord : les deux écritures se pointent l'une l'autre, le lien est remis ensuite.
    await db.insert(cashEntries).values({ ...(e as object), linkedEntryId: null, createdAt: new Date(String(e.createdAt)) } as typeof cashEntries.$inferInsert);
  };
  await retablir(ligne.entree);
  if (ligne.liee) await retablir(ligne.liee);
  if (ligne.liee) {
    await db.update(cashEntries).set({ linkedEntryId: String(ligne.liee.id) }).where(eq(cashEntries.id, String(ligne.entree.id)));
    await db.update(cashEntries).set({ linkedEntryId: String(ligne.entree.id) }).where(eq(cashEntries.id, String(ligne.liee.id)));
  }
  await db.execute(sql`UPDATE caisse_corbeille SET restaure_le = now() WHERE id = ${corbeilleId}::uuid`);
  await tracer({ categorie: "caisse", action: "mouvement_caisse_restaure", libelle: "Mouvement de caisse restauré", resume: `${String(ligne.entree.montant)} ${String(ligne.entree.devise)} · ${String(ligne.entree.type)}` });
  revalidatePath("/caisse");
}
