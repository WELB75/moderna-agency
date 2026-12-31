"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { assurerTableLignes, chargerContexteOptions, etatOptionsReservation, lignesDeLaReservation, type EtatOptions } from "@/lib/compta-reservation";
import {
  CATEGORIES_LIGNES,
  OPTIONS_RAPIDES,
  arrondir,
  basculerOption,
  ajouterLigneLibre,
  changerQuantite,
  modifierLigneIndex,
  retirerLigneIndex,
  lireNombre,
  modifierLigne,
  totalFacture,
  formaterMontant,
  formaterTotaux,
  totauxParDevise,
  type LigneFacture,
  type ModificationLigne,
  deviseDeLigne,
  cleLigneExtra,
  estExtra,
  FORMULES_CUISINE,
  libelleCuisine,
  prixFormuleCuisine,
  type FormuleCuisine,
  type CategorieLigne,
} from "@/lib/compta-reservation-format";
import { tracer } from "@/lib/journal";
import { margesDeLaReservation, synchroniserVentesExtras, type MargeLigne } from "@/lib/extras-ventes-db";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { DEVISES_RESERVATION } from "@/lib/devises";

export type LigneSaisie = { categorie: string; libelle: string; quantite: string | number; prixUnitaire: string | number; devise?: string | null };

// Devises acceptées sur une ligne ; vide = devise de la réservation.
const DEVISES_LIGNE = new Set<string>(DEVISES_RESERVATION.map((d) => d.code));
const deviseLigneValide = (d: string | null | undefined): string | null => (d && DEVISES_LIGNE.has(d) ? d : null);

const CATEGORIES_VALIDES = new Set<string>(CATEGORIES_LIGNES.map((c) => c.id));

// Remplace toutes les lignes facturées de la réservation (le formulaire envoie la liste
// complète). Une ligne vide (ni libellé ni montant) est ignorée. `aligner` met aussi le loyer de
// la réservation au total des lignes, pour que la fiche, le tableau de bord et les statistiques
// parlent du même chiffre.
export async function enregistrerLignesReservation(reservationId: string, lignes: LigneSaisie[], aligner: boolean) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");
  if (lignes.length > 40) throw new Error("Trop de lignes (40 maximum).");

  const propres = lignes
    .map((l) => ({
      categorie: (CATEGORIES_VALIDES.has(l.categorie) ? l.categorie : "autre") as CategorieLigne,
      libelle: String(l.libelle ?? "").trim().slice(0, 140),
      quantite: arrondir(Math.max(0, lireNombre(l.quantite))),
      prixUnitaire: arrondir(lireNombre(l.prixUnitaire)),
      devise: deviseLigneValide(l.devise),
    }))
    .filter((l) => l.libelle !== "" || l.prixUnitaire !== 0);

  for (const l of propres) {
    if (l.quantite === 0) throw new Error(`La quantité de « ${l.libelle || "ligne"} » doit être supérieure à 0.`);
    if (Math.abs(l.quantite * l.prixUnitaire) > 1_000_000) throw new Error("Montant trop élevé.");
  }

  await assurerTableLignes();
  const db = getDb();
  // Les notes par prestation ne passent pas par ce formulaire : on les reporte d'après la clé.
  const anciennes = await lignesDeLaReservation(reservationId);
  const notes = new Map(anciennes.filter((a) => a.note).map((a) => [cleLigneExtra(a), a.note as string]));
  const pieces = new Map(anciennes.filter((a) => (a.piecesJointes ?? []).length > 0).map((a) => [cleLigneExtra(a), a.piecesJointes as string[]]));
  await db.execute(sql`DELETE FROM reservation_lignes WHERE reservation_id = ${reservationId}`);
  let ordre = 0;
  for (const l of propres) {
    const libelle = l.libelle || CATEGORIES_LIGNES.find((c) => c.id === l.categorie)?.label || "Ligne";
    await db.execute(sql`
      INSERT INTO reservation_lignes (reservation_id, categorie, libelle, quantite, prix_unitaire, ordre, devise, note, pieces_jointes)
      VALUES (${reservationId}, ${l.categorie}, ${libelle}, ${l.quantite}, ${l.prixUnitaire}, ${ordre++}, ${l.devise}, ${notes.get(cleLigneExtra({ categorie: l.categorie, libelle })) ?? null}, ${JSON.stringify(pieces.get(cleLigneExtra({ categorie: l.categorie, libelle })) ?? [])}::jsonb)
    `);
  }

  await reporterSuivi(reservationId, anciennes);
  await synchroniserVentesExtras(reservationId);

  const total = totalFacture(propres);
  // « Aligner » met le loyer au total des lignes : impossible (et faux) quand les devises sont
  // mélangées, on n'additionne jamais des euros et des dirhams.
  const devises = new Set(propres.map((l) => l.devise ?? "_resa"));
  if (aligner && propres.length > 0 && devises.size > 1) throw new Error("Le loyer ne peut pas être aligné quand les lignes sont dans plusieurs devises.");
  if (aligner && propres.length > 0) {
    await db.update(reservations).set({ loyerTotal: total.toFixed(2), updatedAt: new Date() }).where(eq(reservations.id, reservationId));
  }

  await tracer({
    categorie: "reservation",
    action: "detail_financier_modifie",
    libelle: "Détail financier de la réservation modifié",
    resume: `${propres.length} ligne(s), total ${await totauxTexte(reservationId, propres)}${aligner ? " · loyer aligné" : ""}`,
    reservationId,
  });

  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/dashboard");
  revalidatePath("/caisse/rapport/reservations");
}

