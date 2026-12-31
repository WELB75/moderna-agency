"use server";

import { lignesDeLaReservation } from "@/lib/compta-reservation";
import { codeDeviseLigne } from "@/lib/compta-reservation-format";
import { listerEncaissements } from "@/lib/actions/encaissements";
import { estCanalPlateforme } from "@/lib/revenus-plateforme";
import { auth, currentUser } from "@clerk/nextjs/server";
import { notifierReservation } from "@/lib/notifications-evenements";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { format } from "date-fns";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { nowInMorocco } from "@/lib/now";
import { parseSuperhoteCsv } from "@/lib/superhote-csv";
import { beds24WriteBookings } from "@/lib/beds24/client";
import { fermerDatesBeds24, rouvrirDatesBeds24 } from "@/lib/beds24/fermeture";
import { normaliseCanal } from "@/lib/canal";
import { libelleMotif, plagesARouvrir } from "@/lib/annulation-resa";
import { indisponibilites } from "@/lib/disponibilite";
import { creerReservation, derniereNuit, resumeSejour } from "@/lib/reservation-creation";
import { auteurConnecte, datesFermeesParLApp, journaliser, tracer, type Beds24Statut } from "@/lib/journal";


// Villa + séjour lisible d'une réservation, pour le résumé du journal (une seule requête légère).
async function infoResaJournal(reservationId: string) {
  const db = getDb();
  const [r] = await db
    .select({ villaId: reservations.villaId, villaNom: villas.nom, guestName: reservations.guestName, checkIn: reservations.checkIn, checkOut: reservations.checkOut, canal: reservations.canal })
    .from(reservations)
    .leftJoin(villas, eq(villas.id, reservations.villaId))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) return { reservationId, villaId: null, villaNom: null, sejour: "" };
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { reservationId, villaId: r.villaId, villaNom: r.villaNom, sejour: resumeSejour(r.guestName, r.canal, iso(r.checkIn), iso(r.checkOut)) };
}

export async function createReservation(formData: FormData) {
  await auth.protect();
  return creerReservation(formData, { auteur: await auteurConnecte(), saufUserId: (await auth()).userId });
}

