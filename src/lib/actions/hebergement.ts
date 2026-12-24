"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { nowInMorocco } from "@/lib/now";
import { notifierKamelTelegram } from "@/lib/telegram";
import { codePromoParCode, etatCode, marquerCodeUtilise, normaliserCode } from "@/lib/fidelisation";
import { assurerTablesHebergement, creerDemande, enregistrerFiche, annonceAirbnb, enregistrerPhotosFiche, hebergementPublie, retirerPhotoFiche } from "@/lib/hebergement-db";
import { adresseTelechargement, idAnnonceAirbnb, liensPhotos, photosDansPageAirbnb } from "@/lib/hebergement-photos";
import { offrePourSejour } from "@/lib/hebergement-recherche";
import { optionsValides, verifierDemande, verifierSejour } from "@/lib/hebergement-regles";
import { createReservation } from "@/lib/actions/reservations";
import { headers } from "next/headers";
import { getBaseUrl } from "@/lib/base-url";
import { paiementSiteActif } from "@/lib/caution/stripe";
import { creerSessionReservation, finaliserReservationPayee, paiementEnCoursSurDates, type EtatPaiementReservation } from "@/lib/hebergement-paiement";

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

type EntreeDemande = {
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
};

// Contrôles communs à la demande et au paiement en ligne. Tout est recalculé ici : dates,
// disponibilité, prix, code promo. Rien venant du navigateur n'est cru pour le montant.
async function preparerDemande(entree: EntreeDemande) {
  const sejour = verifierSejour(entree.arrivee, entree.depart, aujourdhui());
  if (!sejour.ok) return { ok: false as const, erreur: sejour.raison === "passe" ? "Ces dates sont passées." : sejour.raison === "trop_long" ? "Séjour trop long : contactez-nous directement." : "Dates invalides.", champ: "dates" };
  const saisie = verifierDemande(entree);
  if (!saisie.ok) return { ok: false as const, erreur: "Vérifiez vos coordonnées.", champ: saisie.champ as string };
  const h = await hebergementPublie(entree.villaId);
  if (!h) return { ok: false as const, erreur: "Hébergement introuvable." };
  if (saisie.valeur.voyageurs > h.capacite) return { ok: false as const, erreur: `Capacité maximale : ${h.capacite} voyageurs.`, champ: "voyageurs" };

  // Limite : 5 demandes par heure pour un même contact.
  await assurerTablesHebergement();
  const r = await getDb().execute(sql`
    SELECT count(*)::int AS n FROM hebergement_demandes
    WHERE created_at > now() - interval '1 hour'
      AND ((telephone IS NOT NULL AND telephone = ${saisie.valeur.telephone || null}) OR (email IS NOT NULL AND email = ${saisie.valeur.email || null}))
  `);
  if (Number((r.rows as { n: number }[])[0]?.n ?? 0) >= 5) return { ok: false as const, erreur: "Trop de demandes. Réessayez plus tard ou écrivez-nous sur WhatsApp." };

  const promo = await pourcentageCodeValide(entree.code);
  const offre = await offrePourSejour(h.id, entree.arrivee, entree.depart, sejour.nuits, promo.pourcentage);
  if (offre.tropCourt) return { ok: false as const, erreur: "Séjour de 2 nuits minimum.", champ: "dates" };
  if (offre.verifie && !offre.disponible) return { ok: false as const, erreur: "Ces dates ne sont plus disponibles.", champ: "dates" };
  if (!offre.prix) return { ok: false as const, erreur: "Prix indisponible pour ces dates : écrivez-nous pour un devis." };
  return { ok: true as const, h, nuits: sejour.nuits, valeur: saisie.valeur, promo, prix: offre.prix, verifie: offre.verifie };
}

type Prete = Extract<Awaited<ReturnType<typeof preparerDemande>>, { ok: true }>;

function enregistrer(entree: EntreeDemande, p: Prete, enPaiement: boolean): Promise<string> {
  return creerDemande({
    villaId: p.h.id,
    arrivee: entree.arrivee,
    depart: entree.depart,
    voyageurs: p.valeur.voyageurs,
    nom: p.valeur.nom,
    telephone: p.valeur.telephone || null,
    email: p.valeur.email || null,
    message: p.valeur.message || null,
    codePromo: p.promo.code,
    promoPourcentage: p.promo.pourcentage,
    totalEur: p.prix.total,
    plateformeEur: p.prix.plateforme,
    enPaiement,
  });
}

// Demande de réservation du voyageur (public), sans paiement : l'équipe confirme ensuite.
export async function envoyerDemandeHebergement(entree: EntreeDemande): Promise<ResultatDemande> {
  if (entree.site) return { ok: true }; // robot : on fait comme si, sans rien enregistrer
  const p = await preparerDemande(entree);
  if (!p.ok) return p;
  await enregistrer(entree, p, false);
  await notifierKamelTelegram(`Nouvelle demande de réservation en direct : ${p.h.nom}, du ${entree.arrivee} au ${entree.depart}, ${p.valeur.voyageurs} voyageur(s), ${p.prix.total} € — ${p.valeur.nom}. À traiter dans Hébergements > Demandes.`);
  return { ok: true };
}

