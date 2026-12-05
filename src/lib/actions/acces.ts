"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accesEquipe } from "@/db/schema-acces";
import {
  assurerTableAcces,
  estAdminPermanent,
  normaliserEmail,
  statutAcces,
  viderCacheAcces,
  type RoleAcces,
  type StatutCompte,
} from "@/lib/acces";
import { tracer } from "@/lib/journal";
import { libelleRole, normaliserRole } from "@/lib/acces-roles";
import { villas } from "@/db/schema";

// Gestion des comptes du back-office (page Accès) : réservée aux administrateurs (Kamel, Fouad).
// Chaque action revérifie l'administrateur côté serveur — une action serveur reste appelable sans
// passer par la page.

export type LigneAcces = {
  id: string;
  email: string;
  nom: string | null;
  role: RoleAcces;
  villaIds: string[];
  statut: StatutCompte;
  permanent: boolean;
  decidePar: string | null;
  decideLe: string | null;
  derniereTentative: string | null;
  createdAt: string;
};

async function exigerAdmin() {
  const { userId } = await auth();
  if (!userId) throw new Error("Connexion requise.");
  const moi = await statutAcces(userId);
  if (!moi.autorise || moi.role !== "admin") throw new Error("Réservé aux administrateurs (Kamel et Fouad).");
  return moi;
}

export async function listerAcces(): Promise<LigneAcces[]> {
  await exigerAdmin();
  await assurerTableAcces();
  const lignes = await getDb()
    .select()
    .from(accesEquipe)
    .orderBy(desc(accesEquipe.derniereTentative), asc(accesEquipe.email));
  return lignes.map((l) => ({
    id: l.id,
    email: l.email,
    nom: l.nom,
    role: normaliserRole(l.role),
    villaIds: Array.isArray(l.villaIds) ? l.villaIds : [],
    statut: l.statut,
    permanent: estAdminPermanent(l.email),
    decidePar: l.decidePar,
    decideLe: l.decideLe ? l.decideLe.toISOString() : null,
    derniereTentative: l.derniereTentative ? l.derniereTentative.toISOString() : null,
    createdAt: l.createdAt.toISOString(),
  }));
}

async function ligneParId(id: string) {
  const [ligne] = await getDb().select().from(accesEquipe).where(eq(accesEquipe.id, id)).limit(1);
  if (!ligne) throw new Error("Compte introuvable.");
  return ligne;
}

export async function changerStatutAcces(id: string, statut: StatutCompte): Promise<void> {
  const moi = await exigerAdmin();
  await assurerTableAcces();
  if (!["autorise", "en_attente", "refuse"].includes(statut)) throw new Error("Statut inconnu.");
  const ligne = await ligneParId(id);
  if (estAdminPermanent(ligne.email) && statut !== "autorise") {
    throw new Error("Kamel et Fouad gardent toujours l'accès (administrateurs permanents).");
  }
  if (ligne.email === moi.email && statut !== "autorise") throw new Error("Vous ne pouvez pas retirer votre propre accès.");

  await getDb()
    .update(accesEquipe)
    .set({ statut, decidePar: moi.nom ?? moi.email, decideLe: new Date() })
    .where(eq(accesEquipe.id, id));
  viderCacheAcces(ligne.email);
  await tracer({
    categorie: "acces",
    action: statut === "autorise" ? "acces_autorise" : "acces_retire",
    libelle: statut === "autorise" ? "Accès au back-office autorisé" : "Accès au back-office retiré",
    resume: `${ligne.nom ?? ligne.email} (${ligne.email})`,
  });
  revalidatePath("/acces");
}

// Logements proposés pour un compte propriétaire (page Accès).
export async function listerLogementsPourAcces(): Promise<{ id: string; nom: string; numero: string; type: "villa" | "appartement" }[]> {
  await exigerAdmin();
  return getDb().select({ id: villas.id, nom: villas.nom, numero: villas.numero, type: villas.type }).from(villas).orderBy(asc(villas.type), asc(villas.nom));
}

const ROLES_VALIDES: RoleAcces[] = ["admin", "manager", "prestataire", "proprietaire"];

async function villaIdsValides(ids: string[] | undefined): Promise<string[]> {
  const voulus = [...new Set((ids ?? []).filter((v) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v)))];
  if (voulus.length === 0) return [];
  const existants = await getDb().select({ id: villas.id }).from(villas);
  const ok = new Set(existants.map((v) => v.id));
  return voulus.filter((v) => ok.has(v));
}

// 2026-12-05 : rôles fins (lib/acces-roles.ts). Un propriétaire doit avoir au moins un logement.
export async function changerRoleAcces(id: string, role: RoleAcces, villaIds?: string[]): Promise<void> {
  const moi = await exigerAdmin();
  await assurerTableAcces();
  if (!ROLES_VALIDES.includes(role)) throw new Error("Rôle inconnu.");
  const ligne = await ligneParId(id);
  if (estAdminPermanent(ligne.email)) throw new Error("Kamel, Fouad et Imad restent administrateurs.");
  if (ligne.email === moi.email && role !== "admin") throw new Error("Vous ne pouvez pas changer votre propre rôle.");
  const logements = role === "proprietaire" ? await villaIdsValides(villaIds) : [];
  if (role === "proprietaire" && logements.length === 0) throw new Error("Choisissez au moins un logement pour ce propriétaire.");

  await getDb()
    .update(accesEquipe)
    .set({ role, villaIds: logements, decidePar: moi.nom ?? moi.email, decideLe: new Date() })
    .where(eq(accesEquipe.id, id));
  viderCacheAcces(ligne.email);
  await tracer({
    categorie: "acces",
    action: "acces_role_modifie",
    libelle: `Compte passé ${libelleRole(role).toLowerCase()}`,
    resume: `${ligne.nom ?? ligne.email} (${ligne.email})${logements.length ? ` · ${logements.length} logement${logements.length > 1 ? "s" : ""}` : ""}`,
  });
  revalidatePath("/acces");
}

// Autorise un compte à l'avance (avant sa première connexion), par son adresse e-mail.
export async function ajouterAcces(input: { email: string; nom: string; role: RoleAcces; villaIds?: string[] }): Promise<void> {
  const moi = await exigerAdmin();
  await assurerTableAcces();
  const email = normaliserEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Adresse e-mail invalide.");
  const role: RoleAcces = ROLES_VALIDES.includes(input.role) ? input.role : "manager";
  const villaIds = role === "proprietaire" ? await villaIdsValides(input.villaIds) : [];
  if (role === "proprietaire" && villaIds.length === 0) throw new Error("Choisissez au moins un logement pour ce propriétaire.");
  const nom = input.nom.trim() || null;

  await getDb()
    .insert(accesEquipe)
    .values({ email, nom, role, villaIds, statut: "autorise", decidePar: moi.nom ?? moi.email, decideLe: new Date() })
    .onConflictDoUpdate({
      target: accesEquipe.email,
      set: { statut: "autorise", role, villaIds, nom: nom ?? undefined, decidePar: moi.nom ?? moi.email, decideLe: new Date() },
    });
  viderCacheAcces(email);
  await tracer({
    categorie: "acces",
    action: "acces_autorise",
    libelle: "Accès au back-office autorisé",
    resume: `${nom ?? email} (${email}) · ${libelleRole(role).toLowerCase()}`,
  });
  revalidatePath("/acces");
}
