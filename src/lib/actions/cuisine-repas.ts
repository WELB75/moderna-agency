"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { assurerTableRepas, synchroniserAffectationsCuisine } from "@/lib/cuisine-repas";
import { estRepas, joursDuSejour, LIBELLE_REPAS, type Repas } from "@/lib/cuisine-repas-format";
import { tracer } from "@/lib/journal";

// Actions du planning de cuisine repas par repas (Kamel, 2026-12-19), côté équipe connectée.
// Chaque action : valide le séjour, le jour, le repas et le rôle de la personne, écrit le détail
// (table cuisine_repas), puis remet les lignes historiques d'équerre (paie, caisse, planning).
type Resultat = { ok: true; avertissement?: string } | { ok: false; erreur: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOUR_RE = /^\d{4}-\d{2}-\d{2}$/;

async function contexte(reservationId: string) {
  if (!UUID_RE.test(reservationId)) return null;
  const [r] = await getDb()
    .select({ checkIn: reservations.checkIn, checkOut: reservations.checkOut, status: reservations.status, guestName: reservations.guestName, villaId: reservations.villaId, villaNom: villas.nom })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  return r ?? null;
}

async function cuisiniere(personnelId: string) {
  if (!UUID_RE.test(personnelId)) return null;
  const [p] = await getDb().select({ id: personnel.id, nom: personnel.nom, role: personnel.role }).from(personnel).where(eq(personnel.id, personnelId)).limit(1);
  return p && p.role === "cuisine" ? p : null;
}

function rafraichir(reservationId: string) {
  revalidatePath("/dashboard");
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/personnel");
  revalidatePath("/villas");
  revalidatePath("/caisse");
}

const AVERT_PAYEE = "Cette cuisinière est déjà marquée payée : décochez « Payée » puis recochez-la pour recalculer son montant.";

// Coche (personnelId) ou décoche (null) un repas d'un jour. Une autre cuisinière déjà sur ce repas
// est simplement remplacée.
export async function definirRepas(reservationId: string, jour: string, repas: Repas, personnelId: string | null): Promise<Resultat> {
  await auth.protect();
  const r = await contexte(reservationId);
  if (!r || r.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };
  if (!estRepas(repas)) return { ok: false, erreur: "Repas invalide." };
  if (!JOUR_RE.test(jour) || !joursDuSejour(new Date(r.checkIn), new Date(r.checkOut)).includes(jour)) return { ok: false, erreur: "Ce jour n'est pas dans le séjour." };
  const p = personnelId ? await cuisiniere(personnelId) : null;
  if (personnelId && !p) return { ok: false, erreur: "Cuisinière introuvable." };

  await assurerTableRepas();
  const db = getDb();
  const avant = (await db.execute(sql`SELECT personnel_id FROM cuisine_repas WHERE reservation_id = ${reservationId} AND jour = ${jour} AND repas = ${repas}`)) as unknown as { rows?: { personnel_id: string }[] };
  const ancien = avant.rows?.[0]?.personnel_id ?? null;
  if (p) await db.execute(sql`INSERT INTO cuisine_repas (reservation_id, jour, repas, personnel_id) VALUES (${reservationId}, ${jour}, ${repas}, ${p.id}) ON CONFLICT (reservation_id, jour, repas) DO UPDATE SET personnel_id = EXCLUDED.personnel_id`);
  else await db.execute(sql`DELETE FROM cuisine_repas WHERE reservation_id = ${reservationId} AND jour = ${jour} AND repas = ${repas}`);

  const { dejaPayee } = await synchroniserAffectationsCuisine(reservationId, [ancien, p?.id].filter((x): x is string => Boolean(x)));
  await tracer({
    categorie: "personnel",
    action: "cuisine_repas",
    libelle: p ? "Repas de cuisine noté" : "Repas de cuisine retiré",
    resume: `${r.guestName} · ${jour} ${LIBELLE_REPAS[repas].toLowerCase()}${p ? ` : ${p.nom}` : ""}`,
    villaId: r.villaId,
    villaNom: r.villaNom,
    reservationId,
  });
  rafraichir(reservationId);
  return { ok: true, avertissement: dejaPayee ? AVERT_PAYEE : undefined };
}

// Change la cuisinière de tous les repas cochés d'un jour (« ce jour-là c'est une autre »).
export async function changerCuisiniereDuJour(reservationId: string, jour: string, personnelId: string): Promise<Resultat> {
  await auth.protect();
  const r = await contexte(reservationId);
  if (!r || r.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };
  if (!JOUR_RE.test(jour)) return { ok: false, erreur: "Jour invalide." };
  const p = await cuisiniere(personnelId);
  if (!p) return { ok: false, erreur: "Cuisinière introuvable." };

  await assurerTableRepas();
  const db = getDb();
  const avant = (await db.execute(sql`SELECT DISTINCT personnel_id FROM cuisine_repas WHERE reservation_id = ${reservationId} AND jour = ${jour}`)) as unknown as { rows?: { personnel_id: string }[] };
  const anciens = (avant.rows ?? []).map((x) => x.personnel_id);
  await db.execute(sql`UPDATE cuisine_repas SET personnel_id = ${p.id} WHERE reservation_id = ${reservationId} AND jour = ${jour}`);
  const { dejaPayee } = await synchroniserAffectationsCuisine(reservationId, [...anciens, p.id]);
  await tracer({ categorie: "personnel", action: "cuisine_repas_cuisiniere", libelle: "Cuisinière du jour changée", resume: `${r.guestName} · ${jour} : ${p.nom}`, villaId: r.villaId, villaNom: r.villaNom, reservationId });
  rafraichir(reservationId);
  return { ok: true, avertissement: dejaPayee ? AVERT_PAYEE : undefined };
}

// Affecte une cuisinière au séjour sans repas encore (elle apparaît dans la liste ; ses repas se
// cochent ensuite). nbRepas = 0 : rien n'est dû tant qu'aucun repas n'est noté.
export async function affecterCuisiniere(reservationId: string, personnelId: string): Promise<Resultat> {
  await auth.protect();
  const r = await contexte(reservationId);
  if (!r || r.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };
  const p = await cuisiniere(personnelId);
  if (!p) return { ok: false, erreur: "Cuisinière introuvable." };
  const [cree] = await getDb()
    .insert(personnelAffectations)
    .values({ reservationId, personnelId: p.id, moment: "unique", nbRepas: 0 })
    .onConflictDoNothing()
    .returning({ id: personnelAffectations.id });
  if (cree) await tracer({ categorie: "personnel", action: "affectation_ajoutee", libelle: "Cuisinière affectée à un séjour", resume: `${p.nom} · ${r.guestName}`, villaId: r.villaId, villaNom: r.villaNom, reservationId });
  rafraichir(reservationId);
  return { ok: true };
}

// Retire une cuisinière du séjour avec tous ses repas (et la dépense de caisse si elle était payée).
export async function retirerCuisiniere(reservationId: string, personnelId: string): Promise<Resultat> {
  await auth.protect();
  if (!UUID_RE.test(reservationId) || !UUID_RE.test(personnelId)) return { ok: false, erreur: "Identifiant invalide." };
  const [a] = await getDb()
    .select({ id: personnelAffectations.id })
    .from(personnelAffectations)
    .where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnelAffectations.personnelId, personnelId), eq(personnelAffectations.moment, "unique")))
    .limit(1);
  const { removePersonnelAffectation } = await import("@/lib/actions/personnel");
  if (a) await removePersonnelAffectation(a.id);
  else {
    const { detacherRepas } = await import("@/lib/cuisine-repas");
    await detacherRepas(reservationId, personnelId, false);
  }
  rafraichir(reservationId);
  return { ok: true };
}
