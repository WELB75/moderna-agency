"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import {
  codePromoDeLaReservation,
  codePromoParCode,
  etatCode,
  insererCodePromo,
  marquerCodeEnvoye,
  marquerCodeUtilise,
  normaliserCode,
  supprimerCodePromo,
  type CodePromo,
} from "@/lib/fidelisation";
import { tracer } from "@/lib/journal";

// Codes promo de fidélisation (-10 % sur le prochain séjour) — page Clients et devis rapide.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Un code par séjour d'origine : si l'équipe reclique, elle retrouve le même code.
export async function offrirCodePromo(reservationId: string): Promise<CodePromo> {
  await auth.protect();
  if (!UUID_RE.test(reservationId)) throw new Error("Réservation invalide.");
  const existant = await codePromoDeLaReservation(reservationId);
  if (existant) return existant;

  const [r] = await getDb()
    .select({ guestName: reservations.guestName, guestPhone: reservations.guestPhone, villaNom: villas.nom, status: reservations.status })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r || r.status === "annulee") throw new Error("Réservation introuvable.");

  const user = await currentUser();
  const code = await insererCodePromo({
    guestName: r.guestName,
    guestPhone: r.guestPhone,
    reservationOrigineId: reservationId,
    villaNom: r.villaNom,
    creePar: user?.fullName ?? user?.username ?? null,
  });
  await tracer({ categorie: "reservation", action: "code_promo_offert", libelle: `Code promo -${code.pourcentage} % offert`, resume: `${r.guestName} · ${code.code}`, reservationId });
  revalidatePath("/clients");
  return code;
}

export async function noterCodePromoEnvoye(id: string): Promise<void> {
  await auth.protect();
  await marquerCodeEnvoye(id);
  revalidatePath("/clients");
}

export async function basculerCodePromoUtilise(id: string, utilise: boolean, note?: string): Promise<void> {
  await auth.protect();
  await marquerCodeUtilise(id, note?.trim().slice(0, 200) || null, utilise);
  revalidatePath("/clients");
}

export async function retirerCodePromo(id: string): Promise<void> {
  await auth.protect();
  await supprimerCodePromo(id);
  revalidatePath("/clients");
}

export type VerificationCode = { ok: true; code: string; pourcentage: number; guestName: string; expireAt: string } | { ok: false; erreur: string };

// Devis rapide : le code tapé est-il valable ? (équipe connectée, jamais le voyageur).
export async function verifierCodePromo(code: string): Promise<VerificationCode> {
  await auth.protect();
  const propre = normaliserCode(String(code));
  if (!propre) return { ok: false, erreur: "Saisissez un code." };
  const c = await codePromoParCode(propre);
  if (!c) return { ok: false, erreur: "Code inconnu." };
  const etat = etatCode(c);
  if (etat === "utilise") return { ok: false, erreur: `Code déjà utilisé${c.utiliseNote ? ` (${c.utiliseNote})` : ""}.` };
  if (etat === "expire") return { ok: false, erreur: `Code expiré le ${c.expireAt.toLocaleDateString("fr-FR", { timeZone: "UTC" })}.` };
  return { ok: true, code: c.code, pourcentage: c.pourcentage, guestName: c.guestName, expireAt: c.expireAt.toISOString() };
}
