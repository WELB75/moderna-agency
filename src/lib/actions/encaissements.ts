"use server";

// Paiements d'un loyer en plusieurs fois / plusieurs devises : voir lib/encaissements.ts.
// Fichier « use server » : uniquement des fonctions async exportées (jamais de type ré-exporté).
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { codeDevise, convertirMontant } from "@/lib/devises";
import { auteurConnecte, tracer } from "@/lib/journal";
import { estCanalPlateforme } from "@/lib/revenus-plateforme";
import { MOYENS_ENCAISSEMENT, resumeEncaissements, type Encaissement, type EtatEncaissements, type MoyenEncaissement } from "@/lib/encaissements";

let tablePrete: Promise<void> | null = null;

// Table créée à la première utilisation, comme reservation_lignes (pas de migration à lancer).
function assurerTable(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS reservation_encaissements (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
          montant numeric(10,2) NOT NULL,
          devise text NOT NULL DEFAULT 'EUR',
          moyen text NOT NULL DEFAULT 'especes',
          montant_devise_resa numeric(10,2) NOT NULL,
          par text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS reservation_encaissements_resa_idx ON reservation_encaissements (reservation_id, created_at)`);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

type Brute = { id: string; montant: string; devise: string; moyen: string; montant_devise_resa: string; par: string | null; created_at: string | Date };

async function lire(reservationId: string): Promise<Encaissement[]> {
  const res = await getDb().execute(sql`
    SELECT id, montant, devise, moyen, montant_devise_resa, par, created_at
    FROM reservation_encaissements WHERE reservation_id = ${reservationId} ORDER BY created_at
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
