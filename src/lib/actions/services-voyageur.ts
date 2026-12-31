"use server";

import { synchroniserExtrasDemandes } from "@/lib/extras-demandes";
import { executerPression } from "@/lib/pression";
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { CRENEAUX, HEURE_FLEXIBLE, prixBagagesMad, MARQUEUR_CONDITIONS_BAGAGES, SERVICES_BAGAGES, SERVICE_PAR_CLE } from "@/lib/services-catalogue";
import { assurerColonnesExtras, creerSessionPaiementExtras, enregistrerPaiementExtras } from "@/lib/extras-paiement";
import { notifyPhoneWhatsApp, notifyStaffWhatsApp } from "@/lib/whatsapp";
import { noterActivite } from "@/lib/activite-voyageur";
import { synchroniserNotesVoyageur } from "@/lib/notes-voyageur";
import { listerCatalogueExtras } from "@/lib/extras-catalogue";
import { PREFIXE_EXTRA } from "@/lib/extras-voyageur";
import { demandeVerrouillee } from "@/lib/annulation-services";
import { nowInMorocco } from "@/lib/now";

// Phrase lisible d'un lot de demandes pour le journal d'activité : « Piscine chauffée : 3 jours
// (12/12, 13/12, 14/12) ».
function resumeParService(l: { serviceKey: string; serviceLabel: string; jour: string; nbPersonnes: number }[]): string {
  const parService = new Map<string, { serviceKey: string; serviceLabel: string; jour: string; nbPersonnes: number }[]>();
  for (const x of l) parService.set(x.serviceLabel, [...(parService.get(x.serviceLabel) ?? []), x]);
  return [...parService.entries()]
    .map(([label, ds]) => {
      if (ds.every((d) => d.serviceKey === "piscine-chauffee")) return `${label} : tout le séjour`;
      const jours = [...new Set(ds.map((d) => d.jour))].sort();
      return `${label} : ${jours.length} jour${jours.length > 1 ? "s" : ""} (${jours.map((j) => `${j.slice(8, 10)}/${j.slice(5, 7)}`).join(", ")}), ${Math.max(...ds.map((d) => d.nbPersonnes))} pers.`;
    })
    .join(" ; ");
}

// Mohamed, villa manager : reçoit chaque demande de l'espace voyageur sur WhatsApp, en plus des
// numéros de l'équipe (Kamel, 2026-12-05 : « quand ils ont fini tout ça, il faudrait que ça envoie
// directement sur WhatsApp un message à Mohamed »).
const WHATSAPP_VILLA_MANAGER = "+33768907966";

