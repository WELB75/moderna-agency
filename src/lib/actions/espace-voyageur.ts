"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { assurerTablesVoyageur, noterActivite } from "@/lib/activite-voyageur";
import { LIBELLE_PROPOSITION, PROPOSITIONS } from "@/lib/propositions-voyageur";
import { synchroniserNotesVoyageur } from "@/lib/notes-voyageur";
import { codePromoDeLaReservation, insererCodePromo } from "@/lib/fidelisation";
import { villas } from "@/db/schema";
import { estPseudoWhatsApp, normaliserWhatsApp } from "@/lib/phone";

// Actions du voyageur depuis son lien public /sejour/[id] (sans compte : l'UUID de la réservation
// borne la portée, tout est revalidé ici).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Resultat = { ok: true; code?: string } | { ok: false; erreur: string };

export async function enregistrerCoordonnees(
  reservationId: string,
  entree: { whatsapp: string; email: string; veutAvantage: boolean; avantagePour: string }
): Promise<Resultat> {
  if (!UUID_RE.test(reservationId)) return { ok: false, erreur: "Lien invalide." };
  const whatsapp = normaliserWhatsApp(String(entree.whatsapp ?? ""));
  if (!whatsapp) return { ok: false, erreur: "WHATSAPP" };
  const email = String(entree.email ?? "").trim().toLowerCase();
  if (email && !EMAIL_RE.test(email)) return { ok: false, erreur: "EMAIL" };
  const veutAvantage = Boolean(entree.veutAvantage);
  if (veutAvantage && !email) return { ok: false, erreur: "EMAIL_AVANTAGE" };
  const avantagePour = veutAvantage ? String(entree.avantagePour ?? "").slice(0, 200) || null : null;

  const db = getDb();
  const [resa] = await db
    .select({ guestName: reservations.guestName, guestPhone: reservations.guestPhone, guestEmail: reservations.guestEmail, status: reservations.status })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!resa || resa.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };

  await assurerTablesVoyageur();
  const avant = await db.execute(sql`SELECT whatsapp, email, veut_avantage FROM voyageur_coordonnees WHERE reservation_id = ${reservationId}`);
  const dejaLa = ((avant as unknown as { rows?: unknown[] }).rows ?? (Array.isArray(avant) ? avant : [])).length > 0;
  await db.execute(sql`
    INSERT INTO voyageur_coordonnees (reservation_id, whatsapp, email, veut_avantage, avantage_pour)
    VALUES (${reservationId}, ${whatsapp}, ${email || null}, ${veutAvantage}, ${avantagePour})
    ON CONFLICT (reservation_id) DO UPDATE
    SET whatsapp = EXCLUDED.whatsapp, email = EXCLUDED.email, veut_avantage = EXCLUDED.veut_avantage, avantage_pour = EXCLUDED.avantage_pour, updated_at = now()
  `);

  // Le WhatsApp donné par le voyageur est le meilleur numéro : il remplace un numéro vide ou une
  // valeur de plateforme, jamais un @pseudo saisi à la main par l'équipe. L'e-mail ne remplit
  // que le vide.
  const majResa: Partial<typeof reservations.$inferInsert> = {};
  if (!resa.guestPhone?.trim() || !estPseudoWhatsApp(resa.guestPhone)) majResa.guestPhone = whatsapp;
  if (!resa.guestEmail?.trim() && email) majResa.guestEmail = email;
  if (Object.keys(majResa).length > 0) await db.update(reservations).set({ ...majResa, updatedAt: new Date() }).where(eq(reservations.id, reservationId));

  await noterActivite({
    reservationId,
    type: "coordonnees",
    cle: "coordonnees",
    titre: dejaLa ? "Coordonnées mises à jour" : "Coordonnées renseignées",
    detail: `WhatsApp ${whatsapp}${email ? `, e-mail ${email}` : ", pas d'e-mail"}`,
  });
  await noterActivite({
    reservationId,
    type: "avantage",
    cle: "avantage",
    titre: veutAvantage ? "Souhaite une réduction" : "Pas de réduction demandée",
    detail: veutAvantage ? `${avantagePour ?? "usage non précisé"} — e-mail ${email}` : null,
  });
  // Le code promo n'est donné qu'avec l'e-mail (Kamel, 2026-12-17) : un seul code par séjour,
  // le même si le voyageur revient modifier ses coordonnées.
  let code: string | undefined;
  if (veutAvantage && email) {
    try {
      let c = await codePromoDeLaReservation(reservationId);
      if (!c) {
        const [v] = await db.select({ nom: villas.nom }).from(reservations).leftJoin(villas, eq(reservations.villaId, villas.id)).where(eq(reservations.id, reservationId)).limit(1);
        c = await insererCodePromo({ guestName: resa.guestName, guestPhone: whatsapp, reservationOrigineId: reservationId, villaNom: v?.nom ?? null, creePar: "Espace voyageur", pourcentage: 5 });
        await noterActivite({ reservationId, type: "avantage", cle: "code-promo", titre: `Code promo -${c.pourcentage} % remis`, detail: `${c.code} (envoyé à l'écran du voyageur, e-mail ${email})` });
      }
      code = c.code;
    } catch (e) {
      console.error("[espace-voyageur] code promo :", e);
    }
  }
  await synchroniserNotesVoyageur(reservationId);
  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/dashboard");
  revalidatePath(`/reservations/${reservationId}`);
  return { ok: true, code };
}

