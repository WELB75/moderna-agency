"use server";

// Paiements d'un loyer en plusieurs fois / plusieurs devises : voir lib/encaissements.ts.
// Fichier « use server » : uniquement des fonctions async exportées (jamais de type ré-exporté).
import { cleLigneExtra, recuSurLigne } from "@/lib/compta-reservation-format";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { codeDevise, convertirMontant } from "@/lib/devises";
import { auteurConnecte, tracer } from "@/lib/journal";
import { estCanalPlateforme } from "@/lib/revenus-plateforme";
import { MOYENS_ENCAISSEMENT, resumeEncaissements, type Encaissement, type EtatEncaissements, type MoyenEncaissement } from "@/lib/encaissements";
import { synchroniserExtrasDemandes } from "@/lib/extras-demandes";
import { assurerTableEncaissements } from "@/lib/encaissements-db";
import { etatOptionsReservation, lignesDeLaReservation, type EtatOptions } from "@/lib/compta-reservation";
import { deviseDeLigne, montantLigne } from "@/lib/compta-reservation-format";

const assurerTable = assurerTableEncaissements;

type Brute = { id: string; montant: string; devise: string; moyen: string; montant_devise_resa: string; par: string | null; created_at: string | Date };

async function lire(reservationId: string): Promise<Encaissement[]> {
  const res = await getDb().execute(sql`
    SELECT id, montant, devise, moyen, montant_devise_resa, par, created_at
    FROM reservation_encaissements WHERE reservation_id = ${reservationId} AND objet = 'loyer' ORDER BY created_at
  `);
  return (res.rows as Brute[]).map((r) => ({
    id: r.id,
    montant: Number(r.montant),
    devise: codeDevise(r.devise),
    moyen: r.moyen as MoyenEncaissement,
    montantDeviseResa: Number(r.montant_devise_resa),
    par: r.par,
    le: new Date(r.created_at).toISOString(),
  }));
}

async function chargerResa(reservationId: string) {
  const [r] = await getDb()
    .select({
      loyerTotal: reservations.loyerTotal,
      montantPaye: reservations.montantPaye,
      devise: reservations.devisePaiement,
      canal: reservations.canal,
      guestName: reservations.guestName,
      villaId: reservations.villaId,
      villaNom: villas.nom,
    })
    .from(reservations)
    .leftJoin(villas, eq(villas.id, reservations.villaId))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) throw new Error("Réservation introuvable.");
  return r;
}

async function etat(reservationId: string): Promise<EtatEncaissements> {
  const [r, encaissements] = await Promise.all([chargerResa(reservationId), lire(reservationId)]);
  return {
    encaissements,
    devise: codeDevise(r.devise),
    loyerTotal: r.loyerTotal != null ? Number(r.loyerTotal) : null,
    montantPaye: Number(r.montantPaye ?? 0),
  };
}

function rafraichir(reservationId: string) {
  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/comptabilite");
  revalidatePath(`/reservations/${reservationId}`);
}

export async function listerEncaissements(reservationId: string): Promise<EtatEncaissements> {
  await auth.protect();
  await assurerTable();
  return etat(reservationId);
}

export async function ajouterEncaissement(reservationId: string, entree: { montant: number; devise: string; moyen: string }): Promise<EtatEncaissements> {
  await auth.protect();
  await assurerTable();
  const montant = Math.round(Number(entree.montant) * 100) / 100;
  if (!Number.isFinite(montant) || montant <= 0) throw new Error("Indique un montant reçu supérieur à zéro.");
  const moyen = MOYENS_ENCAISSEMENT.find((m) => m.code === entree.moyen)?.code;
  if (!moyen) throw new Error("Moyen de paiement inconnu.");
  const devise = codeDevise(entree.devise);

  const r = await chargerResa(reservationId);
  if (estCanalPlateforme(r.canal)) throw new Error("Le loyer de cette réservation est encaissé par la plateforme.");
  const deviseResa = codeDevise(r.devise);
  const converti = await convertirMontant(montant, devise, deviseResa);
  const auteur = await auteurConnecte().catch(() => null);

  const db = getDb();
  await db.execute(sql`
    INSERT INTO reservation_encaissements (reservation_id, montant, devise, moyen, montant_devise_resa, par)
    VALUES (${reservationId}, ${montant}, ${devise}, ${moyen}, ${converti}, ${auteur?.nom ?? null})
  `);
  const tous = await lire(reservationId);
  const dejaPaye = Number(r.montantPaye ?? 0);
  await db
    .update(reservations)
    .set({
      montantPaye: (Math.round((dejaPaye + converti) * 100) / 100).toFixed(2),
      moyenPaiement: resumeEncaissements(tous),
      updatedAt: new Date(),
    })
    .where(eq(reservations.id, reservationId));

  await tracer({
    categorie: "paiement",
    action: "encaissement_ajoute",
    libelle: "Paiement reçu",
    resume: `${r.guestName ?? ""} · ${resumeEncaissements([{ montant, devise, moyen }])}${devise !== deviseResa ? ` (= ${converti} ${deviseResa})` : ""}`,
    reservationId,
    villaId: r.villaId,
    villaNom: r.villaNom,
  });
  rafraichir(reservationId);
  return etat(reservationId);
}