// Note de règlement (virement, acompte, reste en espèces à l'arrivée...) : champ qui existait mais
// n'était modifiable que depuis le formulaire de paiement.
export async function enregistrerNotePaiement(reservationId: string, note: string) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");
  await getDb()
    .update(reservations)
    .set({ notesPaiement: note.trim().slice(0, 2000) || null, updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/caisse/rapport/reservations");
}

// Les lignes sont supprimées puis recréées : on reporte le mode de paiement prévu, et l'origine
// « demande du voyageur » seulement si l'équipe n'a pas changé le montant.
async function reporterSuivi(reservationId: string, anciennes: LigneFacture[]) {
  const db = getDb();
  for (const l of await lignesDeLaReservation(reservationId)) {
    const avant = anciennes.find((a) => cleLigneExtra(a) === cleLigneExtra(l));
    if (!avant) continue;
    const auto = Boolean(avant.demandeAuto) && avant.quantite * avant.prixUnitaire === l.quantite * l.prixUnitaire && (avant.devise ?? null) === (l.devise ?? null);
    await db.execute(sql`UPDATE reservation_lignes SET demande_auto = ${auto}, mode_prevu = ${avant.modePrevu ?? null} WHERE id = ${l.id}`);
  }
}

// « Le client paiera en espèces / par virement » : noté sur la ligne tant qu'elle n'est pas réglée.
export async function choisirModePrevu(reservationId: string, cle: string, mode: "especes" | "virement" | null, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  if (mode !== null && mode !== "especes" && mode !== "virement") throw new Error("Mode inconnu.");
  const ligne = (await lignesDeLaReservation(reservationId)).find((l) => cleLigneExtra(l) === cle);
  if (!ligne) throw new Error("Cet extra n'est plus sur la réservation. Recharge la page.");
  await getDb().execute(sql`UPDATE reservation_lignes SET mode_prevu = ${mode} WHERE id = ${ligne.id}`);
  return etatOptions(reservationId, deviseExtrasValide(deviseExtras));
}

// ---- Cases à cocher du tableau de bord ----

async function remplacerLignes(reservationId: string, lignes: { categorie: CategorieLigne; libelle: string; quantite: number; prixUnitaire: number; devise?: string | null; note?: string | null; piecesJointes?: string[] }[]) {
  await assurerTableLignes();
  const db = getDb();
  const anciennes = await lignesDeLaReservation(reservationId);
  await db.execute(sql`DELETE FROM reservation_lignes WHERE reservation_id = ${reservationId}`);
  let ordre = 0;
  for (const l of lignes) {
    await db.execute(sql`
      INSERT INTO reservation_lignes (reservation_id, categorie, libelle, quantite, prix_unitaire, ordre, devise, note, pieces_jointes)
      VALUES (${reservationId}, ${l.categorie}, ${l.libelle}, ${l.quantite}, ${l.prixUnitaire}, ${ordre++}, ${l.devise ?? null}, ${l.note ?? null}, ${JSON.stringify(l.piecesJointes ?? [])}::jsonb)
    `);
  }
  await reporterSuivi(reservationId, anciennes);
  await synchroniserVentesExtras(reservationId);
  // Pas de revalidatePath ici : il recharge la page en cours (le tableau de bord) et referme la
  // fenêtre de note à chaque clic. L'appelant l'appelle une fois à la fermeture (rafraichirApresOptions).
}

// À appeler une fois, à la fermeture de la fenêtre de note, après des changements d'options.
export async function rafraichirApresOptions(reservationId: string) {
  await auth.protect();
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/dashboard");
  revalidatePath("/caisse/rapport/reservations");
  revalidatePath("/comptabilite");
}

// État renvoyé au tableau de bord après chaque clic : la carte se met à jour sur place, sans
// recharger la page (qui refermerait la carte dépliée). Le type EtatOptions s'importe depuis
// lib/compta-reservation.ts, JAMAIS réexporté d'ici : dans un fichier « use server », le
// `export type { EtatOptions }` du 2026-12-04 était gardé comme un export réel par la compilation
// des actions serveur, d'où « ReferenceError: EtatOptions is not defined » au chargement du module
// en production — toutes les actions de la carte (prix, jours, devise, soldé) échouaient.

const etatOptions = etatOptionsReservation;

// Devise des extras demandée par la carte, validée ; absente = celle des extras déjà saisis.
function deviseExtrasValide(d: string | null | undefined): string | null {
  return deviseLigneValide(d);
}

// Coche ou décoche une option facturée (cuisinière, piscine chauffée, ménage...) d'un seul clic.
// `deviseExtras` : devise choisie sur la carte pour les extras ; la ligne créée la garde.
export async function basculerOptionFacturee(reservationId: string, categorie: string, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  if (!OPTIONS_RAPIDES.some((o) => o.categorie === categorie)) throw new Error("Option inconnue.");
  const devise = deviseExtrasValide(deviseExtras);
  const [contexte, actuelles] = await Promise.all([chargerContexteOptions(reservationId, devise), lignesDeLaReservation(reservationId)]);
  if (!contexte) throw new Error("Réservation introuvable.");
  const apres = basculerOption(actuelles, categorie as CategorieLigne, contexte, contexte.deviseTarifs);
  if (apres === actuelles) throw new Error("Cette option n'est pas proposée pour ce logement.");
  await remplacerLignes(reservationId, apres);
  const coche = apres.some((l) => l.categorie === categorie);
  await tracer({
    categorie: "reservation",
    action: "option_facturee",
    libelle: `${coche ? "Option ajoutée" : "Option retirée"} : ${OPTIONS_RAPIDES.find((o) => o.categorie === categorie)?.label}`,
    resume: `total facturé ${await totauxTexte(reservationId, apres)}`,
    reservationId,
  });
  return etatOptions(reservationId, devise);
}

// Ajuste le nombre de jours (ou de fois) d'une option déjà cochée.
export async function changerQuantiteOption(reservationId: string, categorie: string, delta: number): Promise<EtatOptions> {
  await auth.protect();
  if (!Number.isFinite(delta) || Math.abs(delta) > 30) throw new Error("Valeur invalide.");
  const actuelles = await lignesDeLaReservation(reservationId);
  await remplacerLignes(reservationId, changerQuantite(actuelles, categorie as CategorieLigne, delta));
  return etatOptions(reservationId);
}

// Lecture de l'état des options à l'ouverture de la fenêtre de note (client, après coup).
export async function lireEtatOptions(reservationId: string): Promise<EtatOptions> {
  await auth.protect();
  return etatOptions(reservationId);
}

// Modifie le nombre de jours, le prix ou la formule d'une option déjà cochée. Choisir une formule de
// cuisinière applique son tarif par jour (dans la devise de la réservation).
export async function modifierOptionFacturee(reservationId: string, categorie: string, patch: ModificationLigne & { formule?: FormuleCuisine }): Promise<EtatOptions> {
  await auth.protect();
  if (!OPTIONS_RAPIDES.some((o) => o.categorie === categorie)) throw new Error("Option inconnue.");
  if (patch.quantite !== undefined && (!Number.isFinite(patch.quantite) || patch.quantite < 1 || patch.quantite > 90)) throw new Error("Nombre de jours invalide.");
  if (patch.prixUnitaire !== undefined && (!Number.isFinite(patch.prixUnitaire) || patch.prixUnitaire < 0 || patch.prixUnitaire > 100_000)) throw new Error("Prix invalide.");
  if (patch.devise !== undefined && patch.devise !== "EUR" && patch.devise !== "MAD") throw new Error("Devise inconnue.");
  const actuelles = await lignesDeLaReservation(reservationId);
  const ligne = actuelles.find((l) => l.categorie === categorie);
  if (!ligne) throw new Error("Cochez d'abord l'option.");
  let modification: ModificationLigne = { quantite: patch.quantite, prixUnitaire: patch.prixUnitaire, libelle: patch.libelle, devise: patch.devise };
  if (patch.formule) {
    if (categorie !== "cuisine" || !FORMULES_CUISINE.includes(patch.formule)) throw new Error("Formule inconnue.");
    // Tarif de la formule dans la devise de la ligne (celle des extras), pas celle du loyer.
    const base = await chargerContexteOptions(reservationId);
    const contexte = base ? await chargerContexteOptions(reservationId, deviseDeLigne(ligne, base.devise)) : null;
    if (!contexte) throw new Error("Réservation introuvable.");
    const prix = prixFormuleCuisine(contexte.tarifs, patch.formule);
    if (prix === null) throw new Error("La cuisinière n'est pas facturée pour ce logement.");
    modification = { ...modification, libelle: libelleCuisine(patch.formule), prixUnitaire: prix };
  }
  const apres = modifierLigne(actuelles, categorie as CategorieLigne, modification);
  await remplacerLignes(reservationId, apres);
  await tracer({
    categorie: "reservation",
    action: "option_facturee",
    libelle: `Option modifiée : ${OPTIONS_RAPIDES.find((o) => o.categorie === categorie)?.label}`,
    resume: `total facturé ${await totauxTexte(reservationId, apres)}`,
    reservationId,
  });
  return etatOptions(reservationId);
}

// Choisit la devise des NOUVEAUX extras (euros ou dirhams) : renvoie les prix fixes de cette devise.
// Aucune conversion (Kamel, 2026-12-15) : les lignes déjà saisies gardent leur devise et leur prix, et
// la devise d'une ligne se change à la main (menu à côté de son prix), sans toucher au montant. Le
// loyer et la ligne « séjour » ne bougent jamais.
export async function changerDeviseExtras(reservationId: string, devise: string): Promise<EtatOptions> {
  await auth.protect();
  if (devise !== "EUR" && devise !== "MAD") throw new Error("Devise inconnue : les extras se facturent en euros ou en dirhams.");
  return etatOptions(reservationId, devise);
}

// Texte « 1 555,00 € + 1 500,00 MAD » pour le journal : les devises ne sont jamais additionnées.
async function totauxTexte(reservationId: string, lignes: LigneFacture[]): Promise<string> {
  const [r] = await getDb().select({ devise: reservations.devisePaiement }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  const devise = r?.devise || "EUR";
  return lignes.length > 0 ? formaterTotaux(totauxParDevise(lignes, devise), devise) : formaterMontant(0, devise);
}

// ---- Options libres (écrites à la main) ----

export async function ajouterOptionLibre(reservationId: string, saisie: { libelle: string; quantite: number; prixUnitaire: number }, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  if (saisie.quantite > 365 || saisie.prixUnitaire > 100_000) throw new Error("Valeur trop élevée.");
  const devise = deviseExtrasValide(deviseExtras);
  const [contexte, actuelles] = await Promise.all([chargerContexteOptions(reservationId), lignesDeLaReservation(reservationId)]);
  if (!contexte) throw new Error("Réservation introuvable.");
  if (actuelles.length >= 40) throw new Error("Trop de lignes (40 maximum).");
  const apres = ajouterLigneLibre(actuelles, saisie, contexte, devise ?? contexte.deviseTarifs);
  if (!apres) throw new Error("Écrivez le nom de l'option et un prix.");
  await remplacerLignes(reservationId, apres);
  await tracer({
    categorie: "reservation",
    action: "option_facturee",
    libelle: `Option ajoutée : ${saisie.libelle.trim().slice(0, 60)}`,
    resume: `total facturé ${await totauxTexte(reservationId, apres)}`,
    reservationId,
  });
  return etatOptions(reservationId, devise);
}

export async function retirerOptionLibre(reservationId: string, index: number): Promise<EtatOptions> {
  await auth.protect();
  const actuelles = await lignesDeLaReservation(reservationId);
  if (!actuelles[index] || actuelles[index].categorie !== "autre") throw new Error("Option introuvable.");
  await remplacerLignes(reservationId, retirerLigneIndex(actuelles, index));
  return etatOptions(reservationId);
}

export async function modifierOptionLibre(reservationId: string, index: number, patch: ModificationLigne): Promise<EtatOptions> {
  await auth.protect();
  if (patch.quantite !== undefined && (!Number.isFinite(patch.quantite) || patch.quantite < 1 || patch.quantite > 365)) throw new Error("Nombre invalide.");
  if (patch.prixUnitaire !== undefined && (!Number.isFinite(patch.prixUnitaire) || patch.prixUnitaire < 0 || patch.prixUnitaire > 100_000)) throw new Error("Prix invalide.");
  if (patch.devise !== undefined && patch.devise !== "EUR" && patch.devise !== "MAD") throw new Error("Devise inconnue.");
  const actuelles = await lignesDeLaReservation(reservationId);
  if (!actuelles[index] || actuelles[index].categorie !== "autre") throw new Error("Option introuvable.");
  await remplacerLignes(reservationId, modifierLigneIndex(actuelles, index, patch));
  return etatOptions(reservationId);
}


// Marque la réservation comme soldée (ou annule) : un virement reçu, ou envoyé au propriétaire, règle
// ce qui restait à encaisser, sans avoir à saisir un encaissement dans chaque devise.
export async function definirSoldeReservation(reservationId: string, solde: boolean): Promise<EtatOptions> {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");
  await assurerTableLignes();
  const db = getDb();
  if (solde) {
    await db.execute(sql`INSERT INTO reservation_soldes (reservation_id) VALUES (${reservationId}) ON CONFLICT (reservation_id) DO NOTHING`);
  } else {
    await db.execute(sql`DELETE FROM reservation_soldes WHERE reservation_id = ${reservationId}`);
  }
  await tracer({
    categorie: "paiement",
    action: solde ? "reservation_soldee" : "solde_annule",
    libelle: solde ? "Réservation marquée comme soldée" : "Solde de la réservation annulé",
    reservationId,
  });
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/dashboard");
  revalidatePath("/caisse/rapport/reservations");
  revalidatePath("/comptabilite");
  return etatOptions(reservationId);
}

// Note libre sur une prestation (petit crayon) : « piscine pas encore chauffée, à encaisser plus
// tard ». `cle` désigne la ligne (voir cleLigneExtra). Note vide = la retirer. Kamel, 2026-12-10.
export async function noterLigneExtra(reservationId: string, cle: string, note: string, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  const actuelles = await lignesDeLaReservation(reservationId);
  const index = actuelles.findIndex((l) => cleLigneExtra(l) === cle);
  if (index < 0) throw new Error("Cet extra n'est plus sur la réservation. Recharge la page.");
  const texte = String(note ?? "").trim().slice(0, 300);
  await remplacerLignes(reservationId, actuelles.map((l, i) => (i === index ? { ...l, note: texte || null } : l)));
  await tracer({
    categorie: "reservation",
    action: "extra_note",
    libelle: texte ? "Note sur une prestation" : "Note retirée d'une prestation",
    resume: `${actuelles[index].libelle}${texte ? ` : ${texte}` : ""}`,
    reservationId,
  });
  return etatOptions(reservationId, deviseExtras);
}

// Pièces jointes d'une prestation (Kamel, 2026-12-12 : « il faut pouvoir mettre les photos et
// fichiers avant d'encaisser ») : rattachées à la ligne d'extra elle-même, pas à un paiement.
export async function ajouterPiecesLigneExtra(reservationId: string, cle: string, urls: string[], deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  const actuelles = await lignesDeLaReservation(reservationId);
  const index = actuelles.findIndex((l) => cleLigneExtra(l) === cle);
  if (index < 0) throw new Error("Cet extra n'est plus sur la réservation. Recharge la page.");
  const nouvelles = urls.filter((u) => typeof u === "string" && /^https:\/\//.test(u)).slice(0, 10);
  if (nouvelles.length === 0) return etatOptions(reservationId, deviseExtras);
  const fusion = [...new Set([...(actuelles[index].piecesJointes ?? []), ...nouvelles])].slice(0, 20);
  await remplacerLignes(reservationId, actuelles.map((l, i) => (i === index ? { ...l, piecesJointes: fusion } : l)));
  await tracer({ categorie: "reservation", action: "extra_piece_jointe", libelle: "Pièce jointe ajoutée à une prestation", resume: `${actuelles[index].libelle} · ${nouvelles.length} fichier(s)`, reservationId });
  return etatOptions(reservationId, deviseExtras);
}

export async function retirerPieceLigneExtra(reservationId: string, cle: string, url: string, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  const actuelles = await lignesDeLaReservation(reservationId);
  const index = actuelles.findIndex((l) => cleLigneExtra(l) === cle);
  if (index < 0) throw new Error("Cet extra n'est plus sur la réservation. Recharge la page.");
  const restantes = (actuelles[index].piecesJointes ?? []).filter((u) => u !== url);
  await remplacerLignes(reservationId, actuelles.map((l, i) => (i === index ? { ...l, piecesJointes: restantes } : l)));
  await tracer({ categorie: "reservation", action: "extra_piece_retiree", libelle: "Pièce jointe retirée d'une prestation", resume: actuelles[index].libelle, reservationId });
  return etatOptions(reservationId, deviseExtras);
}


// ---- Marge réelle des extras (administrateurs seulement) ----

async function estAdminCourant(): Promise<{ admin: boolean; nom: string }> {
  const { userId } = await auth();
  if (!userId) return { admin: false, nom: "" };
  try {
    const acces = await statutAcces(userId);
    return { admin: estAdmin(normaliserRole(acces.role)), nom: "" };
  } catch {
    return { admin: false, nom: "" };
  }
}

// Prix, coût et marge par prestation de la réservation. Vide pour un compte non administrateur :
// les marges ne sont jamais envoyées au navigateur de l'équipe.
export async function lireMargesExtras(reservationId: string): Promise<Record<string, MargeLigne>> {
  await auth.protect();
  if (!(await estAdminCourant()).admin) return {};
  return margesDeLaReservation(reservationId);
}

// Corrige à la main le coût d'une prestation (en dirhams, pour toute la ligne). Vide = revenir au coût
// par défaut calculé d'après les tarifs du personnel.
export async function definirCoutExtra(reservationId: string, cle: string, coutMad: number | null): Promise<Record<string, MargeLigne>> {
  await auth.protect();
  if (!(await estAdminCourant()).admin) throw new Error("Réservé aux administrateurs.");
  await assurerTableLignes();
  const db = getDb();
  if (coutMad == null) {
    await db.execute(sql`UPDATE extras_ventes SET cout_manuel = false, maj_le = now() WHERE reservation_id = ${reservationId}::uuid AND cle_ligne = ${cle}`);
    await synchroniserVentesExtras(reservationId);
  } else {
    if (!Number.isFinite(coutMad) || coutMad < 0 || coutMad > 1_000_000) throw new Error("Coût invalide.");
    await db.execute(sql`UPDATE extras_ventes SET cout_mad = ${coutMad.toFixed(2)}, cout_manuel = true, maj_le = now() WHERE reservation_id = ${reservationId}::uuid AND cle_ligne = ${cle}`);
  }
  await tracer({ categorie: "reservation", action: "extra_cout_modifie", libelle: "Coût d'une prestation modifié", resume: `${cle} : ${coutMad == null ? "coût par défaut" : `${coutMad} MAD`}`, reservationId });
  return margesDeLaReservation(reservationId);
}
