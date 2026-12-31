"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, reservations } from "@/db/schema";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { isoJourMaroc } from "@/lib/bilan-proprietaire";
import { dateValide, depensesAjoutees, reglagesDepenses, reglerDepense } from "@/lib/depenses-releve-db";
import { codeDevise } from "@/lib/devises";
import { auteurConnecte, tracer } from "@/lib/journal";
import { nowInMorocco } from "@/lib/now";
import { DEVISES_RELEVE, TYPES_DEPENSE_AJOUTEE, arrondir, lireMontant, lirePaiements, lireTaux, totalRecu, type Paiement } from "@/lib/releve";
import { assurerTablesReleve, moisEstValide, moisTermine, moisValide, releveVilla, tauxDirhams, tauxDuMois } from "@/lib/releve-db";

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

const rafraichir = () => revalidatePath("/proprietaires/releves");

// Les erreurs de saisie sont renvoyées (et non levées) : en production, Next masque le texte des
// exceptions des actions serveur.
export type Resultat = { ok: true } | { ok: false; message: string };
const refus = (message: string): Resultat => ({ ok: false, message });
const MOIS_FERME = "Ce relevé est déjà validé : clique d'abord sur « Modifier » en bas du relevé.";

async function reservationOuverte(reservationId: string) {
  const [r] = await getDb().select({ villaId: reservations.villaId, checkIn: reservations.checkIn, devise: reservations.devisePaiement, nom: reservations.guestName }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!r?.villaId) return { erreur: "Réservation introuvable." };
  if (await moisEstValide(r.villaId, new Date(r.checkIn).toISOString().slice(0, 7))) return { erreur: MOIS_FERME };
  return { resa: r };
}

export async function validerRecette(saisie: { reservationId: string; paiements: unknown; menageInclus: boolean | null }): Promise<Resultat> {
  const auteur = await exigerAdmin();
  const lus = lirePaiements(saisie.paiements);
  if ("erreur" in lus) return refus(lus.erreur);
  const menageInclus = typeof saisie.menageInclus === "boolean" ? saisie.menageInclus : null;
  const { resa, erreur } = await reservationOuverte(saisie.reservationId);
  if (!resa) return refus(erreur);
  const taux = await tauxDirhams(await tauxDuMois(new Date(resa.checkIn).toISOString().slice(0, 7)));
  const paiements: Paiement[] = lus.paiements.map((p) => ({ ...p, mad: arrondir(p.montant * taux[p.devise]) }));
  const encaisseurs = new Set(paiements.map((p) => p.par));
  const recuPar = encaisseurs.size > 1 ? "partage" : [...encaisseurs][0];
  await getDb().execute(sql`
    INSERT INTO releve_loyers (reservation_id, recu_par, paiements, menage_facture, versement_exact, valide_le, valide_par)
    VALUES (${saisie.reservationId}::uuid, ${recuPar}, ${JSON.stringify(paiements)}::jsonb, ${menageInclus}, true, now(), ${auteur})
    ON CONFLICT (reservation_id) DO UPDATE SET recu_par = excluded.recu_par, montant_moderna = NULL, paiements = excluded.paiements, menage_facture = excluded.menage_facture, versement_exact = true, valide_le = excluded.valide_le, valide_par = excluded.valide_par
  `);
  await tracer({
    categorie: "paiement",
    action: "releve_recette_validee",
    libelle: "Recette d'un relevé validée",
    resume: `${resa.nom} · ${paiements.map((p) => `${p.par === "moderna" ? "Moderna" : "propriétaire"} ${p.montant} ${p.devise} (${p.moyen === "virement" ? "virement" : "espèces"})`).join(" + ")} · ${totalRecu(paiements)} MAD · facturé en ${codeDevise(resa.devise)}${menageInclus === null ? "" : menageInclus ? " · ménage compris" : " · sans ménage"}`,
    reservationId: saisie.reservationId,
  });
  rafraichir();
  return { ok: true };
}