export async function updatePaymentInfo(formData: FormData): Promise<{ erreur?: string }> {
  await auth.protect();

  const reservationId = String(formData.get("reservationId") ?? "");
  if (!reservationId) {
    throw new Error("Réservation introuvable.");
  }

  const loyerTotalRaw = String(formData.get("loyerTotal") ?? "").trim();
  const montantPayeRaw = String(formData.get("montantPaye") ?? "").trim();
  const cautionRaw = String(formData.get("caution") ?? "").trim();
  const cautionPayee = formData.get("cautionPayee") === "on";
  const moyenPaiement = String(formData.get("moyenPaiement") ?? "").trim();
  const notesPaiement = String(formData.get("notesPaiement") ?? "").trim();
  const devisePaiement = String(formData.get("devisePaiement") ?? "EUR").trim() || "EUR";

  const loyerTotal = loyerTotalRaw ? Number(loyerTotalRaw.replace(",", ".")).toFixed(2) : null;
  const montantPaye = montantPayeRaw ? Number(montantPayeRaw.replace(",", ".")).toFixed(2) : null;
  const caution = cautionRaw ? Number(cautionRaw.replace(",", ".")).toFixed(2) : null;

  const fraisMenageRaw = String(formData.get("fraisMenage") ?? "").trim();
  const fraisMenage = formData.has("fraisMenage") ? (fraisMenageRaw ? Number(fraisMenageRaw.replace(",", ".")).toFixed(2) : null) : undefined;

  const db = getDb();
  const [avant] = await db
    .select({ loyerTotal: reservations.loyerTotal, fraisMenage: reservations.fraisMenage, devise: reservations.devisePaiement, canal: reservations.canal })
    .from(reservations)
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!avant) return { erreur: "Réservation introuvable." };

  const ancienneDevise = codeDeviseLigne(avant.devise || "EUR");
  const deviseChange = ancienneDevise !== codeDeviseLigne(devisePaiement);
  const montantChange =
    Number(avant.loyerTotal ?? 0) !== Number(loyerTotal ?? 0) || (fraisMenage !== undefined && Number(avant.fraisMenage ?? 0) !== Number(fraisMenage ?? 0));
  if (deviseChange && (await listerEncaissements(reservationId)).encaissements.length > 0) {
    return { erreur: "Des paiements détaillés sont enregistrés : retire-les d'abord (« Détail des paiements »), puis change la devise." };
  }
  if (loyerTotal !== null && Number(fraisMenage ?? 0) > Number(loyerTotal)) return { erreur: "Le ménage ne peut pas dépasser le loyer total." };

  // Le détail facturé (séjour, ménage) doit suivre le nouveau montant : sinon « 2 × 38 € » se lirait
  // « 2 × 38 DH ». Les extras gardent leur montant dans leur devise d'origine.
  if ((deviseChange || montantChange) && loyerTotal !== null && !estCanalPlateforme(avant.canal)) {
    await corrigerLignes(reservationId, Number(loyerTotal), fraisMenage === undefined ? null : Number(fraisMenage ?? 0), deviseChange ? ancienneDevise : null);
  }

  await db
    .update(reservations)
    .set({
      loyerTotal,
      ...(fraisMenage !== undefined ? { fraisMenage } : {}),
      montantPaye,
      caution,
      devisePaiement,
      cautionPayee,
      moyenPaiement: moyenPaiement || null,
      notesPaiement: notesPaiement || null,
      updatedAt: new Date(),
    })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({
    categorie: "paiement",
    action: "paiement_modifie",
    libelle: "Paiement modifié",
    resume: `${info.sejour} · loyer ${loyerTotal ?? "-"} ${devisePaiement}, reçu ${montantPaye ?? "-"} ${devisePaiement}, caution ${caution ?? "-"} (${cautionPayee ? "payée" : "non payée"})${moyenPaiement ? ` · ${moyenPaiement}` : ""}`,
    ...info,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath(`/reservations/${reservationId}`);
  return {};
}

// `menage` null = inchangé ; `ancienneDevise` renseignée seulement quand la devise change.
async function corrigerLignes(reservationId: string, loyer: number, menage: number | null, ancienneDevise: string | null) {
  const lignes = await lignesDeLaReservation(reservationId);
  if (lignes.length === 0) return;
  const db = getDb();
  const sejours = lignes.filter((l) => l.categorie === "sejour");
  const menages = lignes.filter((l) => l.categorie === "menage");
  const montantMenage = menage ?? menages.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0);

  if (ancienneDevise) {
    for (const l of lignes) {
      if (l.categorie !== "sejour" && l.categorie !== "menage" && !l.devise) {
        await db.execute(sql`UPDATE reservation_lignes SET devise = ${ancienneDevise} WHERE id = ${l.id}`);
      }
    }
  }

  const [premierMenage, ...autresMenages] = menages;
  if (premierMenage) {
    if (montantMenage > 0) {
      await db.execute(sql`UPDATE reservation_lignes SET quantite = 1, prix_unitaire = ${montantMenage}, devise = NULL WHERE id = ${premierMenage.id}`);
    } else {
      await db.execute(sql`DELETE FROM reservation_lignes WHERE id = ${premierMenage.id}`);
    }
  }

  const [premierSejour, ...autresSejours] = sejours;
  if (premierSejour) {
    const reste = Math.round((loyer - (premierMenage ? montantMenage : 0)) * 100) / 100;
    let quantite = premierSejour.quantite;
    let prix = Math.round((reste / quantite) * 100) / 100;
    if (Math.abs(prix * quantite - reste) > 0.001) [quantite, prix] = [1, reste];
    await db.execute(sql`UPDATE reservation_lignes SET quantite = ${quantite}, prix_unitaire = ${prix}, devise = NULL WHERE id = ${premierSejour.id}`);
  }

  for (const l of [...autresMenages, ...autresSejours]) await db.execute(sql`DELETE FROM reservation_lignes WHERE id = ${l.id}`);
}

