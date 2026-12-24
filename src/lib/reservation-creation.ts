import { notifierReservation } from "@/lib/notifications-evenements";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { format, subDays } from "date-fns";
import { getDb } from "@/db";
import { randomBytes } from "node:crypto";
import { reservations, villas } from "@/db/schema";
import { reservationRecaps } from "@/db/schema-recaps";
import { conflitsSejour } from "@/lib/disponibilite";
import { toTitleCase } from "@/lib/utils";
import { initiateMenageRequest } from "@/lib/whatsapp-agent/staff";
import { fermerDatesBeds24 } from "@/lib/beds24/fermeture";
import { sejourEntierementPasse, sejourEstTermine } from "@/lib/reservation-passee";
import { normaliseCanal } from "@/lib/canal";
import { notifierKamelTelegram } from "@/lib/telegram";
import { journaliser, type Auteur, type Beds24Statut } from "@/lib/journal";

// Création d'une réservation saisie dans l'app (garde-fou de disponibilité, fermeture des dates sur
// Beds24 donc Airbnb / Booking.com, ménage, journal, notifications). Sortie de actions/reservations.ts
// le 2026-12-24 pour servir aussi au paiement en ligne du site des hébergements, où personne n'est
// connecté. Ce fichier n'est PAS « use server » : rien ici n'est appelable depuis un navigateur, et
// chaque appelant fait son propre contrôle (équipe connectée, ou paiement Stripe vérifié).

export function resumeSejour(guestName: string, canal: string | null, checkIn: string, checkOut: string): string {
  const jjmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  return `${guestName}${canal ? ` · ${canal}` : ""} · du ${jjmm(checkIn)} au ${jjmm(checkOut)}`;
}

// Beds24 (inventory/rooms/calendar) : "to" est la DERNIÈRE NUIT incluse, pas le jour du départ.
// Bloquer jusqu'au jour du départ fermait à tort la nuit du départ (ex. résa Kawtar sur AZUR du
// 15 au 17/10/2026 : la nuit du 17 était fermée sur Airbnb). Renvoie null pour 0 nuit.
export function derniereNuit(checkIn: string, checkOut: string): string | null {
  const debut = checkIn.slice(0, 10);
  const fin = format(subDays(new Date(`${checkOut.slice(0, 10)}T12:00:00`), 1), "yyyy-MM-dd");
  return fin < debut ? null : fin;
}

