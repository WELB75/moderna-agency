"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries } from "@/db/schema";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { estCaissePerso, nomCaissePerso } from "@/lib/caisses-perso";
import { exigerAccesCaisse } from "@/lib/caisses-perso-acces";
import { assurerTablesRemises } from "@/lib/caisses-remises-db";
import { tracer } from "@/lib/journal";

async function exigerAdmin(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new Error("Connexion requise.");
  const acces = await statutAcces(userId);
  if (!estAdmin(normaliserRole(acces.role))) throw new Error("Seul un administrateur peut confirmer une remise.");
  const user = await currentUser();
  return user?.fullName ?? user?.username ?? "Administrateur";
}

// « Je remets » : regroupe tous les extras en espèces encaissés par cette personne dans la devise
// donnée et pas encore remis, en une remise en attente de confirmation.
export async function declarerRemise(personne: string, devise: string): Promise<{ montant: number; nb: number }> {
  await auth.protect();
  if (!estCaissePerso(personne)) throw new Error("Caisse invalide.");
  await exigerAccesCaisse(personne);
  await assurerTablesRemises();
  const user = await currentUser();
  const par = user?.fullName ?? user?.username ?? "Équipe";
  const db = getDb();

  const ids = await db.execute(sql`
    SELECT e.id, e.montant FROM reservation_encaissements e
    WHERE e.objet = 'extra' AND e.moyen = 'especes' AND e.reverse_mode IS NULL AND e.remise_id IS NULL
      AND e.devise = ${devise} AND lower(split_part(trim(coalesce(e.par, '')), ' ', 1)) = ${personne}
  `);
  const lignes = ids.rows as { id: string; montant: string }[];
  if (lignes.length === 0) throw new Error("Rien à remettre pour le moment.");
  const total = lignes.reduce((s, l) => s + Number(l.montant), 0);

  const cree = await db.execute(sql`
    INSERT INTO caisse_remises (personne, montant, devise, nb_lignes, cree_par_nom)
    VALUES (${personne}, ${total.toFixed(2)}, ${devise}, ${lignes.length}, ${par})
    RETURNING id
  `);
  const remiseId = String((cree.rows[0] as { id: string }).id);
  // Seulement les lignes encore libres : si deux appuis se croisent, une ligne n'est prise qu'une fois.
  await db.execute(sql`
    UPDATE reservation_encaissements SET remise_id = ${remiseId}::uuid
    WHERE remise_id IS NULL AND id IN (${sql.join(lignes.map((l) => sql`${l.id}::uuid`), sql`, `)})
  `);

  await tracer({ categorie: "caisse", action: "remise_declaree", libelle: `Remise déclarée par ${nomCaissePerso(personne)}`, resume: `${total.toFixed(2)} ${devise} · ${lignes.length} extra(s) · en attente de confirmation` });
  revalidatePath("/caisse");
  return { montant: total, nb: lignes.length };
}

// Le déclarant retire sa remise tant qu'elle n'est pas confirmée : les extras redeviennent « à remettre ».
export async function annulerRemise(remiseId: string): Promise<void> {
  await auth.protect();
  await assurerTablesRemises();
  const db = getDb();
  const r = (await db.execute(sql`SELECT personne, statut FROM caisse_remises WHERE id = ${remiseId}::uuid`)).rows[0] as { personne: string; statut: string } | undefined;
  if (!r) throw new Error("Remise introuvable.");
  await exigerAccesCaisse(r.personne);
  if (r.statut !== "en_attente") throw new Error("Cette remise est déjà traitée.");
  await db.execute(sql`UPDATE reservation_encaissements SET remise_id = NULL WHERE remise_id = ${remiseId}::uuid`);
  await db.execute(sql`DELETE FROM caisse_remises WHERE id = ${remiseId}::uuid`);
  await tracer({ categorie: "caisse", action: "remise_annulee", libelle: `Remise annulée (${nomCaissePerso(r.personne)})`, resume: remiseId });
  revalidatePath("/caisse");
}

