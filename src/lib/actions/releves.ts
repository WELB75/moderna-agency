"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { auteurConnecte, tracer } from "@/lib/journal";
import { assurerTablesReleve, moisTermine, moisValide, releveVilla } from "@/lib/releve-db";

async function exigerAdmin(): Promise<string | null> {
  const { userId } = await auth.protect();
  const acces = await statutAcces(userId);
  if (!estAdmin(normaliserRole(acces.role))) throw new Error("Réservé aux administrateurs.");
  await assurerTablesReleve();
  return (await auteurConnecte().catch(() => null))?.nom ?? null;
}

function lireCible(form: FormData): { villaId: string; mois: string } {
  const villaId = String(form.get("villaId") ?? "");
  const mois = String(form.get("mois") ?? "");
  if (!villaId || !moisValide(mois)) throw new Error("Relevé introuvable.");
  return { villaId, mois };
}

function nombre(form: FormData, cle: string): number | null {
  const brut = String(form.get(cle) ?? "").trim().replace(",", ".");
  if (!brut) return null;
  const n = Number(brut);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new Error("Montant invalide.");
  return Math.round(n * 100) / 100;
}

const rafraichir = () => revalidatePath("/proprietaires/releves");

export async function enregistrerLoyerReleve(form: FormData): Promise<void> {
  await exigerAdmin();
  const reservationId = String(form.get("reservationId") ?? "");
  const recuPar = String(form.get("recuPar") ?? "");
  if (!["proprietaire", "moderna", "partage"].includes(recuPar)) throw new Error("Choisis qui a reçu le loyer.");
  const montant = recuPar === "partage" ? nombre(form, "montantModerna") : null;
  if (recuPar === "partage" && montant === null) throw new Error("Indique le montant reçu par Moderna.");
  const commission = nombre(form, "commission");
  await getDb().execute(sql`
    INSERT INTO releve_loyers (reservation_id, recu_par, montant_moderna, commission)
    VALUES (${reservationId}::uuid, ${recuPar}, ${montant}, ${commission})
    ON CONFLICT (reservation_id) DO UPDATE SET recu_par = excluded.recu_par, montant_moderna = excluded.montant_moderna,
      commission = COALESCE(excluded.commission, releve_loyers.commission)
  `);
  await tracer({ categorie: "paiement", action: "releve_loyer", libelle: "Loyer d'un relevé précisé", resume: `reçu par ${recuPar}${montant !== null ? ` (${montant} €)` : ""}`, reservationId });
  rafraichir();
}

export async function validerReleve(form: FormData): Promise<void> {
  const auteur = await exigerAdmin();
  const { villaId, mois } = lireCible(form);
  if (!moisTermine(mois)) throw new Error("Le mois n'est pas terminé.");
  const v = await releveVilla(villaId, mois);
  if (!v) throw new Error("Rien à valider pour ce mois.");
  await getDb().execute(sql`
    INSERT INTO releves_proprietaire (villa_id, mois, donnees, valide_par)
    VALUES (${villaId}::uuid, ${mois}, ${JSON.stringify(v.releve)}::jsonb, ${auteur})
    ON CONFLICT (villa_id, mois) DO NOTHING
  `);
  await tracer({ categorie: "paiement", action: "releve_valide", libelle: "Relevé propriétaire validé", resume: `${v.villa} · ${mois} · solde ${v.releve.solde} €`, villaId });
  rafraichir();
}

export async function annulerValidationReleve(form: FormData): Promise<void> {
  await exigerAdmin();
  const { villaId, mois } = lireCible(form);
  await getDb().execute(sql`DELETE FROM releves_proprietaire WHERE villa_id = ${villaId}::uuid AND mois = ${mois} AND regle_le IS NULL`);
  await tracer({ categorie: "paiement", action: "releve_devalide", libelle: "Validation d'un relevé annulée", resume: mois, villaId });
  rafraichir();
}

export async function reglerReleve(form: FormData): Promise<void> {
  const auteur = await exigerAdmin();
  const { villaId, mois } = lireCible(form);
  const moyen = form.get("moyen") === "especes" ? "especes" : form.get("moyen") === "virement" ? "virement" : null;
  if (!moyen) throw new Error("Choisis virement ou espèces.");
  await getDb().execute(sql`
    UPDATE releves_proprietaire SET regle_le = now(), regle_moyen = ${moyen}, regle_par = ${auteur}
    WHERE villa_id = ${villaId}::uuid AND mois = ${mois} AND regle_le IS NULL
  `);
  await tracer({ categorie: "paiement", action: "releve_regle", libelle: "Relevé propriétaire réglé", resume: `${mois} · ${moyen === "virement" ? "virement" : "espèces"}`, villaId });
  rafraichir();
}

export async function annulerReglementReleve(form: FormData): Promise<void> {
  await exigerAdmin();
  const { villaId, mois } = lireCible(form);
  await getDb().execute(sql`UPDATE releves_proprietaire SET regle_le = NULL, regle_moyen = NULL, regle_par = NULL WHERE villa_id = ${villaId}::uuid AND mois = ${mois}`);
  await tracer({ categorie: "paiement", action: "releve_reglement_annule", libelle: "Règlement d'un relevé annulé", resume: mois, villaId });
  rafraichir();
}
