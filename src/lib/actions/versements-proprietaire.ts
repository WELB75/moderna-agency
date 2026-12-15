"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { auteurConnecte, tracer } from "@/lib/journal";
import { DEVISES_RESERVATION } from "@/lib/devises";
import { assurerTableVersements, situationProprietaire, type SituationProprietaire } from "@/lib/versements-proprietaire-db";

async function exigerAdmin(): Promise<void> {
  const { userId } = await auth.protect();
  const acces = await statutAcces(userId);
  if (!estAdmin(normaliserRole(acces.role))) throw new Error("Réservé aux administrateurs.");
}

// Ce que le propriétaire a reçu pour cette réservation. Null pour un compte non administrateur :
// ces montants ne sont jamais envoyés au navigateur de l'équipe.
export async function lireSituationProprietaire(reservationId: string): Promise<SituationProprietaire | null> {
  try {
    await exigerAdmin();
  } catch {
    return null;
  }
  return situationProprietaire(reservationId);
}

export async function enregistrerVersementProprietaire(entree: {
  reservationId: string;
  montant: number;
  devise: string;
  moyen: "virement" | "especes";
  date: string;
  note: string;
}): Promise<SituationProprietaire> {
  await exigerAdmin();
  await assurerTableVersements();
  const { reservationId } = entree;
  if (!Number.isFinite(entree.montant) || entree.montant <= 0 || entree.montant > 10_000_000) throw new Error("Montant invalide.");
  if (entree.moyen !== "virement" && entree.moyen !== "especes") throw new Error("Choisis virement ou espèces.");
  if (!DEVISES_RESERVATION.some((d) => d.code === entree.devise)) throw new Error("Devise inconnue.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entree.date)) throw new Error("Date invalide.");
  const note = entree.note.trim().slice(0, 300) || null;
  const auteur = await auteurConnecte().catch(() => null);
  const db = getDb();
  await db.execute(sql`
    INSERT INTO versements_proprietaire (reservation_id, montant, devise, moyen, date_versement, note, par)
    VALUES (${reservationId}::uuid, ${entree.montant.toFixed(2)}, ${entree.devise}, ${entree.moyen}, ${entree.date}::date, ${note}, ${auteur?.nom ?? null})
  `);
  const situation = await situationProprietaire(reservationId);
  await tracer({
    categorie: "paiement",
    action: "versement_proprietaire",
    libelle: "Versement au propriétaire",
    resume: `${situation.proprietaireNom ?? "Propriétaire"} · ${entree.montant} ${entree.devise} · ${entree.moyen === "virement" ? "virement" : "espèces"}${note ? ` · ${note}` : ""}`,
    reservationId,
  });
  revalidatePath(`/reservations/${reservationId}`);
  return situation;
}

export async function supprimerVersementProprietaire(reservationId: string, versementId: string): Promise<SituationProprietaire> {
  await exigerAdmin();
  await assurerTableVersements();
  const res = await getDb().execute(sql`
    DELETE FROM versements_proprietaire WHERE id = ${versementId}::uuid AND reservation_id = ${reservationId}::uuid
    RETURNING montant, devise, moyen
  `);
  const l = res.rows[0] as { montant: string; devise: string; moyen: string } | undefined;
  if (l) {
    await tracer({
      categorie: "paiement",
      action: "versement_proprietaire_retire",
      libelle: "Versement au propriétaire retiré",
      resume: `${Number(l.montant)} ${l.devise} · ${l.moyen === "virement" ? "virement" : "espèces"}`,
      reservationId,
    });
  }
  revalidatePath(`/reservations/${reservationId}`);
  return situationProprietaire(reservationId);
}