export type ResultatReservation = { ok: true; url: string } | { ok: true; demande: true } | { ok: false; erreur: string; champ?: string };

// Réserver et payer en ligne (public, Kamel 2026-12-24). La page de paiement Stripe ne s'ouvre que
// si la disponibilité a pu être vérifiée en direct ; sinon, ou si Stripe ne répond pas, la demande
// part à l'équipe comme avant : le voyageur n'est jamais bloqué.
export async function reserverHebergement(entree: EntreeDemande): Promise<ResultatReservation> {
  if (entree.site) return { ok: true, demande: true };
  const p = await preparerDemande(entree);
  if (!p.ok) return p;
  if (!paiementSiteActif() || !p.verifie) {
    await enregistrer(entree, p, false);
    await notifierKamelTelegram(`Nouvelle demande de réservation en direct : ${p.h.nom}, du ${entree.arrivee} au ${entree.depart}, ${p.valeur.voyageurs} voyageur(s), ${p.prix.total} € — ${p.valeur.nom}. À traiter dans Hébergements > Demandes.`);
    return { ok: true, demande: true };
  }
  if (await paiementEnCoursSurDates(p.h.id, entree.arrivee, entree.depart, p.valeur)) {
    return { ok: false, erreur: "Un autre voyageur est en train de réserver ces dates. Réessayez dans quelques minutes ou choisissez d'autres dates.", champ: "dates" };
  }
  const demandeId = await enregistrer(entree, p, true);
  try {
    const hd = await headers();
    const hote = hd.get("x-forwarded-host") ?? hd.get("host");
    const base = hote ? `${hd.get("x-forwarded-proto") ?? "https"}://${hote}` : getBaseUrl();
    const retour = new URLSearchParams({ arrivee: entree.arrivee, depart: entree.depart, voyageurs: String(p.valeur.voyageurs), ...(p.promo.code ? { code: p.promo.code } : {}) }).toString();
    const url = await creerSessionReservation({
      demandeId,
      villaId: p.h.id,
      villaNom: p.h.nom,
      photo: p.h.photo,
      arrivee: entree.arrivee,
      depart: entree.depart,
      nuits: p.nuits,
      voyageurs: p.valeur.voyageurs,
      email: p.valeur.email,
      totalEur: p.prix.total,
      base,
      retour,
    });
    return { ok: true, url };
  } catch (e) {
    // Stripe indisponible : la demande redevient une demande classique, l'équipe prend le relais.
    console.error("[hebergement] page de paiement impossible :", e instanceof Error ? e.message : e);
    await getDb().execute(sql`UPDATE hebergement_demandes SET statut = 'nouvelle', paiement = NULL, expire_at = NULL WHERE id = ${demandeId}`);
    await notifierKamelTelegram(`Demande de réservation en direct (paiement en ligne indisponible) : ${p.h.nom}, du ${entree.arrivee} au ${entree.depart}, ${p.prix.total} € — ${p.valeur.nom}. À traiter dans Hébergements > Demandes.`);
    return { ok: true, demande: true };
  }
}

// Retour du voyageur depuis Stripe (?paiement=ok&cs=...) : même traitement que le webhook.
export async function confirmerPaiementReservation(checkoutSessionId: string): Promise<EtatPaiementReservation> {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(checkoutSessionId)) return { etat: "inconnue" };
  try {
    const r = await finaliserReservationPayee(checkoutSessionId);
    if (r.etat === "confirmee") revalidatePath("/villas/hebergements");
    return r;
  } catch (e) {
    console.error("[hebergement] confirmation du paiement :", e instanceof Error ? e.message : e);
    return { etat: "en_attente" };
  }
}

// ---- équipe ----

