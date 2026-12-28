"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { tarifMenageDeLaReservation } from "@/lib/menage-jours";
import { tracer } from "@/lib/journal";

// Gros ménage AVANT l'arrivée (après des travaux, par exemple) — demande de Mohamed, 2026-12-28 :
// plusieurs femmes de ménage possibles, une note et un montant chacune. Ce n'est pas du ménage
// pendant le séjour : lignes personnel_affectations de moment « arrivee », payées et portées en
// caisse comme les autres. « Qui paie » reste à décider tant qu'on ne l'a pas choisi.
export type Payeur = "moderna" | "proprietaire" | null;
type Resultat = { ok: true } | { ok: false; erreur: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function rafraichir(reservationId: string) {
  revalidatePath("/dashboard");
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/personnel");
  revalidatePath("/caisse");
}

async function ligne(affectationId: string) {
  if (!UUID_RE.test(affectationId)) return null;
  const [a] = await getDb()
    .select({ reservationId: personnelAffectations.reservationId, payeAt: personnelAffectations.payeAt, cashEntryId: personnelAffectations.cashEntryId, nom: personnel.nom, villaId: reservations.villaId, villaNom: villas.nom })
    .from(personnelAffectations)
    .innerJoin(personnel, eq(personnel.id, personnelAffectations.personnelId))
    .innerJoin(reservations, eq(reservations.id, personnelAffectations.reservationId))
    .leftJoin(villas, eq(villas.id, reservations.villaId))
    .where(and(eq(personnelAffectations.id, affectationId), eq(personnelAffectations.moment, "arrivee")))
    .limit(1);
  return a ?? null;
}

export async function ajouterGrosMenage(reservationId: string, personnelId: string): Promise<Resultat> {
  await auth.protect();
  if (!UUID_RE.test(reservationId) || !UUID_RE.test(personnelId)) return { ok: false, erreur: "Demande invalide." };
  const db = getDb();
  const [p] = await db.select({ nom: personnel.nom, role: personnel.role }).from(personnel).where(eq(personnel.id, personnelId)).limit(1);
  if (!p || p.role !== "menage") return { ok: false, erreur: "Femme de ménage introuvable." };
  const montantMenage = await tarifMenageDeLaReservation(reservationId);
  const [cree] = await db
    .insert(personnelAffectations)
    .values({ reservationId, personnelId, moment: "arrivee", montantMenage })
    .onConflictDoNothing()
    .returning({ id: personnelAffectations.id });
  if (!cree) return { ok: false, erreur: `${p.nom} est déjà notée pour ce gros ménage.` };
  await tracer({ categorie: "personnel", action: "affectation_ajoutee", libelle: "Gros ménage avant l'arrivée", resume: `${p.nom} : ${montantMenage} MAD`, reservationId });
  rafraichir(reservationId);
  return { ok: true };
}

export async function definirMontantGrosMenage(affectationId: string, montant: number): Promise<Resultat> {
  await auth.protect();
  if (!Number.isInteger(montant) || montant < 0 || montant > 10000) return { ok: false, erreur: "Montant invalide." };
  const a = await ligne(affectationId);
  if (!a) return { ok: false, erreur: "Ligne introuvable." };
  if (a.payeAt) return { ok: false, erreur: "Déjà payé : annulez le paiement avant de changer le montant." };
  await getDb().update(personnelAffectations).set({ montantMenage: montant }).where(eq(personnelAffectations.id, affectationId));
  await tracer({ categorie: "personnel", action: "affectation_jours", libelle: "Montant du gros ménage modifié", resume: `${a.nom} : ${montant} MAD`, villaId: a.villaId, villaNom: a.villaNom, reservationId: a.reservationId });
  rafraichir(a.reservationId);
  return { ok: true };
}

export async function definirPayeurGrosMenage(affectationId: string, payeur: Payeur): Promise<Resultat> {
  await auth.protect();
  if (payeur !== null && payeur !== "moderna" && payeur !== "proprietaire") return { ok: false, erreur: "Choix invalide." };
  const a = await ligne(affectationId);
  if (!a) return { ok: false, erreur: "Ligne introuvable." };
  const db = getDb();
  await db.update(personnelAffectations).set({ payeur }).where(eq(personnelAffectations.id, affectationId));
  // Dépense déjà en caisse : à la charge du propriétaire, elle prend la catégorie qui la fait
  // apparaître sur son bilan (lib/bilan-proprietaire.ts).
  if (a.cashEntryId) await db.update(cashEntries).set({ categorie: payeur === "proprietaire" ? "autre" : null }).where(eq(cashEntries.id, a.cashEntryId));
  await tracer({ categorie: "personnel", action: "affectation_jours", libelle: "Gros ménage : qui paie", resume: `${a.nom} : ${payeur ?? "à décider"}`, villaId: a.villaId, villaNom: a.villaNom, reservationId: a.reservationId });
  rafraichir(a.reservationId);
  return { ok: true };
}
