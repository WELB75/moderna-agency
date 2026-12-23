"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { nowInMorocco } from "@/lib/now";
import { notifierKamelTelegram } from "@/lib/telegram";
import { codePromoParCode, etatCode, marquerCodeUtilise, normaliserCode } from "@/lib/fidelisation";
import { assurerTablesHebergement, creerDemande, enregistrerFiche, hebergementPublie } from "@/lib/hebergement-db";
import { offrePourSejour } from "@/lib/hebergement-recherche";
import { optionsValides, verifierDemande, verifierSejour } from "@/lib/hebergement-regles";
import { createReservation } from "@/lib/actions/reservations";

export type ResultatDemande = { ok: true } | { ok: false; erreur: string; champ?: string };

function aujourdhui(): string {
  return nowInMorocco().toISOString().slice(0, 10);
}

// Pourcentage d'un code promo valide (existe, non utilisé, non expiré), sinon 0.
export async function pourcentageCodeValide(code: string | null | undefined): Promise<{ pourcentage: number; code: string | null; id: string | null }> {
  const saisi = normaliserCode(code ?? "");
  if (!saisi) return { pourcentage: 0, code: null, id: null };
  const c = await codePromoParCode(saisi);
  if (!c || etatCode(c) === "utilise" || etatCode(c) === "expire") return { pourcentage: 0, code: null, id: null };
  return { pourcentage: c.pourcentage, code: c.code, id: c.id };
}