export async function enregistrerFicheHebergement(formData: FormData): Promise<void> {
  await auth.protect();
  const villaId = String(formData.get("villaId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(villaId)) throw new Error("Logement invalide.");
  const cap = Number(formData.get("capacite"));
  const ch = Number(formData.get("chambres"));
  await enregistrerFiche({
    villaId,
    publie: formData.get("publie") === "on",
    resume: String(formData.get("resume") ?? "").trim(),
    capacite: Number.isInteger(cap) && cap > 0 && cap < 41 ? cap : null,
    chambres: Number.isInteger(ch) && ch > 0 && ch < 21 ? ch : null,
    options: optionsValides(formData.getAll("options")),
  });
  revalidateTag("hebergement-calendrier", "max");
  revalidatePath("/hebergements");
  revalidatePath("/villas/hebergements");
}

// Photos de la fiche reprises de l'annonce Airbnb et copiées chez nous (R2). `source` vide : on
// lit l'annonce reliée au logement (numéro tiré de son lien iCal Airbnb). Sinon : un lien
// d'annonce Airbnb, ou des liens de photos collés un par ligne (secours si Airbnb ne répond pas).
export async function importerPhotosHebergement(villaId: string, source: string): Promise<{ ok: true; nombre: number } | { ok: false; erreur: string }> {
  await auth.protect();
  if (!/^[0-9a-f-]{36}$/i.test(villaId)) return { ok: false, erreur: "Logement invalide." };
  const saisie = String(source ?? "").trim();
  let liens = liensPhotos(saisie);
  let annonce: string | null = null;
  if (liens.length === 0) {
    const id = idAnnonceAirbnb(saisie) ?? idAnnonceAirbnb(await annonceAirbnb(villaId));
    if (!id) return { ok: false, erreur: "Aucune annonce Airbnb reliée à ce logement : collez le lien de l'annonce." };
    try {
      const res = await fetch(`https://www.airbnb.fr/rooms/${id}`, {
        signal: AbortSignal.timeout(20_000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; SuperhostsBot/1.0; +https://superhosts.ma)", "accept-language": "fr-FR,fr;q=0.9", accept: "text/html" },
      });
      if (!res.ok) return { ok: false, erreur: `Airbnb n'a pas donné l'annonce (${res.status}). Collez les liens des photos, un par ligne.` };
      liens = photosDansPageAirbnb(await res.text(), id);
      annonce = id;
    } catch {
      return { ok: false, erreur: "Airbnb n'a pas répondu. Réessayez, ou collez les liens des photos." };
    }
    if (liens.length < 3) return { ok: false, erreur: "Photos introuvables dans l'annonce Airbnb. Collez les liens des photos, un par ligne." };
  }

  const { uploadBuffer } = await import("@/lib/storage/r2");
  const lot = Date.now();
  const stockees: (string | null)[] = Array.from({ length: liens.length }, () => null);
  // Par paquets de 10 : assez rapide pour 100 photos, sans ouvrir 100 connexions d'un coup.
  for (let debut = 0; debut < liens.length; debut += 10) {
    await Promise.all(
      liens.slice(debut, debut + 10).map(async (lien, k) => {
        try {
          const res = await fetch(adresseTelechargement(lien), { signal: AbortSignal.timeout(20_000), headers: { accept: "image/jpeg,image/webp,image/png" } });
          const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
          if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return;
          const corps = Buffer.from(await res.arrayBuffer());
          if (corps.length < 5_000 || corps.length > 15_000_000) return;
          const ext = type === "image/jpeg" ? "jpg" : type.slice(6);
          const n = String(debut + k + 1).padStart(2, "0");
          stockees[debut + k] = (await uploadBuffer(`hebergements/${villaId}/${lot}-${n}.${ext}`, corps, { contentType: type })).url;
        } catch (e) {
          console.error("[hebergement] photo non importée :", e instanceof Error ? e.message : e);
        }
      })
    );
  }
  const photos = stockees.filter((u): u is string => Boolean(u));
  if (photos.length < 3) return { ok: false, erreur: "Les photos n'ont pas pu être copiées. Réessayez dans un instant." };
  await enregistrerPhotosFiche(villaId, photos, annonce);
  revalidatePath("/hebergements");
  revalidatePath("/villas/hebergements");
  return { ok: true, nombre: photos.length };
}

export async function retirerPhotoHebergement(villaId: string, url: string): Promise<{ ok: boolean; restantes: number }> {
  await auth.protect();
  if (!/^[0-9a-f-]{36}$/i.test(villaId) || !/^https:\/\//.test(url)) return { ok: false, restantes: 0 };
  const restantes = await retirerPhotoFiche(villaId, url);
  revalidatePath("/hebergements");
  revalidatePath("/villas/hebergements");
  return { ok: true, restantes };
}

export async function accepterDemandeHebergement(demandeId: string): Promise<{ ok: boolean; erreur?: string }> {
  const { userId } = await auth.protect();
  const db = getDb();
  await assurerTablesHebergement();
  // Atomique : une seule personne peut passer la demande de « nouvelle » à « acceptée ».
  const pris = await db.execute(sql`UPDATE hebergement_demandes SET statut = 'acceptee', traite_par = ${userId}, traite_at = now() WHERE id = ${demandeId} AND (statut = 'nouvelle' OR (statut = 'paiement' AND expire_at < now())) RETURNING *, arrivee::text AS arrivee_t, depart::text AS depart_t`);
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
  await getDb().execute(sql`UPDATE hebergement_demandes SET statut = 'refusee', traite_par = ${userId}, traite_at = now() WHERE id = ${demandeId} AND (statut = 'nouvelle' OR (statut = 'paiement' AND expire_at < now()))`);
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