export async function enregistrerTauxMois(mois: string, saisie: { eur: string; usd: string }): Promise<Resultat> {
  const auteur = await exigerAdmin();
  if (!moisValide(mois)) return refus("Mois introuvable.");
  const eur = lireTaux(saisie.eur);
  const usd = lireTaux(saisie.usd);
  if (eur === null || usd === null) return refus("Indique combien de dirhams valent 1 € et 1 $ (entre 5 et 20).");
  await getDb().execute(sql`
    INSERT INTO releve_taux (mois, eur, usd, saisi_par) VALUES (${mois}, ${eur}, ${usd}, ${auteur})
    ON CONFLICT (mois) DO UPDATE SET eur = excluded.eur, usd = excluded.usd, saisi_par = excluded.saisi_par, saisi_le = now()
  `);
  await tracer({ categorie: "paiement", action: "releve_taux", libelle: "Taux de change d'un mois enregistré", resume: `${mois} · 1 € = ${eur} MAD · 1 $ = ${usd} MAD` });
  rafraichir();
  return { ok: true };
}

export async function rouvrirRecette(reservationId: string): Promise<Resultat> {
  await exigerAdmin();
  const { resa, erreur } = await reservationOuverte(reservationId);
  if (!resa) return refus(erreur);
  await getDb().execute(sql`UPDATE releve_loyers SET valide_le = NULL, valide_par = NULL WHERE reservation_id = ${reservationId}::uuid`);
  await tracer({ categorie: "paiement", action: "releve_recette_rouverte", libelle: "Validation d'une recette retirée", resume: resa.nom, reservationId });
  rafraichir();
  return { ok: true };
}

// Ménage transmis par la plateforme : le facturer ou non au propriétaire.
export async function facturerMenage(reservationId: string, facture: boolean): Promise<Resultat> {
  await exigerAdmin();
  const { resa, erreur } = await reservationOuverte(reservationId);
  if (!resa) return refus(erreur);
  await getDb().execute(sql`
    INSERT INTO releve_loyers (reservation_id, menage_facture) VALUES (${reservationId}::uuid, ${facture})
    ON CONFLICT (reservation_id) DO UPDATE SET menage_facture = excluded.menage_facture
  `);
  await tracer({ categorie: "paiement", action: "releve_menage", libelle: "Ménage d'un relevé corrigé", resume: `${resa.nom} · ${facture ? "facturé au propriétaire" : "non facturé au propriétaire"}`, reservationId });
  rafraichir();
  return { ok: true };
}

export async function reglerDepenseReleve(id: string, reglage: { date?: string; facturee?: boolean }): Promise<Resultat> {
  await exigerAdmin();
  const [d] = await getDb().select({ villaId: cashEntries.villaId, type: cashEntries.type, description: cashEntries.description, createdAt: cashEntries.createdAt }).from(cashEntries).where(eq(cashEntries.id, id)).limit(1);
  if (!d?.villaId || d.type !== "depense") return refus("Dépense introuvable.");
  if (reglage.date !== undefined) {
    if (!dateValide(reglage.date)) return refus("Date invalide.");
    if (reglage.date > nowInMorocco().toISOString().slice(0, 10)) return refus("La date ne peut pas être dans le futur.");
  }
  const actuelle = (await reglagesDepenses()).get(id)?.date ?? isoJourMaroc(new Date(d.createdAt));
  for (const mois of new Set([actuelle.slice(0, 7), (reglage.date ?? actuelle).slice(0, 7)])) {
    if (await moisEstValide(d.villaId, mois)) return refus(mois === actuelle.slice(0, 7) ? MOIS_FERME : "Le relevé du mois choisi est déjà validé pour ce logement.");
  }
  await reglerDepense(id, reglage);
  await tracer({
    categorie: "caisse",
    action: "releve_depense_reglee",
    libelle: "Dépense d'un relevé corrigée",
    resume: [d.description, reglage.date ? `date ${reglage.date}` : null, reglage.facturee === undefined ? null : reglage.facturee ? "facturée au propriétaire" : "non facturée au propriétaire"].filter(Boolean).join(" · "),
    villaId: d.villaId,
  });
  rafraichir();
  return { ok: true };
}