// « Reçu » : un administrateur confirme. Une entrée « extra » en espèces est alors écrite dans la
// caisse société (elle n'entre pas dans le solde société : extras et loyers sont des recettes).
// `montantRecu` différent du déclaré : l'écart est gardé en clair dans le motif.
export async function confirmerRemise(remiseId: string, montantRecu?: number): Promise<void> {
  const admin = await exigerAdmin();
  await assurerTablesRemises();
  const db = getDb();
  const r = (await db.execute(sql`SELECT personne, montant, devise, statut, nb_lignes FROM caisse_remises WHERE id = ${remiseId}::uuid`)).rows[0] as
    | { personne: string; montant: string; devise: string; statut: string; nb_lignes: number }
    | undefined;
  if (!r) throw new Error("Remise introuvable.");
  if (r.statut !== "en_attente") throw new Error("Cette remise est déjà traitée.");
  const declare = Number(r.montant);
  const recu = montantRecu != null && Number.isFinite(montantRecu) && montantRecu >= 0 ? montantRecu : declare;
  const ecart = Math.round((recu - declare) * 100) / 100;
  const nom = nomCaissePerso(r.personne);
  const user = await currentUser();

  const [entree] = await db
    .insert(cashEntries)
    .values({
      type: "extra",
      caisse: "societe",
      financePar: "societe",
      moyenPaiement: "especes",
      montant: recu.toFixed(2),
      devise: r.devise,
      description: `Remise de ${nom} : ${r.nb_lignes} extra(s) encaissé(s) chez les clients${ecart !== 0 ? ` (déclaré ${declare.toFixed(2)}, écart ${ecart.toFixed(2)})` : ""}`,
      responsable: nom,
      photoUrls: [],
      createdByUserId: user?.id ?? "inconnu",
      createdByName: admin,
    })
    .returning({ id: cashEntries.id });

  await db.execute(sql`
    UPDATE caisse_remises SET statut = 'confirmee', montant_recu = ${recu.toFixed(2)}, traite_par_nom = ${admin}, traite_le = now(),
      motif = ${ecart !== 0 ? `Écart de ${ecart.toFixed(2)} ${r.devise}` : null}, cash_entry_id = ${entree.id}::uuid
    WHERE id = ${remiseId}::uuid
  `);
  await tracer({ categorie: "caisse", action: "remise_confirmee", libelle: `Remise de ${nom} reçue`, resume: `${recu.toFixed(2)} ${r.devise}${ecart !== 0 ? ` (écart ${ecart.toFixed(2)})` : ""}` });
  revalidatePath("/caisse");
}

// Refus par un administrateur : les extras redeviennent « à remettre », le motif est gardé.
export async function refuserRemise(remiseId: string, motif: string): Promise<void> {
  const admin = await exigerAdmin();
  await assurerTablesRemises();
  const db = getDb();
  const r = (await db.execute(sql`SELECT personne, statut FROM caisse_remises WHERE id = ${remiseId}::uuid`)).rows[0] as { personne: string; statut: string } | undefined;
  if (!r) throw new Error("Remise introuvable.");
  if (r.statut !== "en_attente") throw new Error("Cette remise est déjà traitée.");
  await db.execute(sql`UPDATE reservation_encaissements SET remise_id = NULL WHERE remise_id = ${remiseId}::uuid`);
  await db.execute(sql`
    UPDATE caisse_remises SET statut = 'refusee', traite_par_nom = ${admin}, traite_le = now(), motif = ${motif.trim().slice(0, 300) || "Refusée"}
    WHERE id = ${remiseId}::uuid
  `);
  await tracer({ categorie: "caisse", action: "remise_refusee", libelle: `Remise de ${nomCaissePerso(r.personne)} refusée`, resume: motif.trim().slice(0, 200) });
  revalidatePath("/caisse");
}