// Actions rapides pour le check-in physique : Kamel/l'équipe encaisse le solde restant et/ou
// récupère la caution sur place, et veut le noter en un clic plutôt que rouvrir le formulaire
// complet "Paiement" (Kamel, 2026-08-16 : "faut vraiment que j'ai un moyen de cliquer sur un
// bouton"). Solde marqué payé = montant reçu aligné sur le loyer total convenu.
export async function markSoldeRecu(reservationId: string, moyen: "especes" | "virement" | "proprietaire") {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");

  const db = getDb();
  const [reservation] = await db.select({ loyerTotal: reservations.loyerTotal }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!reservation) throw new Error("Réservation introuvable.");

  await db
    .update(reservations)
    .set({
      montantPaye: reservation.loyerTotal,
      moyenPaiement: moyen === "especes" ? "Espèces" : moyen === "virement" ? "Virement" : "Reçu par le propriétaire",
      updatedAt: new Date(),
    })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({
    categorie: "paiement",
    action: "solde_recu",
    libelle: "Solde reçu",
    resume: `${info.sejour} · ${reservation.loyerTotal ?? "-"} (${moyen === "especes" ? "espèces" : moyen === "virement" ? "virement" : "reçu par le propriétaire"})`,
    ...info,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
}

export async function markCautionRecue(reservationId: string) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");

  const db = getDb();
  await db.update(reservations).set({ cautionPayee: true, updatedAt: new Date() }).where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({ categorie: "paiement", action: "caution_recue", libelle: "Caution reçue", resume: info.sejour, ...info });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
}

// Le sync iCal (voir ical/sync.ts) n'écrase plus jamais guestPhone sur une réservation
// existante — volontaire (Superhote exporte souvent un numéro local ambigu "0X..." qui
// écrasait une correction déjà faite à la main), mais ça laissait aucun moyen de corriger le
// numéro ensuite : une correction faite côté Superhote ne remonte donc jamais ici. Kamel,
// 2026-08-20 : "j'ai corrigé sur super hote mais il est toujours marocain dans notre système".
export async function updateGuestPhone(reservationId: string, phone: string) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");

  const db = getDb();
  // Un @pseudo WhatsApp (sans numéro) est gardé tel quel, en minuscules et sans espace.
  const saisie = phone.trim();
  const valeur = /[a-z]/i.test(saisie) ? `@${saisie.replace(/[@\s]/g, "").toLowerCase()}` : saisie;
  await db
    .update(reservations)
    .set({ guestPhone: valeur || null, updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({ categorie: "reservation", action: "telephone_modifie", libelle: "Téléphone du voyageur modifié", resume: info.sejour, ...info });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath(`/reservations/${reservationId}`);
}

// Type d'une réservation changé après coup : client en direct ↔ séjour du propriétaire (Kamel,
// 2026-12-09). Même valeur que l'assistant de création (« Blocage · Propriétaire »), donc traitée
// partout comme un blocage : ni fiche police, ni contrat, ni caution, ni numéro à réclamer. Les
// montants déjà saisis ne sont pas effacés (rien n'est perdu si on revient en arrière). Réservé aux
// réservations en direct : une réservation Airbnb / Booking.com n'est jamais un séjour propriétaire,
// et la synchro Beds24 y remettrait de toute façon son canal.
const CANAL_PROPRIETAIRE = "Blocage · Propriétaire";
export async function definirSejourProprietaire(reservationId: string, proprietaire: boolean) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");

  const db = getDb();
  const [resa] = await db.select({ canal: reservations.canal }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
  if (!resa) throw new Error("Réservation introuvable.");
  const actuel = (resa.canal ?? "").trim();
  if (proprietaire) {
    if (normaliseCanal(actuel) !== "direct") throw new Error("Seule une réservation en direct peut devenir un séjour du propriétaire.");
  } else if (actuel !== CANAL_PROPRIETAIRE) {
    throw new Error("Cette réservation n'est pas un séjour du propriétaire.");
  }

  await db
    .update(reservations)
    .set({ canal: proprietaire ? CANAL_PROPRIETAIRE : "Direct", updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({
    categorie: "reservation",
    action: "type_modifie",
    libelle: proprietaire ? "Réservation passée en séjour du propriétaire" : "Séjour du propriétaire remis en réservation en direct",
    resume: info.sejour,
    ...info,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/calendrier");
  revalidatePath(`/reservations/${reservationId}`);
}

// Nom affiché d'une réservation — Fouad, 2026-10-14, sur une résa Airbnb annulée restée à
// 0 € (Villa Nessya, été 2027) : "laisse Airbnb à la place de Hamza". Pour une réservation
// Beds24, la synchro remet le nom envoyé par le canal à chaque passage : la correction ne tient
// durablement que sur les réservations manuelles ou importées de SuperHote.
export async function updateGuestName(reservationId: string, name: string) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");
  const nom = name.trim();
  if (!nom) throw new Error("Le nom ne peut pas être vide.");

  const db = getDb();
  const avant = await infoResaJournal(reservationId);
  await db.update(reservations).set({ guestName: nom, updatedAt: new Date() }).where(eq(reservations.id, reservationId));
  await tracer({ categorie: "reservation", action: "nom_modifie", libelle: "Nom du voyageur modifié", resume: `${avant.sejour} → ${nom}`, ...avant });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/calendrier");
  revalidatePath(`/reservations/${reservationId}`);
}

// Note libre sur la réservation (ex. "prévoir un lit bébé") — Kamel, 2026-09-28, relayant une
// question posée en regardant le calendrier Tarification : "c'est possible d'avoir une note ?
// pour les lit bébé etc...". Distincte de notesPaiement (qui ne concerne que le règlement).
export async function updateReservationNotes(reservationId: string, notes: string) {
  await auth.protect();
  if (!reservationId) throw new Error("Réservation introuvable.");

  const db = getDb();
  await db
    .update(reservations)
    .set({ notes: notes.trim() || null, updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({ categorie: "reservation", action: "note_modifiee", libelle: "Note de réservation modifiée", resume: info.sejour, ...info });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/calendrier");
  revalidatePath(`/reservations/${reservationId}`);
}

const CHAMP_PAR_TYPE_MESSAGE = {
  arrivee: "messageArriveeEnvoyeAt",
  bienvenue: "messageBienvenueEnvoyeAt",
  localisation: "messageLocalisationEnvoyeAt",
  securite: "messageSecuriteEnvoyeAt",
  cuisine: "messageCuisineEnvoyeAt",
  checkout: "messageCheckoutEnvoyeAt",
  depart: "messageDepartEnvoyeAt",
} as const;
export type TypeMessageCheckin = keyof typeof CHAMP_PAR_TYPE_MESSAGE;

// Marque un des 4 boutons WhatsApp de la carte check-in comme envoyé — Kamel, 2026-08-30 : "je
// veux qu'ils passe en mode fond vert au lieu de fond noir". Appelé juste après l'ouverture de
// WhatsApp (voir chaque bouton), jamais bloquant pour l'envoi lui-même si ça échoue.
export async function marquerMessageEnvoye(reservationId: string, type: TypeMessageCheckin) {
  await auth.protect();
  const db = getDb();
  await db
    .update(reservations)
    .set({ [CHAMP_PAR_TYPE_MESSAGE[type]]: new Date() })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({ categorie: "messagerie", action: "message_checkin_envoye", libelle: `Message WhatsApp "${type}" marqué envoyé`, resume: info.sejour, ...info });

  revalidatePath("/dashboard");
  revalidatePath(`/reservations/${reservationId}`);
}

export async function updateOperationalInfo(formData: FormData) {
  await auth.protect();

  const reservationId = String(formData.get("reservationId") ?? "");
  if (!reservationId) throw new Error("Réservation introuvable.");

  const db = getDb();
  await db
    .update(reservations)
    .set({
      assigneCheckin: String(formData.get("assigneCheckin") ?? "").trim() || null,
      formulaireBienvenueEnvoye: formData.get("formulaireBienvenueEnvoye") === "on",
      formulaireCheckinRecu: formData.get("formulaireCheckinRecu") === "on",
      aRelancer: formData.get("aRelancer") === "on",
      updatedAt: new Date(),
    })
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({ categorie: "reservation", action: "infos_operationnelles_modifiees", libelle: "Infos opérationnelles modifiées", resume: info.sejour, ...info });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
}

// Annulation locale depuis le calendrier : soft delete (statut "annulee"), la ligne et l'ID Beds24
// restent en base. La synchro Beds24 ne la recrée pas (voir statutApresSynchro) et rien n'est
// annulé côté Booking.com / Airbnb / Beds24 : c'est un simple nettoyage du planning, par exemple
// pour un client qui n'est jamais venu et dont la résa saisie à la main n'a pas d'ID Beds24.
// Exception : les nuits que l'app avait elle-même fermées dans Beds24 (blocage ou résa directe saisis
// à la main) sont rouvertes. Avant, elles restaient fermées sur Airbnb/Booking.com alors que le
// planning les montrait libres (Lina cosy, 26-31/12/2026).
// Planning, disponibilités, stats, exports iCal et liens propriétaires excluent déjà "annulee".
export async function annulerReservation(reservationId: string, motif: string): Promise<{ statut: Beds24Statut; detail: string }> {
  await auth.protect();
  const libelleDuMotif = libelleMotif(motif);
  if (!libelleDuMotif) throw new Error("Choisis un motif d'annulation.");

  const db = getDb();
  const [reservation] = await db
    .select({
      villaId: reservations.villaId,
      villaNom: villas.nom,
      guestName: reservations.guestName,
      canal: reservations.canal,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      status: reservations.status,
      beds24BookingId: reservations.beds24BookingId,
      beds24RoomId: villas.beds24RoomId,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!reservation) throw new Error("Réservation introuvable.");
  if (reservation.status === "annulee") return { statut: "non_concerne", detail: "Réservation déjà annulée." }; // déjà annulée (double clic, autre onglet)

  const auteur = await auteurConnecte();
  const marqueur = { motif, par: auteur.nom, le: new Date().toISOString() };
  await db
    .update(reservations)
    .set({
      status: "annulee",
      rawData: sql`coalesce(${reservations.rawData}, '{}'::jsonb) || ${JSON.stringify({ annulationLocale: marqueur })}::jsonb`,
      updatedAt: new Date(),
    })
    .where(eq(reservations.id, reservationId));

  const beds24 = await rouvrirApresAnnulation(reservationId, reservation);

  await journaliser({
    action: "annulation",
    auteur,
    reservationId,
    villaId: reservation.villaId,
    villaNom: reservation.villaNom,
    libelle: "Réservation annulée",
    categorie: "reservation",
    resume: `${resumeSejour(
      reservation.guestName,
      reservation.canal,
      format(reservation.checkIn, "yyyy-MM-dd"),
      format(reservation.checkOut, "yyyy-MM-dd")
    )} · motif : ${libelleDuMotif}`,
    beds24Statut: beds24.statut,
    beds24Detail: beds24.detail,
  });
  await notifierReservation(reservationId, "annulee", { sauf: (await auth()).userId });

  revalidatePath("/calendrier");
  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/journal");
  return beds24;
}

// Rouvre dans Beds24 les nuits d'une réservation qu'on vient d'annuler, seulement si c'est l'app qui
// les avait fermées (journal) et sauf les nuits prises par une autre réservation. Ne lève jamais :
// l'annulation est déjà enregistrée, un échec est journalisé et affiché.
async function rouvrirApresAnnulation(
  reservationId: string,
  r: { villaId: string | null; canal: string | null; checkIn: Date; checkOut: Date; beds24BookingId: string | null; beds24RoomId: string | null }
): Promise<{ statut: Beds24Statut; detail: string }> {
  const localeSeulement = "Annulation locale uniquement : rien n'a été annulé sur Beds24 ni sur la plateforme.";
  if (r.beds24BookingId || !r.villaId || !r.beds24RoomId || !["direct", "bloque"].includes(normaliseCanal(r.canal))) {
    return { statut: "non_concerne", detail: localeSeulement };
  }
  if (!(await datesFermeesParLApp(reservationId))) return { statut: "non_concerne", detail: localeSeulement };

  const debut = format(r.checkIn, "yyyy-MM-dd");
  const fin = format(r.checkOut, "yyyy-MM-dd");
  const derniere = derniereNuit(debut, fin);
  if (!derniere) return { statut: "non_concerne", detail: "Aucune nuit à rouvrir." };

  try {
    const { nuits } = await indisponibilites(r.villaId, debut, fin, reservationId, { seulementReservations: true });
    const plages = plagesARouvrir(debut, derniere, nuits, format(nowInMorocco(), "yyyy-MM-dd"));
    if (plages.length === 0) return { statut: "non_concerne", detail: "Rien à rouvrir : nuits passées ou prises par une autre réservation." };

    const details: string[] = [];
    let statut: Beds24Statut = "ok";
    for (const plage of plages) {
      const resultat = await rouvrirDatesBeds24(Number(r.beds24RoomId), plage.debut, plage.derniere);
      if (resultat.statut === "echec") statut = "echec";
      details.push(resultat.detail);
    }
    return { statut, detail: details.join(" ") };
  } catch (err) {
    console.error("Échec réouverture Beds24 après annulation:", err);
    return { statut: "echec", detail: "Réouverture des dates dans Beds24 impossible : à rouvrir à la main." };
  }
}

export async function deleteReservation(reservationId: string) {
  await auth.protect();
  const db = getDb();

  const [reservation] = await db
    .select({
      villaId: reservations.villaId,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      source: reservations.source,
      canal: reservations.canal,
      beds24BookingId: reservations.beds24BookingId,
      guestName: reservations.guestName,
      villaNom: villas.nom,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);

  // Réservation directe (ou blocage) qui existe aussi dans Beds24 : on l'annule là-bas d'abord,
  // pour que les dates se rouvrent vraiment sur Airbnb/Booking.com et qu'elle ne revienne pas à la
  // prochaine synchro. Kamel, 2026-10-14 : "je veux qu'on puisse supprimer directement dans notre
  // app et que ça supprime sur Beds24". Jamais pour une vraie réservation Airbnb/Booking.com
  // (annuler un voyageur réel se fait sur la plateforme). Si Beds24 refuse, on garde la ligne
  // locale et on remonte l'erreur plutôt que de laisser les dates fermées en silence.
  let annuleeSurBeds24 = false;
  if (
    reservation?.beds24BookingId &&
    reservation.villaId &&
    ["direct", "bloque"].includes(normaliseCanal(reservation.canal))
  ) {
    const [villaB24] = await db
      .select({ roomId: villas.beds24RoomId })
      .from(villas)
      .where(eq(villas.id, reservation.villaId))
      .limit(1);
    if (villaB24?.roomId) {
      const resultats = await beds24WriteBookings([
        {
          id: Number(reservation.beds24BookingId),
          roomId: Number(villaB24.roomId),
          status: "cancelled",
          arrival: format(reservation.checkIn, "yyyy-MM-dd"),
          departure: format(reservation.checkOut, "yyyy-MM-dd"),
        },
      ]);
      if (!resultats[0]?.success) {
        throw new Error(
          `Beds24 n'a pas annulé la réservation (${JSON.stringify(resultats[0] ?? {}).slice(0, 200)}). Rien n'a été supprimé.`
        );
      }
      annuleeSurBeds24 = true;
    }
  }

  await db.delete(reservations).where(eq(reservations.id, reservationId));

  // Rouvre les dates sur le calendrier Beds24 — seulement pour une résa "Direct" créée à la main
  // dans l'app (voir createReservation, qui bloque le calendrier à la création) : jamais pour une
  // résa Airbnb/Booking.com remontée par runBeds24Sync, dont la suppression ici n'est qu'un
  // ménage local, pas une vraie annulation à répercuter. Toujours via numAvail (blocage de
  // calendrier), jamais via l'annulation d'une réservation Beds24 — voir le commentaire dans
  // createReservation sur le verrou anti-abus d'Airbnb.
  // Seulement pour une résa "Direct" : une résa Booking.com saisie à la main peut avoir un
  // doublon réel importé dans Beds24 ; rouvrir les dates en supprimant la copie manuelle
  // risquerait de rouvrir une nuit réellement réservée. Dans ce cas les dates restent bloquées
  // (à rouvrir à la main dans Beds24 si besoin) — on préfère un blocage en trop à un doublon.
  let beds24Statut: Beds24Statut = "non_concerne";
  let beds24Detail = annuleeSurBeds24
    ? "Réservation annulée dans Beds24."
    : "Dates laissées telles quelles dans Beds24 (réservation venant d'une plateforme ou non créée dans l'app).";
  // Résa de l'agent IA : rouverte seulement si l'app avait elle-même fermé ses dates (journal).
  const fermeeParAgentIa = reservation?.source === "whatsapp-ia" && (await datesFermeesParLApp(reservationId));
  if (
    (reservation?.source === "manuel" || annuleeSurBeds24 || fermeeParAgentIa) &&
    ["direct", "bloque"].includes(normaliseCanal(reservation?.canal)) &&
    reservation?.villaId
  ) {
    const [villa] = await db.select({ beds24RoomId: villas.beds24RoomId }).from(villas).where(eq(villas.id, reservation.villaId)).limit(1);
    const debut = format(reservation.checkIn, "yyyy-MM-dd");
    const derniere = derniereNuit(debut, format(reservation.checkOut, "yyyy-MM-dd"));
    if (villa?.beds24RoomId && derniere) {
      const resultat = await rouvrirDatesBeds24(Number(villa.beds24RoomId), debut, derniere);
      beds24Statut = resultat.statut;
      beds24Detail = resultat.detail;
      if (resultat.statut === "echec") console.error("Échec réouverture calendrier Beds24 après suppression:", resultat.detail);
    } else {
      beds24Detail = "Logement non relié à Beds24 : rien à rouvrir.";
    }
  }

  if (reservation) {
    await journaliser({
      action: "suppression",
      auteur: await auteurConnecte(),
      reservationId,
      villaId: reservation.villaId,
      villaNom: reservation.villaNom,
      resume: resumeSejour(
        reservation.guestName,
        reservation.canal,
        format(reservation.checkIn, "yyyy-MM-dd"),
        format(reservation.checkOut, "yyyy-MM-dd")
      ),
      beds24Statut,
      beds24Detail,
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/calendrier");
  revalidatePath("/journal");
}

// Bouton "Refermer les dates sur Beds24" de la fiche réservation, quand la fermeture faite à la
// création a échoué (ou pour s'assurer à nouveau qu'un blocage est bien en place partout).
export async function refermerDatesBeds24(reservationId: string): Promise<{ statut: Beds24Statut; detail: string }> {
  await auth.protect();
  const db = getDb();
  const [r] = await db
    .select({
      villaId: reservations.villaId,
      villaNom: villas.nom,
      beds24RoomId: villas.beds24RoomId,
      guestName: reservations.guestName,
      canal: reservations.canal,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) throw new Error("Réservation introuvable.");
  if (normaliseCanal(r.canal) === "airbnb") return { statut: "non_concerne", detail: "Réservation Airbnb : déjà bloquée par Airbnb lui-même." };
  if (!r.beds24RoomId) return { statut: "non_concerne", detail: "Logement non relié à Beds24." };

  const debut = format(r.checkIn, "yyyy-MM-dd");
  const fin = format(r.checkOut, "yyyy-MM-dd");
  const derniere = derniereNuit(debut, fin);
  if (!derniere) return { statut: "non_concerne", detail: "Aucune nuit à fermer." };

  const resultat = await fermerDatesBeds24(Number(r.beds24RoomId), debut, derniere);
  await journaliser({
    action: "fermeture_beds24",
    auteur: await auteurConnecte(),
    reservationId,
    villaId: r.villaId,
    villaNom: r.villaNom,
    resume: resumeSejour(r.guestName, r.canal, debut, fin),
    beds24Statut: resultat.statut,
    beds24Detail: resultat.detail,
  });

  revalidatePath(`/reservations/${reservationId}`);
  revalidatePath("/calendrier");
  revalidatePath("/journal");
  return resultat;
}

// Superhote n'exporte pas toujours l'heure exacte dans son flux iCal (ex. réservations
// Booking.com) : l'app retombe alors sur une heure par défaut (14h/11h) qui peut être fausse.
// Cette action permet de corriger l'heure à la main quand le staff connaît l'heure réelle
// (ex. vue directement dans l'app Superhote).
export async function updateReservationTimes(reservationId: string, checkInTime: string, checkOutTime: string) {
  await auth.protect();

  const [hIn, mIn] = checkInTime.split(":").map(Number);
  const [hOut, mOut] = checkOutTime.split(":").map(Number);
  if ([hIn, mIn, hOut, mOut].some((n) => Number.isNaN(n))) {
    throw new Error("Heure invalide.");
  }

  const db = getDb();
  const [current] = await db
    .select({
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      villaId: reservations.villaId,
      villaNom: villas.nom,
      guestName: reservations.guestName,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!current) throw new Error("Réservation introuvable.");

  const newCheckIn = new Date(current.checkIn);
  newCheckIn.setHours(hIn, mIn, 0, 0);
  const newCheckOut = new Date(current.checkOut);
  newCheckOut.setHours(hOut, mOut, 0, 0);

  await db
    .update(reservations)
    .set({ checkIn: newCheckIn, checkOut: newCheckOut, updatedAt: new Date() })
    .where(eq(reservations.id, reservationId));

  // Heures stockées "telles qu'affichées" (heure du Maroc en composants UTC, voir nowInMorocco).
  const hhmm = (d: Date) => `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  await journaliser({
    action: "modification_heures",
    auteur: await auteurConnecte(),
    reservationId,
    villaId: current.villaId,
    villaNom: current.villaNom,
    resume: `${current.guestName} · arrivée ${hhmm(new Date(current.checkIn))} → ${hhmm(newCheckIn)}, départ ${hhmm(new Date(current.checkOut))} → ${hhmm(newCheckOut)}`,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
}

// Confirme que le check-in/check-out a effectivement été fait sur place (distinct de l'heure
// prévue) : garde une trace de qui l'a validé et quand.
export async function validateReservationEvent(reservationId: string, kind: "in" | "out") {
  await auth.protect();
  const user = await currentUser();
  const validePar = user?.fullName ?? user?.username ?? "Équipe";

  const db = getDb();
  await db
    .update(reservations)
    .set(
      kind === "in"
        ? { checkinValideAt: nowInMorocco(), checkinValidePar: validePar }
        : { checkoutValideAt: nowInMorocco(), checkoutValidePar: validePar }
    )
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({
    categorie: "reservation",
    action: kind === "in" ? "checkin_valide" : "checkout_valide",
    libelle: kind === "in" ? "Check-in validé" : "Check-out validé",
    resume: info.sejour,
    ...info,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
}

export async function unvalidateReservationEvent(reservationId: string, kind: "in" | "out") {
  await auth.protect();
  const db = getDb();
  await db
    .update(reservations)
    .set(
      kind === "in"
        ? { checkinValideAt: null, checkinValidePar: null }
        : { checkoutValideAt: null, checkoutValidePar: null }
    )
    .where(eq(reservations.id, reservationId));

  const info = await infoResaJournal(reservationId);
  await tracer({
    categorie: "reservation",
    action: kind === "in" ? "checkin_devalide" : "checkout_devalide",
    libelle: kind === "in" ? "Validation du check-in annulée" : "Validation du check-out annulée",
    resume: info.sejour,
    ...info,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
}

function sameCalendarDay(a: Date, b: Date) {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
}

// L'iCal Superhote ne transmet pas les prix/paiements (limitation du format). Superhote propose
// en revanche un export CSV (Calendriers → Actions → Exporter les réservations) qui les contient :
// on rapproche chaque ligne à une réservation existante par villa + dates de séjour, et on remplit
// loyerTotal/montantPaye automatiquement, plutôt que de les ressaisir une par une à la main.
export async function importSuperhoteCsv(csvText: string) {
  await auth.protect();

  const rows = parseSuperhoteCsv(csvText);
  if (rows.length === 0) throw new Error("Fichier vide ou illisible.");

  const db = getDb();
  const allVillas = await db.select({ id: villas.id, nom: villas.nom }).from(villas);
  const allReservations = await db.select().from(reservations);

  let matched = 0;
  const unmatched: string[] = [];

  for (const row of rows) {
    const rentalRaw = (row["rental"] ?? "").toLowerCase();
    const villa = allVillas
      .filter((v) => v.nom && rentalRaw.startsWith(v.nom.toLowerCase()))
      .sort((a, b) => b.nom.length - a.nom.length)[0];

    const guestLabel = `${row["guest first name"] ?? ""} ${row["guest last name"] ?? ""}`.trim();
    const checkinRaw = row["checkin"];
    const checkoutRaw = row["checkout"];

    if (!villa || !checkinRaw || !checkoutRaw) {
      unmatched.push(`${guestLabel} (${checkinRaw || "date inconnue"})`);
      continue;
    }

    const checkin = new Date(checkinRaw + "T00:00:00Z");
    const checkout = new Date(checkoutRaw + "T00:00:00Z");
    const reservation = allReservations.find(
      (r) => r.villaId === villa.id && sameCalendarDay(new Date(r.checkIn), checkin) && sameCalendarDay(new Date(r.checkOut), checkout)
    );

    if (!reservation) {
      unmatched.push(`${guestLabel} (${checkinRaw})`);
      continue;
    }

    const totalPrice = row["total price"] ? Number(row["total price"]) : null;
    const totalPayments = row["total payments"] ? Number(row["total payments"]) : null;
    const newStatus = row["status"] === "Cancelled" ? "annulee" : reservation.status;

    await db
      .update(reservations)
      .set({
        loyerTotal: totalPrice !== null && !Number.isNaN(totalPrice) ? totalPrice.toFixed(2) : reservation.loyerTotal,
        montantPaye: totalPayments !== null && !Number.isNaN(totalPayments) ? totalPayments.toFixed(2) : reservation.montantPaye,
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(reservations.id, reservation.id));

    matched++;
  }

  await tracer({
    categorie: "reservation",
    action: "import_csv_superhote",
    libelle: "Import CSV Superhote",
    resume: `${matched} réservation(s) mise(s) à jour, ${unmatched.length} sans correspondance`,
  });

  revalidatePath("/dashboard");
  revalidatePath("/villas");

  return { matched, unmatchedCount: unmatched.length, unmatched: unmatched.slice(0, 10) };
}