export async function ajouterDepenseReleve(d: { villaId: string; mois: string; type: string; description: string; montant: string; devise: string; date: string; photos: string[] }): Promise<Resultat> {
  const auteur = await exigerAdmin();
  const montant = lireMontant(d.montant);
  if (!montant) return refus("Indique le montant de la dépense.");
  if (!TYPES_DEPENSE_AJOUTEE.includes(d.type)) return refus("Choisis le type de dépense.");
  if (!DEVISES_RELEVE.includes(d.devise)) return refus("Devise inconnue.");
  const description = d.description.trim().slice(0, 300);
  if (d.type === "Autre" && !description) return refus("Précise de quelle dépense il s'agit.");
  if (!moisValide(d.mois) || !dateValide(d.date) || d.date.slice(0, 7) !== d.mois) return refus("La date doit être dans le mois du relevé.");
  const photos = (Array.isArray(d.photos) ? d.photos : []).filter((u) => typeof u === "string" && /^(https:\/\/|\/)/.test(u)).slice(0, 10);
  if (await moisEstValide(d.villaId, d.mois)) return refus(MOIS_FERME);
  await getDb().execute(sql`
    INSERT INTO releve_depenses_ajoutees (villa_id, date_depense, type, description, montant, devise, photos, par)
    VALUES (${d.villaId}::uuid, ${d.date}::date, ${d.type}, ${description || null}, ${montant}, ${d.devise}, ${JSON.stringify(photos)}::jsonb, ${auteur})
  `);
  await tracer({ categorie: "paiement", action: "releve_depense_ajoutee", libelle: "Dépense ajoutée à un relevé", resume: `${d.date} · ${d.type}${description ? ` · ${description}` : ""} · ${montant} ${d.devise} (hors caisse)`, villaId: d.villaId });
  rafraichir();
  return { ok: true };
}

export async function supprimerDepenseReleve(id: string): Promise<Resultat> {
  await exigerAdmin();
  const [d] = await depensesAjoutees({ id });
  if (!d) return refus("Dépense introuvable.");
  if (await moisEstValide(d.villaId, d.date.slice(0, 7))) return refus(MOIS_FERME);
  await getDb().execute(sql`DELETE FROM releve_depenses_ajoutees WHERE id = ${id}::uuid`);
  await tracer({ categorie: "paiement", action: "releve_depense_supprimee", libelle: "Dépense retirée d'un relevé", resume: `${d.date} · ${d.type}${d.description ? ` · ${d.description}` : ""} · ${d.montant} ${d.devise} (hors caisse)`, villaId: d.villaId });
  rafraichir();
  return { ok: true };
}

export async function validerReleve(form: FormData): Promise<void> {
  const auteur = await exigerAdmin();
  const { villaId, mois } = lireCible(form);
  if (!moisTermine(mois)) throw new Error("Le mois n'est pas terminé.");
  const v = await releveVilla(villaId, mois);
  if (!v) throw new Error("Rien à valider pour ce mois.");
  if (v.releve.recettes.some((r) => !r.valideLe)) throw new Error("Valide d'abord chaque recette.");
  await getDb().execute(sql`
    INSERT INTO releves_proprietaire (villa_id, mois, donnees, valide_par)
    VALUES (${villaId}::uuid, ${mois}, ${JSON.stringify(v.releve)}::jsonb, ${auteur})
    ON CONFLICT (villa_id, mois) DO NOTHING
  `);
  await tracer({ categorie: "paiement", action: "releve_valide", libelle: "Relevé propriétaire validé", resume: `${v.villa} · ${mois} · balance ${v.releve.balance} MAD`, villaId });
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