// Demandes de services du voyageur depuis son lien public /sejour/[id] — volontairement sans
// connexion : la réservation désignée par l'adresse (UUID aléatoire) borne la portée, et tout est
// revalidé ici côté serveur (clés du catalogue, dates dans le séjour, créneaux, nombre de
// personnes), jamais fait confiance au navigateur.
export type DemandeEntree = { serviceKey: string; jour: string; heure: string; nbPersonnes: number; note?: string; nbBagages?: number };
type Resultat = { ok: true; nb: number } | { ok: false; erreur: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOUR_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DEMANDES_PAR_RESERVATION = 120; // une formule cuisinière = une ligne par jour

export async function envoyerDemandesServices(reservationId: string, demandes: DemandeEntree[]): Promise<Resultat> {
  if (!UUID_RE.test(reservationId)) return { ok: false, erreur: "Lien invalide." };
  if (!Array.isArray(demandes) || demandes.length === 0) return { ok: false, erreur: "Aucun service sélectionné." };
  if (demandes.length > 40) return { ok: false, erreur: "Trop de services à la fois." };

  const db = getDb();
  const [resa] = await db
    .select({
      id: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      status: reservations.status,
      villaNom: villas.nom,
      villaNumero: villas.numero,
      villaType: villas.type,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!resa || resa.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(demandesServices)
    .where(eq(demandesServices.reservationId, reservationId));
  if (n + demandes.length > MAX_DEMANDES_PAR_RESERVATION) return { ok: false, erreur: "Trop de demandes sur ce séjour, contactez-nous." };

  const debut = new Date(resa.checkIn).toISOString().slice(0, 10);
  const fin = new Date(resa.checkOut).toISOString().slice(0, 10);

  // Extras du catalogue commun : la clé « extra-<id> » est vérifiée contre le catalogue actif.
  const extrasCatalogue = demandes.some((d) => d.serviceKey.startsWith(PREFIXE_EXTRA)) ? await listerCatalogueExtras() : [];
  const lignes: (typeof demandesServices.$inferInsert)[] = [];
  for (const d of demandes) {
    const extra = d.serviceKey.startsWith(PREFIXE_EXTRA) ? extrasCatalogue.find((e) => `${PREFIXE_EXTRA}${e.id}` === d.serviceKey) : undefined;
    const service = extra ? { key: d.serviceKey, categorie: "conciergerie" as const, fr: extra.nom } : SERVICE_PAR_CLE.get(d.serviceKey);
    if (!service) return { ok: false, erreur: "Service inconnu." };
    if (resa.villaType === "appartement" && (service.categorie === "villa" || service.key === "piscine-chauffee")) return { ok: false, erreur: `Service non disponible en appartement (${service.fr}).` };
    if (!JOUR_RE.test(d.jour) || d.jour < debut || d.jour > fin) return { ok: false, erreur: `Choisissez un jour pendant votre séjour (${service.fr}).` };
    if (d.heure !== HEURE_FLEXIBLE && !CRENEAUX.includes(d.heure)) return { ok: false, erreur: `Heure invalide (${service.fr}).` };
    const nb = Math.trunc(Number(d.nbPersonnes));
    if (!Number.isFinite(nb) || nb < 1 || nb > 30) return { ok: false, erreur: `Nombre de personnes invalide (${service.fr}).` };
    if (SERVICES_BAGAGES.has(service.key) && !d.note?.includes(MARQUEUR_CONDITIONS_BAGAGES)) return { ok: false, erreur: `Acceptez les conditions du service bagages (${service.fr}).` };
    // Bagages : le montant est posé tout de suite d'après le nombre de bagages (forfait + supplément).
    const nbBagages = Math.trunc(Number(d.nbBagages));
    if (SERVICES_BAGAGES.has(service.key) && (!Number.isFinite(nbBagages) || nbBagages < 1 || nbBagages > 40)) return { ok: false, erreur: `Indiquez le nombre de bagages (${service.fr}).` };
    lignes.push({
      reservationId,
      ...(SERVICES_BAGAGES.has(service.key) ? { montantMad: prixBagagesMad(service.key, nbBagages) } : {}),
      serviceKey: service.key,
      serviceLabel: service.fr,
      jour: d.jour,
      heure: d.heure,
      nbPersonnes: nb,
      note: d.note?.trim().slice(0, 1200) || null, // la commande cuisinière composée tient dans la note
    });
  }

  await db.insert(demandesServices).values(lignes);
  await noterActivite({
    reservationId,
    type: "service",
    titre: lignes.length > 1 ? `Demande de ${lignes.length} services` : "Nouvelle demande de service",
    detail: resumeParService(lignes.map((l) => ({ serviceKey: l.serviceKey, serviceLabel: l.serviceLabel, jour: l.jour, nbPersonnes: l.nbPersonnes ?? 1 }))),
  });
  await synchroniserNotesVoyageur(reservationId);
  await synchroniserExtrasDemandes(reservationId);
  await executerPression({ seulementNouveautes: true }).catch((e) => console.error("Relances :", e));

  try {
    const resume = lignes
      .map((l) => `${l.serviceLabel} le ${l.jour.slice(8, 10)}/${l.jour.slice(5, 7)}${l.heure === HEURE_FLEXIBLE ? "" : ` à ${l.heure}`} (${l.nbPersonnes} pers.)${l.note ? ` — ${l.note}` : ""}`)
      .join("\n• ");
    const message = `Demande de services — ${resa.guestName}${resa.villaNom ? `, ${resa.villaNom}${resa.villaNumero ? ` (n°${resa.villaNumero})` : ""}` : ""} :\n• ${resume}`;
    await Promise.all([notifyPhoneWhatsApp(WHATSAPP_VILLA_MANAGER, message), notifyStaffWhatsApp(message)]);
  } catch (err) {
    console.error("Notification demande de services:", err);
  }

  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/demandes");
  return { ok: true, nb: lignes.length };
}

// Côté voyageur (lien public) : annuler ou modifier une de ses demandes tant qu'elle n'est pas
// terminée (Kamel, 2026-12-05 : « supprimer ou modifier une demande une fois validée, directement
// depuis l'espace »). La demande doit appartenir à la réservation du lien. Une annulation ou une
// modification d'une demande déjà confirmée prévient Mohamed et l'équipe.
async function demandeDuVoyageur(reservationId: string, demandeId: string) {
  if (!UUID_RE.test(reservationId) || !UUID_RE.test(demandeId)) return null;
  const [d] = await getDb()
    .select({ id: demandesServices.id, serviceKey: demandesServices.serviceKey, statut: demandesServices.statut, serviceLabel: demandesServices.serviceLabel, jour: demandesServices.jour, heure: demandesServices.heure, nbPersonnes: demandesServices.nbPersonnes, paiementStatut: demandesServices.paiementStatut })
    .from(demandesServices)
    .where(and(eq(demandesServices.id, demandeId), eq(demandesServices.reservationId, reservationId)))
    .limit(1);
  return d ?? null;
}

async function prevenirEquipe(reservationId: string, texte: string) {
  try {
    const [resa] = await getDb()
      .select({ guestName: reservations.guestName, villaNom: villas.nom })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .where(eq(reservations.id, reservationId))
      .limit(1);
    const message = `${texte} — ${resa?.guestName ?? ""}${resa?.villaNom ? `, ${resa.villaNom}` : ""}`;
    await Promise.all([notifyPhoneWhatsApp(WHATSAPP_VILLA_MANAGER, message), notifyStaffWhatsApp(message)]);
  } catch (err) {
    console.error("Notification modification de demande :", err);
  }
}

export async function annulerDemandeVoyageur(reservationId: string, demandeId: string): Promise<Resultat> {
  const d = await demandeDuVoyageur(reservationId, demandeId);
  if (!d) return { ok: false, erreur: "Demande introuvable." };
  if (d.statut === "terminee") return { ok: false, erreur: "Cette prestation est déjà terminée." };
  if (demandeVerrouillee(d.serviceKey, d.jour, nowInMorocco())) return { ok: false, erreur: "Moins de 3 jours avant la date : cette prestation ne peut plus être annulée." };
  if (d.paiementStatut === "payee") return { ok: false, erreur: "Prestation déjà réglée : contactez-nous pour l'annuler." };
  await getDb().delete(demandesServices).where(eq(demandesServices.id, demandeId));
  await noterActivite({ reservationId, type: "service", titre: "Demande annulée par le voyageur", detail: `${d.serviceLabel} le ${d.jour.slice(8, 10)}/${d.jour.slice(5, 7)}` });
  await synchroniserNotesVoyageur(reservationId);
  await synchroniserExtrasDemandes(reservationId);
  if (d.statut === "confirmee") await prevenirEquipe(reservationId, `Annulation par le voyageur : ${d.serviceLabel} le ${d.jour.slice(8, 10)}/${d.jour.slice(5, 7)}`);
  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/demandes");
  return { ok: true, nb: 1 };
}

export async function modifierDemandeVoyageur(reservationId: string, demandeId: string, patch: { jour: string; heure: string; nbPersonnes: number }): Promise<Resultat> {
  const d = await demandeDuVoyageur(reservationId, demandeId);
  if (!d) return { ok: false, erreur: "Demande introuvable." };
  if (d.statut === "terminee" || d.statut === "refusee") return { ok: false, erreur: "Cette demande ne peut plus être modifiée." };
  if (demandeVerrouillee(d.serviceKey, d.jour, nowInMorocco())) return { ok: false, erreur: "Moins de 3 jours avant la date : cette prestation ne peut plus être modifiée." };
  const [resa] = await getDb().select({ checkIn: reservations.checkIn, checkOut: reservations.checkOut }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!resa) return { ok: false, erreur: "Réservation introuvable." };
  const debut = new Date(resa.checkIn).toISOString().slice(0, 10);
  const fin = new Date(resa.checkOut).toISOString().slice(0, 10);
  if (!JOUR_RE.test(patch.jour) || patch.jour < debut || patch.jour > fin) return { ok: false, erreur: "Choisissez un jour pendant votre séjour." };
  if (patch.heure !== HEURE_FLEXIBLE && !CRENEAUX.includes(patch.heure)) return { ok: false, erreur: "Heure invalide." };
  const nb = Math.trunc(Number(patch.nbPersonnes));
  if (!Number.isFinite(nb) || nb < 1 || nb > 30) return { ok: false, erreur: "Nombre de personnes invalide." };
  const change = patch.jour !== d.jour || patch.heure !== d.heure || nb !== d.nbPersonnes;
  if (!change) return { ok: true, nb: 0 };
  // Une demande confirmée qui change repasse en attente : l'équipe la revalide.
  await getDb()
    .update(demandesServices)
    .set({ jour: patch.jour, heure: patch.heure, nbPersonnes: nb, statut: "demandee", updatedAt: new Date() })
    .where(eq(demandesServices.id, demandeId));
  await noterActivite({
    reservationId,
    type: "service",
    titre: "Demande modifiée par le voyageur",
    detail: `${d.serviceLabel} : ${d.jour.slice(8, 10)}/${d.jour.slice(5, 7)} ${d.heure} (${d.nbPersonnes} pers.) devient ${patch.jour.slice(8, 10)}/${patch.jour.slice(5, 7)} ${patch.heure} (${nb} pers.), à reconfirmer`,
  });
  await synchroniserNotesVoyageur(reservationId);
  await synchroniserExtrasDemandes(reservationId);
  await prevenirEquipe(reservationId, `Modification par le voyageur : ${d.serviceLabel} → le ${patch.jour.slice(8, 10)}/${patch.jour.slice(5, 7)}${patch.heure === HEURE_FLEXIBLE ? "" : ` à ${patch.heure}`} (${nb} pers.), à reconfirmer`);
  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/demandes");
  return { ok: true, nb: 1 };
}

// Côté équipe (connectée) : confirmer, refuser ou clôturer une demande. À la confirmation, un
// montant en dirhams peut être posé (extras payants, 2026-12-05) : la demande passe alors « à payer »
// et le voyageur voit un bouton de règlement en ligne dans son espace. Sans montant : règlement
// sur place ou prestation offerte, rien ne change pour le voyageur.
export async function changerStatutDemandeService(
  demandeId: string,
  statut: "demandee" | "confirmee" | "refusee" | "terminee",
  montantMad?: number | null
) {
  await auth.protect();
  if (!["demandee", "confirmee", "refusee", "terminee"].includes(statut)) throw new Error("Statut invalide.");
  await assurerColonnesExtras();
  const db = getDb();

  const [actuelle] = await db
    .select({ paiementStatut: demandesServices.paiementStatut, montantMad: demandesServices.montantMad })
    .from(demandesServices)
    .where(eq(demandesServices.id, demandeId))
    .limit(1);
  if (!actuelle) throw new Error("Demande introuvable.");

  const maj: Partial<typeof demandesServices.$inferInsert> = { statut, updatedAt: new Date() };
  // Une demande déjà réglée garde son paiement quoi qu'il arrive au statut.
  if (actuelle.paiementStatut !== "payee") {
    if (statut === "confirmee" && montantMad !== undefined) {
      const m = montantMad === null ? null : Math.trunc(Number(montantMad));
      if (m !== null && (!Number.isFinite(m) || m < 0 || m > 500_000)) throw new Error("Montant invalide.");
      maj.montantMad = m && m > 0 ? m : null;
      maj.paiementStatut = m && m > 0 ? "a_payer" : "non_demande";
    } else if (statut === "refusee" || statut === "demandee") {
      maj.paiementStatut = "non_demande";
    }
  }

  const [row] = await db
    .update(demandesServices)
    .set(maj)
    .where(eq(demandesServices.id, demandeId))
    .returning({ reservationId: demandesServices.reservationId });
  if (row) {
    revalidatePath(`/sejour/${row.reservationId}`);
    await synchroniserNotesVoyageur(row.reservationId);
    await synchroniserExtrasDemandes(row.reservationId);
  }
  revalidatePath("/demandes");
  revalidatePath("/dashboard");
}

// Côté voyageur (lien public) : démarre le paiement Stripe de tout ce qui est « à payer » sur son
// séjour. Renvoie l'adresse de la page Stripe ; la page /sejour redirige dessus.
export async function demarrerPaiementExtras(reservationId: string): Promise<{ ok: true; url: string } | { ok: false; erreur: string }> {
  if (!UUID_RE.test(reservationId)) return { ok: false, erreur: "Lien invalide." };
  try {
    const url = await creerSessionPaiementExtras(reservationId);
    return { ok: true, url };
  } catch (err) {
    console.error("Paiement extras :", err);
    return { ok: false, erreur: err instanceof Error ? err.message : "Paiement indisponible pour le moment." };
  }
}

// Retour du voyageur depuis Stripe (?paiement=ok&cs=...) : même traitement que le webhook, idempotent.
export async function confirmerRetourPaiementExtras(checkoutSessionId: string): Promise<void> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(checkoutSessionId)) return;
  try {
    const r = await enregistrerPaiementExtras(checkoutSessionId);
    if (r.payee && r.reservationId) {
      revalidatePath(`/sejour/${r.reservationId}`);
      revalidatePath("/demandes");
    }
  } catch (err) {
    console.error("Retour paiement extras :", err);
  }
}

// Heures d'arrivée et de départ choisies par le voyageur depuis son espace (Kamel, 2026-12-06),
// dans les règles de la maison : check-in à partir de 15h, check-out jusqu'à 11h. Écrites sur la
// réservation comme « Corriger l'heure » côté équipe (heure du Maroc en composants UTC), tracées
// au journal, et Mohamed + l'équipe prévenus sur WhatsApp.
const HEURE_RE = /^([01]\d|2[0-3]):(00|30)$/;
const CHECKIN_MIN = "15:00";
const CHECKOUT_MAX = "11:00";

export async function definirHeuresVoyageur(reservationId: string, checkInTime: string, checkOutTime: string): Promise<Resultat> {
  if (!UUID_RE.test(reservationId)) return { ok: false, erreur: "Lien invalide." };
  if (!HEURE_RE.test(checkInTime) || !HEURE_RE.test(checkOutTime)) return { ok: false, erreur: "Heure invalide (par demi-heure)." };
  if (checkInTime < CHECKIN_MIN) return { ok: false, erreur: "L'arrivée est possible à partir de 15h00." };
  if (checkOutTime > CHECKOUT_MAX) return { ok: false, erreur: "Le départ doit se faire avant 11h00." };

  const db = getDb();
  const [resa] = await db
    .select({ checkIn: reservations.checkIn, checkOut: reservations.checkOut, villaId: reservations.villaId, villaNom: villas.nom, guestName: reservations.guestName, status: reservations.status })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!resa || resa.status === "annulee") return { ok: false, erreur: "Réservation introuvable." };

  const [hIn, mIn] = checkInTime.split(":").map(Number);
  const [hOut, mOut] = checkOutTime.split(":").map(Number);
  const newCheckIn = new Date(resa.checkIn);
  newCheckIn.setUTCHours(hIn, mIn, 0, 0);
  const newCheckOut = new Date(resa.checkOut);
  newCheckOut.setUTCHours(hOut, mOut, 0, 0);
  const change = newCheckIn.getTime() !== new Date(resa.checkIn).getTime() || newCheckOut.getTime() !== new Date(resa.checkOut).getTime();
  if (!change) return { ok: true, nb: 0 };

  await db.update(reservations).set({ checkIn: newCheckIn, checkOut: newCheckOut, updatedAt: new Date() }).where(eq(reservations.id, reservationId));
  const { journaliser } = await import("@/lib/journal");
  await journaliser({
    action: "modification_heures",
    auteur: { type: "systeme", id: null, nom: `Voyageur (${resa.guestName})`, email: null },
    reservationId,
    villaId: resa.villaId,
    villaNom: resa.villaNom,
    resume: `Heures choisies par le voyageur : arrivée ${checkInTime}, départ ${checkOutTime}`,
  });
  await noterActivite({ reservationId, type: "horaires", cle: "horaires", titre: "Horaires choisis", detail: `Arrivée ${checkInTime.replace(":", "h")}, départ ${checkOutTime.replace(":", "h")}` });
  try {
    const message = `Heures choisies par le voyageur — ${resa.guestName}${resa.villaNom ? `, ${resa.villaNom}` : ""} : arrivée ${checkInTime.replace(":", "h")}, départ ${checkOutTime.replace(":", "h")}.`;
    await Promise.all([notifyPhoneWhatsApp(WHATSAPP_VILLA_MANAGER, message), notifyStaffWhatsApp(message)]);
  } catch (err) {
    console.error("Notification heures voyageur :", err);
  }
  revalidatePath(`/sejour/${reservationId}`);
  revalidatePath("/dashboard");
  return { ok: true, nb: 1 };
}
