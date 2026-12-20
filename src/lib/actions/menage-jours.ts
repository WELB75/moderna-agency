"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { joursDuSejour } from "@/lib/cuisine-repas-format";
import { assurerTableServices, synchroniserAffectationsMenage } from "@/lib/menage-jours";
import { estTypeService, LIBELLE_SERVICE, type TypeService } from "@/lib/menage-jours-format";
import { tracer } from "@/lib/journal";

// Actions du planning de ménage jour par jour (Kamel, 2026-12-20), côté équipe connectée : pour chaque
// jour du séjour, rafraîchissement (100 MAD) ou ménage (200 MAD). Chaque action valide le séjour, le
// jour, le type et le rôle de la personne, écrit le détail (table menage_jours), puis remet la ligne
// historique « sejour » d'équerre (paie, caisse, planning).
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

async function femmeDeMenage(personnelId: string) {
  if (!UUID_RE.test(personnelId)) return null;
  const [p] = await getDb().select({ id: personnel.id, nom: personnel.nom, role: personnel.role }).from(personnel).where(eq(personnel.id, personnelId)).limit(1);
  return p && p.role === "menage" ? p : null;
}

function rafraichir(reservationId: string) {
  revalidatePath("/dashboard");
  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/personnel");
  revalidatePath("/villas");
  revalidatePath("/caisse");
}

const AVERT_PAYEE = "Cette personne est déjà marquée payée : décochez « Payée » puis recochez-la pour recalculer son montant.";

// Pose (type + personnelId), change ou retire (null) le service d'un jour. Un jour n'a qu'un type :
// choisir l'autre remplace le premier.
export async function definirService(reservationId: string, jour: string, type: TypeService | null, personnelId: string | null): Promise<Resultat> {
  await auth.protect();
  const r = await contexte(reservationId);
  if (!r || r.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };
  if (type !== null && !estTypeService(type)) return { ok: false, erreur: "Type de service invalide." };
  if (!JOUR_RE.test(jour) || !joursDuSejour(new Date(r.checkIn), new Date(r.checkOut)).includes(jour)) return { ok: false, erreur: "Ce jour n'est pas dans le séjour." };
  const p = type && personnelId ? await femmeDeMenage(personnelId) : null;
  if (type && !p) return { ok: false, erreur: "Femme de ménage introuvable." };

  await assurerTableServices();
  const db = getDb();
  const avant = (await db.execute(sql`SELECT personnel_id FROM menage_jours WHERE reservation_id = ${reservationId} AND jour = ${jour}`)) as unknown as { rows?: { personnel_id: string }[] };
  const ancien = avant.rows?.[0]?.personnel_id ?? null;
  if (p && type) await db.execute(sql`INSERT INTO menage_jours (reservation_id, jour, type, personnel_id) VALUES (${reservationId}, ${jour}, ${type}, ${p.id}) ON CONFLICT (reservation_id, jour) DO UPDATE SET type = EXCLUDED.type, personnel_id = EXCLUDED.personnel_id`);
  else await db.execute(sql`DELETE FROM menage_jours WHERE reservation_id = ${reservationId} AND jour = ${jour}`);

  const { dejaPayee } = await synchroniserAffectationsMenage(reservationId, [ancien, p?.id].filter((x): x is string => Boolean(x)));
  await tracer({
    categorie: "personnel",
    action: "menage_jour",
    libelle: p && type ? `${LIBELLE_SERVICE[type]} noté` : "Jour de ménage retiré",
    resume: `${r.guestName} · ${jour}${p && type ? ` : ${LIBELLE_SERVICE[type].toLowerCase()}, ${p.nom}` : ""}`,
    villaId: r.villaId,
    villaNom: r.villaNom,
    reservationId,
  });
  rafraichir(reservationId);
  return { ok: true, avertissement: dejaPayee ? AVERT_PAYEE : undefined };
}

// Affecte une femme de ménage au séjour sans jour encore (elle apparaît dans la liste ; ses jours se
// notent ensuite). montantMenage = 0 : rien n'est dû tant qu'aucun jour n'est noté.
export async function affecterFemmeDeMenage(reservationId: string, personnelId: string): Promise<Resultat> {
  await auth.protect();
  const r = await contexte(reservationId);
  if (!r || r.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };
  const p = await femmeDeMenage(personnelId);
  if (!p) return { ok: false, erreur: "Femme de ménage introuvable." };
  const [cree] = await getDb()
    .insert(personnelAffectations)
    .values({ reservationId, personnelId: p.id, moment: "sejour", montantMenage: 0 })
    .onConflictDoNothing()
    .returning({ id: personnelAffectations.id });
  if (cree) await tracer({ categorie: "personnel", action: "affectation_ajoutee", libelle: "Femme de ménage affectée au séjour", resume: `${p.nom} · ${r.guestName}`, villaId: r.villaId, villaNom: r.villaNom, reservationId });
  rafraichir(reservationId);
  return { ok: true };
}

// Retire une femme de ménage du séjour avec tous ses jours (et la dépense de caisse si elle était payée).
export async function retirerFemmeDeMenage(reservationId: string, personnelId: string): Promise<Resultat> {
  await auth.protect();
  if (!UUID_RE.test(reservationId) || !UUID_RE.test(personnelId)) return { ok: false, erreur: "Identifiant invalide." };
  const [a] = await getDb()
    .select({ id: personnelAffectations.id })
    .from(personnelAffectations)
    .where(and(eq(personnelAffectations.reservationId, reservationId), eq(personnelAffectations.personnelId, personnelId), eq(personnelAffectations.moment, "sejour")))
    .limit(1);
  const { removePersonnelAffectation } = await import("@/lib/actions/personnel");
  if (a) await removePersonnelAffectation(a.id);
  else {
    const { detacherServices } = await import("@/lib/menage-jours");
    await detacherServices(reservationId, personnelId, false);
  }
  rafraichir(reservationId);
  return { ok: true };
}
