"use server";

// Catalogue des extras : lecture pour tous les comptes du back-office, écriture réservée à
// l'administrateur. Fichier « use server » : uniquement des fonctions async exportées.
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { assurerTableCatalogueExtras } from "@/lib/extras-catalogue";
import { tracer } from "@/lib/journal";

export type SaisieCatalogue = {
  nom: string;
  categorie?: string | null;
  prix: number;
  devise: string;
  societe?: string | null;
  telephone?: string | null;
  email?: string | null;
  note?: string | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function exigerAdmin(): Promise<void> {
  const { userId } = await auth.protect();
  const acces = await statutAcces(userId);
  if (!estAdmin(normaliserRole(acces?.role))) throw new Error("Réservé à l'administrateur.");
}

function texte(v: string | null | undefined, max: number): string | null {
  const t = (v ?? "").trim().slice(0, max);
  return t === "" ? null : t;
}

function nettoyer(s: SaisieCatalogue) {
  const nom = texte(s.nom, 120);
  if (!nom) throw new Error("Le nom de la prestation est obligatoire.");
  const prix = Number(s.prix);
  if (!Number.isFinite(prix) || prix < 0 || prix > 10_000_000) throw new Error("Prix invalide.");
  const devise = s.devise === "MAD" ? "MAD" : "EUR";
  const email = texte(s.email, 160);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Adresse e-mail invalide.");
  return {
    nom,
    categorie: texte(s.categorie, 60),
    prix: Math.round(prix * 100) / 100,
    devise,
    societe: texte(s.societe, 120),
    telephone: texte(s.telephone, 40),
    email,
    note: texte(s.note, 500),
  };
}

function libellePrix(v: { prix: number; devise: string }): string {
  return `${v.prix} ${v.devise === "MAD" ? "MAD" : "€"}`;
}

export async function ajouterExtraCatalogue(saisie: SaisieCatalogue): Promise<void> {
  await exigerAdmin();
  const v = nettoyer(saisie);
  await assurerTableCatalogueExtras();
  await getDb().execute(sql`
    INSERT INTO extras_catalogue (nom, categorie, prix, devise, societe, telephone, email, note)
    VALUES (${v.nom}, ${v.categorie}, ${v.prix}, ${v.devise}, ${v.societe}, ${v.telephone}, ${v.email}, ${v.note})
  `);
  await tracer({ categorie: "extras", action: "catalogue_extra_ajoute", libelle: "Extra ajouté au catalogue", resume: `${v.nom} · ${libellePrix(v)}${v.societe ? ` · ${v.societe}` : ""}` });
  revalidatePath("/extras/catalogue");
}

export async function modifierExtraCatalogue(id: string, saisie: SaisieCatalogue): Promise<void> {
  await exigerAdmin();
  if (!UUID_RE.test(id)) throw new Error("Entrée invalide.");
  const v = nettoyer(saisie);
  await assurerTableCatalogueExtras();
  const res = await getDb().execute(sql`
    UPDATE extras_catalogue
    SET nom = ${v.nom}, categorie = ${v.categorie}, prix = ${v.prix}, devise = ${v.devise}, societe = ${v.societe},
        telephone = ${v.telephone}, email = ${v.email}, note = ${v.note}, updated_at = now()
    WHERE id = ${id}
    RETURNING id
  `);
  if (res.rows.length === 0) throw new Error("Entrée introuvable.");
  await tracer({ categorie: "extras", action: "catalogue_extra_modifie", libelle: "Extra du catalogue modifié", resume: `${v.nom} · ${libellePrix(v)}${v.societe ? ` · ${v.societe}` : ""}` });
  revalidatePath("/extras/catalogue");
}

// Archiver plutôt que supprimer : l'entrée disparaît des propositions de devis mais reste
// récupérable.
export async function archiverExtraCatalogue(id: string, actif: boolean): Promise<void> {
  await exigerAdmin();
  if (!UUID_RE.test(id)) throw new Error("Entrée invalide.");
  await assurerTableCatalogueExtras();
  const res = await getDb().execute(sql`UPDATE extras_catalogue SET actif = ${actif}, updated_at = now() WHERE id = ${id} RETURNING nom`);
  const nom = (res.rows[0] as { nom?: string } | undefined)?.nom;
  if (!nom) throw new Error("Entrée introuvable.");
  await tracer({ categorie: "extras", action: actif ? "catalogue_extra_reactive" : "catalogue_extra_archive", libelle: actif ? "Extra du catalogue réactivé" : "Extra du catalogue archivé", resume: nom });
  revalidatePath("/extras/catalogue");
}

export async function supprimerExtraCatalogue(id: string): Promise<void> {
  await exigerAdmin();
  if (!UUID_RE.test(id)) throw new Error("Entrée invalide.");
  await assurerTableCatalogueExtras();
  const res = await getDb().execute(sql`DELETE FROM extras_catalogue WHERE id = ${id} RETURNING nom`);
  const nom = (res.rows[0] as { nom?: string } | undefined)?.nom;
  if (!nom) throw new Error("Entrée introuvable.");
  await tracer({ categorie: "extras", action: "catalogue_extra_supprime", libelle: "Extra supprimé du catalogue", resume: nom });
  revalidatePath("/extras/catalogue");
}