export async function creerReservation(formData: FormData, ctx: { auteur: Auteur; saufUserId?: string | null }) {

  const villaId = String(formData.get("villaId") ?? "");
  const guestName = toTitleCase(String(formData.get("guestName") ?? "").trim());
  const guestPhone = String(formData.get("guestPhone") ?? "").trim();
  const guestEmail = String(formData.get("guestEmail") ?? "").trim();
  const checkIn = String(formData.get("checkIn") ?? "");
  const checkOut = String(formData.get("checkOut") ?? "");
  const nbAdultes = Number(formData.get("nbAdultes") ?? 0) || null;
  const nbEnfants = Number(formData.get("nbEnfants") ?? 0) || null;
  const guestsCount = (nbAdultes ?? 0) + (nbEnfants ?? 0) || null;
  const notes = String(formData.get("notes") ?? "").trim();
  // Plateforme d'origine (logos Airbnb/Booking/Direct côté wizard, voir platform-badge.tsx) et
  // prix — optionnels : Kamel, 2026-09-14, l'assistant de création manuelle ne doit pas forcer
  // à tout remplir d'un coup, ces infos peuvent être complétées après coup.
  // Type : "client" (défaut) ou blocage sans tarif / famille (ménage seulement) — voir l'assistant.
  const typeReservation = String(formData.get("typeReservation") ?? "client");
  const LIBELLES_TYPE: Record<string, string> = {
    proprietaire: "Blocage · Propriétaire",
    travaux: "Blocage · Travaux",
    autre: "Blocage · Autre",
    famille: "Famille",
  };
  const estBlocage = typeReservation === "proprietaire" || typeReservation === "travaux" || typeReservation === "autre";
  const estClientPayant = !LIBELLES_TYPE[typeReservation];
  const canal = LIBELLES_TYPE[typeReservation] ?? String(formData.get("canal") ?? "").trim();
  const loyerTotalRaw = estClientPayant ? String(formData.get("loyerTotal") ?? "").trim() : "";
  const devisePaiement = String(formData.get("devisePaiement") ?? "").trim();
  const moyenPaiement = String(formData.get("moyenPaiement") ?? "").trim();
  const cautionRaw = estClientPayant ? String(formData.get("caution") ?? "").trim() : "";
  const fraisMenageRaw = String(formData.get("fraisMenage") ?? "").trim();

  if (!villaId || !guestName || !checkIn || !checkOut) {
    throw new Error("Villa, nom du client, arrivée et départ sont obligatoires.");
  }

  // Saisie a posteriori d'un séjour déjà terminé (case "Réservation passée" de l'assistant). Le
  // contrôle est refait ici, pas seulement dans l'interface : l'option n'est acceptée que pour un
  // séjour terminé, et un séjour entièrement passé est refusé sans elle.
  const reservationPassee = String(formData.get("reservationPassee") ?? "") === "1";
  if (reservationPassee && !sejourEstTermine(checkOut)) {
    throw new Error("L'option « réservation passée » est réservée aux séjours déjà terminés (départ aujourd'hui ou avant).");
  }
  if (!reservationPassee && sejourEntierementPasse(checkOut)) {
    throw new Error("Ce séjour est entièrement dans le passé : coche « Réservation passée (saisie a posteriori) ».");
  }

  // Garde-fou serveur : jamais de réservation directe sur des nuits déjà prises (réservations de
  // l'app, calendrier Beds24 en direct, PriceLabs). Kamel, 2026-10-14 : "si on choisit une date et
  // que c'est pas dispo ça sera impossible à réserver".
  if (new Date(checkOut) <= new Date(checkIn)) {
    throw new Error("Le départ doit être après l'arrivée.");
  }
  // Passé : seul le chevauchement avec une réservation existante du logement est contrôlé
  // (PriceLabs et Beds24 en direct ne disent rien d'utile sur des nuits écoulées).
  const { conflits } = await conflitsSejour(villaId, checkIn, checkOut, { seulementReservations: reservationPassee });
  if (conflits.length > 0) {
    const liste = conflits.slice(0, 4).map((n) => `${n.slice(8, 10)}/${n.slice(5, 7)}`).join(", ");
    throw new Error(`Ces dates ne sont plus disponibles (${liste}${conflits.length > 4 ? "…" : ""}). Choisis d'autres dates.`);
  }

  const db = getDb();
  const [reservation] = await db
    .insert(reservations)
    .values({
      villaId,
      guestName,
      guestPhone: guestPhone || null,
      guestEmail: guestEmail || null,
      checkIn: new Date(checkIn),
      checkOut: new Date(checkOut),
      guestsCount,
      nbAdultes,
      nbEnfants,
      notes: notes || null,
      source: "manuel",
      canal: canal || "Direct",
      status: "confirmee",
      loyerTotal: loyerTotalRaw || null,
      devisePaiement: devisePaiement || "EUR",
      moyenPaiement: moyenPaiement || null,
      caution: cautionRaw || null,
      fraisMenage: fraisMenageRaw || null,
    })
    .returning({ id: reservations.id });

  // Sollicitation automatique d'une femme de ménage pour le nettoyage de fin de séjour — ne
  // doit jamais faire échouer la création de la réservation elle-même si ça plante.
  const [villa] = await db.select({ nom: villas.nom, numero: villas.numero, beds24RoomId: villas.beds24RoomId }).from(villas).where(eq(villas.id, villaId)).limit(1);
  try {
    // Pas de ménage de départ à solliciter pour un simple blocage (propriétaire, travaux...).
    if (villa && !estBlocage && !reservationPassee) await initiateMenageRequest(reservation.id, villa.nom, villa.numero, checkOut.slice(0, 10));
  } catch (err) {
    console.error("Échec initiation demande ménage:", err);
  }

  // Bloque le calendrier Beds24 (répercuté vers Airbnb/Booking.com si la villa y est connectée)
  // — Kamel, 2026-09-15 : "pourquoi Superhote ça bloque le calendrier direct et nous non ?". Une
  // résa "Direct" créée à la main dans l'app n'existe nulle part ailleurs : sans ce blocage, rien
  // n'empêche une double réservation sur les autres canaux. Jamais pour Airbnb/Booking.com saisis
  // à la main : cette résa-là existe déjà côté Beds24 (remontée par runBeds24Sync).
  //
  // Volontairement un blocage de calendrier (numAvail), PAS une vraie réservation Beds24
  // (beds24WriteBookings) : créer un objet "réservation confirmée" puis l'annuler plus tard (à la
  // suppression) déclenche le verrou anti-abus d'Airbnb, qui bloque définitivement les dates
  // d'une réservation annulée côté hôte — vérifié en pratique à deux reprises le 2026-09-14/15.
  // Un blocage de calendrier est un geste hôte normal (fermer/rouvrir des dates), sans
  // réservation associée, donc réversible sans aucun risque.
  //
  // Bloque pour toute résa saisie à la main SAUF Airbnb : depuis la bascule du 12/10/2026,
  // Airbnb passe par Beds24, la résa y existe déjà. Booking.com est bloqué aussi : pendant la
  // bascule (et pour les villas encore gérées par SuperHote), une résa Booking saisie à la main
  // n'existe pas dans Beds24 et Airbnb restait ouvert (villa AZUR, 13/10/2026).
  //
  // Le résultat (fermeture relue et vérifiée dans Beds24) est renvoyé à l'assistant, qui affiche
  // une alerte en cas d'échec, et gardé dans le journal (fiche réservation, calendrier, /journal).
  let beds24Statut: Beds24Statut = "non_concerne";
  let beds24Detail = "";
  const derniere = derniereNuit(checkIn, checkOut);
  if (reservationPassee) {
    // Rien à fermer ni à pousser pour des nuits écoulées (calendriers Beds24 / PriceLabs).
    beds24Detail = "Réservation passée saisie a posteriori : rien envoyé à Beds24.";
  } else if (normaliseCanal(canal || "Direct") === "airbnb") {
    beds24Detail = "Réservation Airbnb : déjà présente dans Beds24, rien à fermer.";
  } else if (!villa?.beds24RoomId) {
    beds24Detail = "Logement non relié à Beds24 : dates non fermées sur Airbnb/Booking.com.";
  } else if (!derniere) {
    beds24Detail = "Aucune nuit à fermer.";
  } else {
    const resultat = await fermerDatesBeds24(Number(villa.beds24RoomId), checkIn.slice(0, 10), derniere);
    beds24Statut = resultat.statut;
    beds24Detail = resultat.detail;
    if (resultat.statut === "echec") console.error("Échec blocage calendrier Beds24:", resultat.detail);
  }

  await journaliser({
    action: "creation",
    auteur: ctx.auteur,
    reservationId: reservation.id,
    villaId,
    villaNom: villa?.nom ?? null,
    resume: `${resumeSejour(guestName, canal || "Direct", checkIn, checkOut)}${reservationPassee ? " (saisie a posteriori)" : ""}`,
    beds24Statut,
    beds24Detail,
  });

  // Prévient Kamel sur Telegram d'une réservation saisie dans l'app (pas pour un blocage
  // propriétaire/travaux, ni pour une réservation passée saisie après coup) — les réservations des
  // plateformes passent par la synchro.
  if (!estBlocage && !reservationPassee) {
    const auteur = ctx.auteur;
    await notifierKamelTelegram(
      `Nouvelle réservation saisie dans l'app : ${villa?.nom ?? "villa"} - ${resumeSejour(guestName, canal || "Direct", checkIn, checkOut)}${auteur.nom ? ` (par ${auteur.nom})` : ""}`
    );
  }

  // Récapitulatif partageable (prix PriceLabs, promo, avance, remarque interne) + jeton du lien
  // public /s/[token] — jamais bloquant pour la création elle-même.
  let token: string | null = null;
  if (!estBlocage) {
  try {
    const num = (key: string) => {
      const raw = String(formData.get(key) ?? "").trim().replace(",", ".");
      const n = Number(raw);
      return raw !== "" && Number.isFinite(n) ? n.toFixed(2) : null;
    };
    const promoTypeRaw = String(formData.get("promoType") ?? "");
    const promoType = promoTypeRaw === "pourcentage" || promoTypeRaw === "montant" ? promoTypeRaw : null;
    const modeRaw = String(formData.get("modeReglement") ?? "");
    token = randomBytes(16).toString("hex");
    await db.insert(reservationRecaps).values({
      reservationId: reservation.id,
      token,
      devise: devisePaiement || "EUR",
      prixPricelabs: num("prixPricelabs"),
      promoType: promoType && num("promoValeur") ? promoType : null,
      promoValeur: promoType ? num("promoValeur") : null,
      totalFinal: loyerTotalRaw ? num("loyerTotal") : null,
      avanceVersee: num("avanceVersee"),
      modeReglement: modeRaw === "sur_place" || modeRaw === "virement" ? modeRaw : null,
      remarqueInterne: String(formData.get("remarqueInterne") ?? "").trim() || null,
    });
  } catch (err) {
    console.error("Échec création du récapitulatif de réservation:", err);
    token = null;
  }
  }

  // Notification de l'app pour le reste de l'équipe (pas pour celui qui vient de la saisir).
  await notifierReservation(reservation.id, "nouvelle", { sauf: ctx.saufUserId ?? null });

  revalidatePath("/dashboard");
  revalidatePath("/villas");
  revalidatePath("/calendrier");
  revalidatePath("/journal");

  return { id: reservation.id, token, beds24Statut, beds24Detail };
}
