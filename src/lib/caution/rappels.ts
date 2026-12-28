import { and, gte, lt, ne, sql } from "drizzle-orm";
import { Resend } from "resend";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { APP_ORIGIN } from "@/lib/app-origin";
import { beds24GetMessages, beds24SendMessage } from "@/lib/beds24/client";
import { detecterLangue } from "@/lib/langue-voyageur";
import { langueEnvoiDepuisDetection, type LangueEnvoi } from "@/lib/langues-envoi";
import { tracer } from "@/lib/journal";
import { nowInMorocco } from "@/lib/now";
import { estSejourProprietaire } from "@/lib/conditions-sejour";
import { notifierKamelTelegram } from "@/lib/telegram";
import { formatEuros } from "./regles";
import { canalDuRappel, joursAvant, palierDu, PALIERS, type Palier } from "./rappels-regles";
import { messageRappel } from "./rappels-textes";
import { AUTEUR_CAUTION_STRIPE, etatPageCaution } from "./service";

// Interrupteur CAUTION_RAPPELS_ACTIFS : "booking" (Booking seul), "1" (tous), sinon éteint.
export const rappelsActifs = (): ("booking" | "direct")[] => {
  const v = (process.env.CAUTION_RAPPELS_ACTIFS ?? "").trim();
  return v === "1" ? ["booking", "direct"] : v === "booking" ? ["booking"] : [];
};

const EXPEDITEUR = () => process.env.CAUTION_EMAIL_FROM || "Superhosts <reservation@superhosts.ma>";

let tablePrete: Promise<unknown> | null = null;
function assurerTable() {
  tablePrete ??= getDb()
    .execute(sql`
      CREATE TABLE IF NOT EXISTS caution_rappels (
        reservation_id uuid NOT NULL,
        palier integer NOT NULL,
        canal text NOT NULL,
        destinataire text,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (reservation_id, palier)
      )`)
    .catch((err) => {
      tablePrete = null;
      throw err;
    });
  return tablePrete;
}

const lignes = <T>(r: unknown): T[] => ((r as { rows?: T[] }).rows ?? (Array.isArray(r) ? (r as T[]) : []));

export async function rappelsEnvoyes(reservationId: string): Promise<{ palier: number; le: Date }[]> {
  await assurerTable();
  const r = await getDb().execute(sql`SELECT palier, created_at FROM caution_rappels WHERE reservation_id = ${reservationId} ORDER BY created_at`);
  return lignes<{ palier: number; created_at: string }>(r).map((l) => ({ palier: l.palier, le: new Date(l.created_at) }));
}

async function langueDe(canal: "booking" | "direct", beds24BookingId: string, telephone: string | null): Promise<LangueEnvoi> {
  if (canal === "booking") {
    const messages = await beds24GetMessages(Number(beds24BookingId)).catch(() => []);
    const detectee = detecterLangue(messages.filter((m) => m.source === "guest").map((m) => m.message));
    if (detectee) return langueEnvoiDepuisDetection(detectee.langue);
  }
  // Rien d'écrit par le voyageur : le pays du numéro, français à défaut.
  const t = (telephone ?? "").replace(/[\s.-]/g, "");
  // Numéro international (avec ou sans « + ») hors pays francophones : anglais.
  return /^\+?(?!0|33|212|32|41)\d{9,}$/.test(t) ? "en" : "fr";
}

export type Rappel = {
  reservationId: string;
  client: string;
  villa: string;
  arrivee: string;
  palier: Palier;
  canal: "booking" | "direct";
  destinataire: string | null;
  langue: LangueEnvoi;
  sujet: string;
  texte: string;
  blocage: string | null; // raison pour laquelle ce rappel ne peut pas partir
};

// Qui doit recevoir un rappel aujourd'hui, avec le message exact. N'envoie rien.
export async function rappelsDuJour(): Promise<Rappel[]> {
  await assurerTable();
  const aujourdhui = nowInMorocco().toISOString().slice(0, 10);
  const debut = new Date(`${aujourdhui}T00:00:00Z`);
  const fin = new Date(debut.getTime() + (PALIERS[0] + 1) * 86_400_000);
  const resas = await getDb()
    .select({ id: reservations.id, guestName: reservations.guestName, guestEmail: reservations.guestEmail, guestPhone: reservations.guestPhone, checkIn: reservations.checkIn, canal: reservations.canal, beds24BookingId: reservations.beds24BookingId, cautionPayee: reservations.cautionPayee })
    .from(reservations)
    .where(and(gte(reservations.checkIn, debut), lt(reservations.checkIn, fin), ne(reservations.status, "annulee")));

  const resultat: Rappel[] = [];
  for (const r of resas) {
    const canal = canalDuRappel(r.canal);
    if (!canal || r.cautionPayee || estSejourProprietaire(r.guestName) || /^(blocage|date bloqu|not available|blocked|indisponible)/i.test(r.guestName.trim())) continue;
    const arrivee = r.checkIn.toISOString().slice(0, 10);
    const palier = palierDu(joursAvant(aujourdhui, arrivee), (await rappelsEnvoyes(r.id)).map((e) => e.palier));
    if (palier === null) continue;
    const base = { reservationId: r.id, client: r.guestName, arrivee, palier, canal };
    if (!r.beds24BookingId) {
      resultat.push({ ...base, villa: "", destinataire: null, langue: "fr", sujet: "", texte: "", blocage: "Pas de numéro Beds24 : pas de lien de caution" });
      continue;
    }
    const etat = await etatPageCaution(r.beds24BookingId);
    if (etat.type !== "a_faire") continue;
    const langue = await langueDe(canal, r.beds24BookingId, r.guestPhone);
    const { sujet, texte } = messageRappel(langue, palier, {
      prenom: etat.ctx.prenom,
      villa: etat.ctx.villaNom,
      date: new Intl.DateTimeFormat(langue, { day: "numeric", month: "long", timeZone: "UTC" }).format(r.checkIn),
      montant: formatEuros(etat.ctx.montantCentimes),
      url: `${APP_ORIGIN}/caution/${r.beds24BookingId}${langue === "fr" ? "" : `?lang=${langue}`}`,
    });
    const email = r.guestEmail?.trim() || null;
    resultat.push({ ...base, villa: etat.ctx.villaNom, destinataire: canal === "booking" ? r.beds24BookingId : email, langue, sujet, texte, blocage: canal === "direct" && !email ? "Pas d'e-mail : à contacter à la main" : null });
  }
  return resultat;
}