export async function supprimerEncaissement(reservationId: string, encaissementId: string): Promise<EtatEncaissements> {
  await auth.protect();
  await assurerTable();
  const avant = await lire(reservationId);
  const cible = avant.find((e) => e.id === encaissementId);
  if (!cible) return etat(reservationId);
  const r = await chargerResa(reservationId);

  const db = getDb();
  await db.execute(sql`DELETE FROM reservation_encaissements WHERE id = ${encaissementId} AND reservation_id = ${reservationId}`);
  const restants = avant.filter((e) => e.id !== encaissementId);
  const nouveau = Math.max(0, Math.round((Number(r.montantPaye ?? 0) - cible.montantDeviseResa) * 100) / 100);
  await db
    .update(reservations)
    .set({ montantPaye: nouveau.toFixed(2), moyenPaiement: restants.length > 0 ? resumeEncaissements(restants) : null, updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));

  await tracer({
    categorie: "paiement",
    action: "encaissement_supprime",
    libelle: "Paiement retiré",
    resume: `${r.guestName ?? ""} · ${resumeEncaissements([cible])}`,
    reservationId,
    villaId: r.villaId,
    villaNom: r.villaNom,
  });
  rafraichir(reservationId);
  return etat(reservationId);
}

// ---- Extras encaissés un par un ----------------------------------------------------------------

// Encaisse (tout ou partie d')un extra : `cle` désigne la ligne (voir cleLigneExtra). Le paiement est
// enregistré dans la devise de la ligne, sans aucune conversion (Kamel, 2026-12-15) : pour encaisser
// dans une autre devise, il faut d'abord changer la devise de la ligne (menu à côté de son prix).
export async function encaisserExtra(reservationId: string, cle: string, entree: { montant: number; devise: string; moyen: string; par?: string }, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  await assurerTable();
  const montant = Math.round(Number(entree.montant) * 100) / 100;
  if (!Number.isFinite(montant) || montant <= 0) throw new Error("Indique un montant reçu supérieur à zéro.");
  const moyen = MOYENS_ENCAISSEMENT.find((m) => m.code === entree.moyen)?.code;
  if (!moyen) throw new Error("Moyen de paiement inconnu.");
  const devise = codeDevise(entree.devise);

  const [r, lignes] = await Promise.all([chargerResa(reservationId), lignesDeLaReservation(reservationId)]);
  const ligne = lignes.find((l) => cleLigneExtra(l) === cle);
  if (!ligne) throw new Error("Cet extra n'est plus sur la réservation. Recharge la page.");
  const deviseLigne = deviseDeLigne(ligne, codeDevise(r.devise));
  if (codeDevise(devise) !== codeDevise(deviseLigne)) {
    throw new Error(`Cet extra est facturé en ${deviseLigne} : encaisse-le en ${deviseLigne}, ou change d'abord la devise de la ligne (menu à côté de son prix).`);
  }
  const auteur = await auteurConnecte().catch(() => null);
  // Qui a eu l'argent en main : choisi dans le formulaire, sinon le compte connecté.
  const encaisseur = entree.par?.trim().slice(0, 60) || auteur?.nom || null;

  await getDb().execute(sql`
    INSERT INTO reservation_encaissements (reservation_id, montant, devise, moyen, montant_devise_resa, devise_comptee, objet, cle_ligne, par)
    VALUES (${reservationId}, ${montant}, ${devise}, ${moyen}, ${montant}, ${deviseLigne}, 'extra', ${cle}, ${encaisseur})
  `);
  await tracer({
    categorie: "paiement",
    action: "extra_encaisse",
    libelle: "Extra encaissé",
    resume: `${r.guestName ?? ""} · ${ligne.libelle} · ${resumeEncaissements([{ montant, devise, moyen }])}`,
    reservationId,
    villaId: r.villaId,
    villaNom: r.villaNom,
  });
  await synchroniserExtrasDemandes(reservationId);
  rafraichir(reservationId);
  return etatOptionsReservation(reservationId, deviseExtras);
}