// Demande de réservation du voyageur (public). Tout est recalculé ici : dates, disponibilité,
// prix, code promo. Rien venant du navigateur n'est cru pour le montant.
export async function envoyerDemandeHebergement(entree: {
  villaId: string;
  arrivee: string;
  depart: string;
  code?: string;
  nom?: string;
  telephone?: string;
  email?: string;
  voyageurs?: number;
  message?: string;
  site?: string; // champ piège anti-robot : doit rester vide
}): Promise<ResultatDemande> {
  if (entree.site) return { ok: true }; // robot : on fait comme si, sans rien enregistrer
  const sejour = verifierSejour(entree.arrivee, entree.depart, aujourdhui());
  if (!sejour.ok) return { ok: false, erreur: sejour.raison === "passe" ? "Ces dates sont passées." : sejour.raison === "trop_long" ? "Séjour trop long : contactez-nous directement." : "Dates invalides.", champ: "dates" };
  const saisie = verifierDemande(entree);
  if (!saisie.ok) return { ok: false, erreur: "Vérifiez vos coordonnées.", champ: saisie.champ };
  const h = await hebergementPublie(entree.villaId);
  if (!h) return { ok: false, erreur: "Hébergement introuvable." };
  if (saisie.valeur.voyageurs > h.capacite) return { ok: false, erreur: `Capacité maximale : ${h.capacite} voyageurs.`, champ: "voyageurs" };

  // Limite : 5 demandes par heure pour un même contact.
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT count(*)::int AS n FROM hebergement_demandes
    WHERE created_at > now() - interval '1 hour'
      AND ((telephone IS NOT NULL AND telephone = ${saisie.valeur.telephone || null}) OR (email IS NOT NULL AND email = ${saisie.valeur.email || null}))
  `);
  if (Number((r.rows as { n: number }[])[0]?.n ?? 0) >= 5) return { ok: false, erreur: "Trop de demandes. Réessayez plus tard ou écrivez-nous sur WhatsApp." };

  const promo = await pourcentageCodeValide(entree.code);
  const offre = await offrePourSejour(h.id, entree.arrivee, entree.depart, sejour.nuits, promo.pourcentage);
  if (offre.verifie && !offre.disponible) return { ok: false, erreur: "Ces dates ne sont plus disponibles.", champ: "dates" };
  if (!offre.prix) return { ok: false, erreur: "Prix indisponible pour ces dates : écrivez-nous pour un devis." };

  await creerDemande({
    villaId: h.id,
    arrivee: entree.arrivee,
    depart: entree.depart,
    voyageurs: saisie.valeur.voyageurs,
    nom: saisie.valeur.nom,
    telephone: saisie.valeur.telephone || null,
    email: saisie.valeur.email || null,
    message: saisie.valeur.message || null,
    codePromo: promo.code,
    promoPourcentage: promo.pourcentage,
    totalEur: offre.prix.total,
    plateformeEur: offre.prix.plateforme,
  });
  await notifierKamelTelegram(`Nouvelle demande de réservation en direct : ${h.nom}, du ${entree.arrivee} au ${entree.depart}, ${saisie.valeur.voyageurs} voyageur(s), ${offre.prix.total} € — ${saisie.valeur.nom}. À traiter dans Hébergements > Demandes.`);
  return { ok: true };
}

// ---- équipe ----

export async function enregistrerFicheHebergement(formData: FormData): Promise<void> {
  await auth.protect();
  const villaId = String(formData.get("villaId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(villaId)) throw new Error("Logement invalide.");
  const cap = Number(formData.get("capacite"));
  await enregistrerFiche({
    villaId,
    publie: formData.get("publie") === "on",
    resume: String(formData.get("resume") ?? "").trim(),
    capacite: Number.isInteger(cap) && cap > 0 && cap < 41 ? cap : null,
    options: optionsValides(formData.getAll("options")),
  });
  revalidatePath("/hebergements");
  revalidatePath("/villas/hebergements");
}

export async function accepterDemandeHebergement(demandeId: string): Promise<{ ok: boolean; erreur?: string }> {
  const { userId } = await auth.protect();
  const db = getDb();
  await assurerTablesHebergement();
  // Atomique : une seule personne peut passer la demande de « nouvelle » à « acceptée ».
  const pris = await db.execute(sql`UPDATE hebergement_demandes SET statut = 'acceptee', traite_par = ${userId}, traite_at = now() WHERE id = ${demandeId} AND statut = 'nouvelle' RETURNING *, arrivee::text AS arrivee_t, depart::text AS depart_t`);
  const d = (pris.rows as Record<string, unknown>[])[0];
  if (!d) return { ok: false, erreur: "Demande déjà traitée." };
  try {
    const f = new FormData();
    f.set("villaId", String(d.villa_id));
    f.set("guestName", String(d.nom));
    f.set("guestPhone", String(d.telephone ?? ""));
    f.set("guestEmail", String(d.email ?? ""));
    f.set("checkIn", `${d.arrivee_t}T15:00:00.000Z`);
    f.set("checkOut", `${d.depart_t}T11:00:00.000Z`);
    f.set("nbAdultes", String(d.voyageurs));
    f.set("canal", "Direct");
    f.set("loyerTotal", String(d.total_eur));
    f.set("devisePaiement", "EUR");
    f.set("notes", `Demande en ligne (espace hébergements)${d.code_promo ? `, code ${d.code_promo}` : ""}.${d.message ? ` Message : ${d.message}` : ""}`);
    const resa = await createReservation(f);
    await db.execute(sql`UPDATE hebergement_demandes SET reservation_id = ${resa.id} WHERE id = ${demandeId}`);
    if (d.code_promo) {
      const c = await codePromoParCode(String(d.code_promo));
      if (c) await marquerCodeUtilise(c.id, "Réservation en ligne", true);
    }
  } catch (e) {
    // Dates prises entre-temps, etc. : la demande revient à « nouvelle ».
    await db.execute(sql`UPDATE hebergement_demandes SET statut = 'nouvelle', traite_par = NULL, traite_at = NULL WHERE id = ${demandeId}`);
    return { ok: false, erreur: e instanceof Error ? e.message : "Création impossible." };
  }
  revalidatePath("/villas/hebergements");
  return { ok: true };
}

export async function refuserDemandeHebergement(demandeId: string): Promise<{ ok: boolean }> {
  const { userId } = await auth.protect();
  await assurerTablesHebergement();
  await getDb().execute(sql`UPDATE hebergement_demandes SET statut = 'refusee', traite_par = ${userId}, traite_at = now() WHERE id = ${demandeId} AND statut = 'nouvelle'`);
  revalidatePath("/villas/hebergements");
  return { ok: true };
}

// ---- recherche publique (offres de tous les logements pour des dates) ----

export type OffreLite = { disponible: boolean; verifie: boolean; plateforme: number | null; total: number | null; nuits: number };
const cacheOffres = new Map<string, { at: number; v: Record<string, OffreLite> }>();

// Disponibilité et prix de chaque logement publié pour un séjour, calculés côté serveur et gardés
// 60 secondes : la page se remplit sans recharger quand le voyageur change ses dates.
export async function chargerOffres(entree: { arrivee: string; depart: string; code?: string }): Promise<{ ok: true; offres: Record<string, OffreLite>; promo: number } | { ok: false }> {
  const sejour = verifierSejour(entree.arrivee, entree.depart, aujourdhui());
  if (!sejour.ok) return { ok: false };
  const promo = await pourcentageCodeValide(entree.code);
  const cle = `${entree.arrivee}|${entree.depart}|${promo.pourcentage}`;
  const hit = cacheOffres.get(cle);
  if (hit && Date.now() - hit.at < 60_000) return { ok: true, offres: hit.v, promo: promo.pourcentage };
  const { hebergementsPublies } = await import("@/lib/hebergement-db");
  const liste = await hebergementsPublies();
  const offres: Record<string, OffreLite> = {};
  await Promise.all(
    liste.map(async (h) => {
      const o = await offrePourSejour(h.id, entree.arrivee, entree.depart, sejour.nuits, promo.pourcentage);
      offres[h.id] = { disponible: o.disponible, verifie: o.verifie, plateforme: o.prix?.plateforme ?? null, total: o.prix?.total ?? null, nuits: sejour.nuits };
    })
  );
  if (cacheOffres.size > 50) cacheOffres.clear();
  cacheOffres.set(cle, { at: Date.now(), v: offres });
  return { ok: true, offres, promo: promo.pourcentage };
}