async function envoyer(r: Rappel): Promise<void> {
  if (r.canal === "booking") return beds24SendMessage(Number(r.destinataire), r.texte);
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY absente");
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: EXPEDITEUR(),
    to: r.destinataire!,
    replyTo: process.env.CAUTION_EMAIL_REPONSE || undefined,
    subject: r.sujet,
    text: r.texte,
  });
  if (error) throw new Error(error.message);
}

export async function envoyerRappels(): Promise<{ envoyes: number; echecs: number; bloques: number }> {
  const bilan = { envoyes: 0, echecs: 0, bloques: 0 };
  const canaux = rappelsActifs();
  if (canaux.length === 0) return bilan;
  const erreurs: string[] = [];
  for (const r of await rappelsDuJour()) {
    if (!canaux.includes(r.canal)) continue;
    if (r.blocage) {
      bilan.bloques += 1;
      continue;
    }
    // La ligne est posée avant l'envoi : deux passages simultanés n'envoient qu'une fois.
    const pose = await getDb().execute(sql`
      INSERT INTO caution_rappels (reservation_id, palier, canal, destinataire)
      VALUES (${r.reservationId}, ${r.palier}, ${r.canal}, ${r.destinataire})
      ON CONFLICT DO NOTHING RETURNING palier`);
    if (lignes(pose).length === 0) continue;
    try {
      await envoyer(r);
      bilan.envoyes += 1;
      await tracer({ categorie: "reservation", action: "caution_rappel", libelle: "Rappel de caution envoyé", resume: `${r.palier ? `J-${r.palier}` : "Jour J"} · ${r.canal === "booking" ? "messagerie Booking" : r.destinataire}`, reservationId: r.reservationId, auteur: AUTEUR_CAUTION_STRIPE });
    } catch (err) {
      await getDb().execute(sql`DELETE FROM caution_rappels WHERE reservation_id = ${r.reservationId} AND palier = ${r.palier}`);
      bilan.echecs += 1;
      erreurs.push(`${r.client} (${r.canal}) : ${err instanceof Error ? err.message : "erreur inconnue"}`);
    }
  }
  if (erreurs.length) await notifierKamelTelegram(`⚠️ Rappels de caution non envoyés :\n${erreurs.join("\n")}`);
  return bilan;
}

// Essai depuis le navigateur : le vrai message, pour la prochaine caution à faire, vers une seule
// adresse interne. Rien n'est noté dans caution_rappels : le client ne perd aucun rappel.
// Tant qu'aucun domaine n'est vérifié, Resend ne livre qu'à l'adresse de son propre compte.
export async function envoyerEssai(): Promise<string> {
  if (!process.env.RESEND_API_KEY) return "Échec : RESEND_API_KEY absente.";
  const destinataire = process.env.CAUTION_EMAIL_ESSAI || "tmshparis@gmail.com";
  const debut = new Date(`${nowInMorocco().toISOString().slice(0, 10)}T00:00:00Z`);
  const resas = await getDb()
    .select({ guestName: reservations.guestName, checkIn: reservations.checkIn, canal: reservations.canal, beds24BookingId: reservations.beds24BookingId })
    .from(reservations)
    .where(and(gte(reservations.checkIn, debut), ne(reservations.status, "annulee")))
    .orderBy(reservations.checkIn);

  for (const r of resas) {
    if (!r.beds24BookingId || !canalDuRappel(r.canal) || estSejourProprietaire(r.guestName)) continue;
    const etat = await etatPageCaution(r.beds24BookingId);
    if (etat.type !== "a_faire") continue;
    const { sujet, texte } = messageRappel("fr", 3, {
      prenom: etat.ctx.prenom,
      villa: etat.ctx.villaNom,
      date: new Intl.DateTimeFormat("fr", { day: "numeric", month: "long", timeZone: "UTC" }).format(r.checkIn),
      montant: formatEuros(etat.ctx.montantCentimes),
      url: `${APP_ORIGIN}/caution/${r.beds24BookingId}`,
    });
    const { data, error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: process.env.CAUTION_EMAIL_FROM || "Superhosts <onboarding@resend.dev>",
      to: destinataire,
      subject: `[Essai] ${sujet}`,
      text: texte,
    });
    if (error) return `Échec de l'envoi vers ${destinataire} : ${error.message}`;
    return `E-mail d'essai accepté par Resend pour ${destinataire} (n° ${data?.id}).\nRegardez la boîte de réception et les indésirables. Aucun client n'a rien reçu.\n\nObjet : [Essai] ${sujet}\n\n${texte}`;
  }
  return "Aucune caution à faire pour l'instant : rien à envoyer.";
}