export async function repondreProposition(reservationId: string, cle: string, reponse: "accepte" | "refuse" | "aucune"): Promise<Resultat> {
  if (!UUID_RE.test(reservationId)) return { ok: false, erreur: "Lien invalide." };
  if (!PROPOSITIONS.some((p) => p.cle === cle)) return { ok: false, erreur: "Proposition inconnue." };
  if (!["accepte", "refuse", "aucune"].includes(reponse)) return { ok: false, erreur: "Réponse invalide." };
  const db = getDb();
  const [resa] = await db.select({ status: reservations.status }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!resa || resa.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };

  await assurerTablesVoyageur();
  const valeur = reponse === "aucune" ? null : reponse;
  await db.execute(sql`
    INSERT INTO voyageur_propositions (reservation_id, cle, reponse, repondue_at)
    VALUES (${reservationId}, ${cle}, ${valeur}, ${valeur ? sql`now()` : null})
    ON CONFLICT (reservation_id, cle) DO UPDATE SET reponse = EXCLUDED.reponse, repondue_at = EXCLUDED.repondue_at
  `);
  const nom = LIBELLE_PROPOSITION[cle] ?? cle;
  if (valeur) {
    await noterActivite({
      reservationId,
      type: "proposition",
      cle: `proposition-${cle}`,
      titre: valeur === "accepte" ? `${nom} : intéressé` : `${nom} : refusé`,
      detail: valeur === "accepte" ? "Le voyageur a répondu oui à la proposition (il choisit ensuite les jours dans Extras)." : "Le voyageur a répondu non merci.",
    });
  }
  await synchroniserNotesVoyageur(reservationId);
  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/dashboard");
  revalidatePath(`/reservations/${reservationId}`);
  return { ok: true };
}

// Quand l'espace est ouvert, les propositions encore sans ligne sont enregistrées comme
// « proposées » (le voyageur les a vues), pour distinguer « jamais proposé » de « pas répondu ».
export async function marquerPropositionsVues(reservationId: string, cles: string[]): Promise<void> {
  if (!UUID_RE.test(reservationId)) return;
  try {
    await assurerTablesVoyageur();
    const db = getDb();
    for (const cle of cles) {
      if (!PROPOSITIONS.some((p) => p.cle === cle)) continue;
      await db.execute(sql`INSERT INTO voyageur_propositions (reservation_id, cle) VALUES (${reservationId}, ${cle}) ON CONFLICT DO NOTHING`);
    }
  } catch (e) {
    console.error("[espace-voyageur] propositions vues :", e);
  }
}