export async function retirerPaiementExtra(reservationId: string, paiementId: string, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  await assurerTable();
  const r = await chargerResa(reservationId);
  const res = await getDb().execute(sql`
    DELETE FROM reservation_encaissements WHERE id = ${paiementId} AND reservation_id = ${reservationId} AND objet = 'extra'
    RETURNING montant, devise, moyen, cle_ligne
  `);
  const supprime = res.rows[0] as { montant: string; devise: string; moyen: string; cle_ligne: string | null } | undefined;
  if (supprime) {
    await tracer({
      categorie: "paiement",
      action: "extra_paiement_retire",
      libelle: "Paiement d'extra retiré",
      resume: `${r.guestName ?? ""} · ${supprime.cle_ligne ?? ""} · ${resumeEncaissements([{ montant: Number(supprime.montant), devise: supprime.devise, moyen: supprime.moyen as MoyenEncaissement }])}`,
      reservationId,
      villaId: r.villaId,
      villaNom: r.villaNom,
    });
  }
  await synchroniserExtrasDemandes(reservationId);
  rafraichir(reservationId);
  return etatOptionsReservation(reservationId, deviseExtras);
}

// Reversement au propriétaire d'un extra encaissé par l'équipe : virement ou espèces (mode null =
// annuler). Garde qui l'a noté et quand, pour la double traçabilité (Kamel, 2026-12-10).
export async function marquerReverseProprietaire(reservationId: string, paiementId: string, mode: "virement" | "especes" | null, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  await assurerTable();
  if (mode !== null && mode !== "virement" && mode !== "especes") throw new Error("Mode de reversement inconnu.");
  const r = await chargerResa(reservationId);
  const auteur = await auteurConnecte().catch(() => null);
  const res = await getDb().execute(sql`
    UPDATE reservation_encaissements
    SET reverse_mode = ${mode}, reverse_le = ${mode ? sql`now()` : null}, reverse_par = ${mode ? (auteur?.nom ?? null) : null}
    WHERE id = ${paiementId} AND reservation_id = ${reservationId} AND objet = 'extra'
    RETURNING montant, devise, moyen, par, cle_ligne
  `);
  const ligne = res.rows[0] as { montant: string; devise: string; moyen: string; par: string | null; cle_ligne: string | null } | undefined;
  if (ligne) {
    await tracer({
      categorie: "paiement",
      action: mode ? "extra_reverse_proprietaire" : "extra_reverse_annule",
      libelle: mode ? "Extra reversé au propriétaire" : "Reversement annulé",
      resume: `${r.guestName ?? ""} · ${ligne.cle_ligne ?? ""} · ${resumeEncaissements([{ montant: Number(ligne.montant), devise: ligne.devise, moyen: ligne.moyen as MoyenEncaissement }])}${mode ? ` · ${mode === "virement" ? "virement" : "espèces"}` : ""}${ligne.par ? ` · encaissé par ${ligne.par}` : ""}`,
      reservationId,
      villaId: r.villaId,
      villaNom: r.villaNom,
    });
  }
  rafraichir(reservationId);
  return etatOptionsReservation(reservationId, deviseExtras);
}

// Pièces jointes d'un paiement d'extra (reçu, photo de l'argent, preuve de virement) : les fichiers
// sont déjà envoyés par le navigateur, on garde leurs adresses. Kamel, 2026-12-11.
export async function ajouterPiecesPaiement(reservationId: string, paiementId: string, urls: string[], deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  await assurerTable();
  const propres = urls.filter((u) => typeof u === "string" && /^https?:\/\//.test(u)).slice(0, 10);
  if (propres.length === 0) throw new Error("Aucun fichier à ajouter.");
  const r = await chargerResa(reservationId);
  await getDb().execute(sql`
    UPDATE reservation_encaissements
    SET pieces_jointes = COALESCE(pieces_jointes, '[]'::jsonb) || ${JSON.stringify(propres)}::jsonb
    WHERE id = ${paiementId} AND reservation_id = ${reservationId} AND objet = 'extra'
  `);
  await tracer({
    categorie: "paiement",
    action: "extra_piece_jointe",
    libelle: "Pièce jointe ajoutée à un paiement",
    resume: `${r.guestName ?? ""} · ${propres.length} fichier${propres.length > 1 ? "s" : ""}`,
    reservationId,
    villaId: r.villaId,
    villaNom: r.villaNom,
  });
  rafraichir(reservationId);
  return etatOptionsReservation(reservationId, deviseExtras);
}

export async function retirerPiecePaiement(reservationId: string, paiementId: string, url: string, deviseExtras?: string | null): Promise<EtatOptions> {
  await auth.protect();
  await assurerTable();
  await getDb().execute(sql`
    UPDATE reservation_encaissements
    SET pieces_jointes = COALESCE(pieces_jointes, '[]'::jsonb) - ${url}::text
    WHERE id = ${paiementId} AND reservation_id = ${reservationId} AND objet = 'extra'
  `);
  rafraichir(reservationId);
  return etatOptionsReservation(reservationId, deviseExtras);
}
