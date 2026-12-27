import { headers } from "next/headers";
import { after } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, gte, inArray, isNotNull, lte, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { contratsLocation, gendarmerieForms, reservations } from "@/db/schema";
import { consultationsLien } from "@/db/schema-consultations";
import { appareilLisible } from "@/lib/journal";

// Preuve d'ouverture des liens voyageur (voir schema-consultations.ts). Comme le journal, écrire
// ici ne doit JAMAIS faire échouer la page du voyageur : toutes les erreurs sont avalées et
// seulement tracées dans les logs Vercel.

export type CibleLien = "sejour" | (string & {});

export type Visite = {
  id: string;
  cible: string;
  ip: string;
  pays: string | null;
  ville: string | null;
  region: string | null;
  appareil: string | null;
  robot: boolean;
  vues: number;
  premiereVue: string; // ISO (instant réel, UTC)
  derniereVue: string;
};

export type PreuveOuverture = {
  // Vrais clics du voyageur (aperçus automatiques exclus).
  ouvert: boolean;
  premiereOuverture: string | null;
  derniereOuverture: string | null;
  nbOuvertures: number;
  visites: Visite[]; // plus récentes d'abord, aperçus automatiques compris (marqués robot)
};

let tablePrete: Promise<void> | null = null;

// Création de la table à la volée (une fois par instance) : pas de migration drizzle-kit à lancer
// à la main sur Neon. Une seule instruction par requête (API HTTP de Neon).
export function assurerTableConsultations(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS consultations_lien (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL,
          cible text NOT NULL,
          ip text NOT NULL DEFAULT '?',
          pays text,
          pays_code text,
          ville text,
          region text,
          appareil text,
          user_agent text,
          robot boolean NOT NULL DEFAULT false,
          creneau text NOT NULL,
          vues integer NOT NULL DEFAULT 1,
          premiere_vue timestamptz NOT NULL DEFAULT now(),
          derniere_vue timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(
        sql`CREATE UNIQUE INDEX IF NOT EXISTS consultations_lien_visite_idx ON consultations_lien (reservation_id, cible, ip, creneau)`
      );
      await db.execute(sql`CREATE INDEX IF NOT EXISTS consultations_lien_reservation_idx ON consultations_lien (reservation_id)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS consultations_lien_vue_idx ON consultations_lien (derniere_vue)`);
    })().catch((err) => {
      tablePrete = null; // on retentera au prochain appel
      throw err;
    });
  }
  return tablePrete;
}

// Aperçus automatiques : WhatsApp, Facebook, Gmail, Telegram... récupèrent l'URL pour afficher une
// vignette dès que le lien est collé dans la conversation. Ce n'est PAS le voyageur qui clique :
// sans ce filtre, toute réservation paraîtrait "ouverte" à la seconde où l'équipe envoie le lien.
// (« Instagram » n'est pas listé : c'est le navigateur interne de l'app, donc un vrai visiteur.)
const ROBOTS = /WhatsApp|facebookexternalhit|facebookcatalog|Twitterbot|TelegramBot|Slackbot|Discordbot|LinkedInBot|SkypeUriPreview|Googlebot|GoogleOther|Google-Read-Aloud|Google-InspectionTool|bingbot|YandexBot|DuckDuckBot|Applebot|Pinterest|redditbot|vkShare|Embedly|Iframely|Snapchat|preview|bot\b|crawler|spider|HeadlessChrome|curl\/|wget|python-requests|Go-http-client|axios|node-fetch|okhttp/i;

function nomDuPays(code: string | null): string | null {
  if (!code) return null;
  try {
    return new Intl.DisplayNames(["fr"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

// Les en-têtes de ville/région Vercel sont encodés (ex. "Saint%20Ouen").
function decode(valeur: string | null): string | null {
  if (!valeur) return null;
  try {
    const v = decodeURIComponent(valeur).trim();
    return v.length > 0 ? v : null;
  } catch {
    return valeur;
  }
}

export type OrigineVisite = {
  ip: string;
  paysCode: string | null;
  pays: string | null;
  ville: string | null;
  region: string | null;
  appareil: string | null;
  userAgent: string | null;
  robot: boolean;
};

// D'où vient la requête : IP et géolocalisation posées par Vercel (x-vercel-ip-*), appareil
// lisible. À appeler PENDANT le rendu : dans un composant serveur, les en-têtes ne sont plus
// lisibles depuis after().
export async function origineVisite(): Promise<OrigineVisite> {
  try {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "?";
    const ua = h.get("user-agent");
    const paysCode = h.get("x-vercel-ip-country")?.trim() || null;
    return {
      ip,
      paysCode,
      pays: nomDuPays(paysCode),
      ville: decode(h.get("x-vercel-ip-city")),
      region: decode(h.get("x-vercel-ip-country-region")),
      appareil: ua ? appareilLisible(ua) : null,
      userAgent: ua ? ua.slice(0, 500) : null,
      robot: !ua || ROBOTS.test(ua),
    };
  } catch {
    return { ip: "?", paysCode: null, pays: null, ville: null, region: null, appareil: null, userAgent: null, robot: false };
  }
}

// Créneau horaire marocain "AAAA-MM-JJTHH" : les rechargements d'une même visite tombent sur la
// même ligne (compteur `vues`) au lieu de créer une ligne par rafraîchissement.
function creneauMaroc(d = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Casablanca",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const heure = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${heure}`;
}

async function ecrireConsultation(reservationId: string, cible: CibleLien, o: OrigineVisite): Promise<void> {
  try {
    await assurerTableConsultations();
    await getDb()
      .insert(consultationsLien)
      .values({
        reservationId,
        cible,
        ip: o.ip,
        pays: o.pays,
        paysCode: o.paysCode,
        ville: o.ville,
        region: o.region,
        appareil: o.appareil,
        userAgent: o.userAgent,
        robot: o.robot,
        creneau: creneauMaroc(),
      })
      .onConflictDoUpdate({
        target: [consultationsLien.reservationId, consultationsLien.cible, consultationsLien.ip, consultationsLien.creneau],
        set: { vues: sql`${consultationsLien.vues} + 1`, derniereVue: new Date() },
      });
  } catch (err) {
    console.error("Échec enregistrement consultation du lien:", err);
  }
}

// L'équipe connectée au back-office qui ouvre un lien voyageur pour vérifier (clic depuis la
// conversation Airbnb, aperçu depuis la fiche) n'est pas le voyageur : sans ce filtre, sa visite
// passait pour une ouverture du client (Kamel, 2026-12-24, espace de Saida « ouvert » depuis un
// Mac à Marrakech alors qu'elle n'avait que son iPhone). Même règle que noterEvenementSejour.
export async function estEquipeConnectee(): Promise<boolean> {
  try {
    const { userId } = await auth();
    return Boolean(userId);
  } catch {
    return false;
  }
}

// À appeler depuis la page ouverte par le voyageur. Lit les en-têtes tout de suite (obligatoire
// dans un composant serveur) puis écrit APRÈS la réponse : la page du voyageur n'attend pas.
export async function tracerOuvertureLien(reservationId: string, cible: CibleLien = "sejour"): Promise<void> {
  const [origine, equipe] = await Promise.all([origineVisite(), estEquipeConnectee()]);
  if (equipe) return;
  after(() => ecrireConsultation(reservationId, cible, origine));
}

// État de l'espace voyageur pour les cartes de réservation : « ouvert le… » (première vraie
// ouverture, heure marocaine, déjà formatée côté serveur) ou jamais ouvert (ouvertLe à null).
export type EtatEspaceVoyageur = { ouvertLe: string | null };

export function etatEspaceVoyageur(preuve: PreuveOuverture | undefined | null): EtatEspaceVoyageur {
  if (!preuve?.ouvert || !preuve.premiereOuverture) return { ouvertLe: null };
  const d = new Date(preuve.premiereOuverture);
  const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Casablanca", day: "numeric", month: "short" }).format(d);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit" }).format(d);
  return { ouvertLe: `${jour} à ${heure}` };
}

function versVisite(l: typeof consultationsLien.$inferSelect): Visite {
  return {
    id: l.id,
    cible: l.cible,
    ip: l.ip,
    pays: l.pays,
    ville: l.ville,
    region: l.region,
    appareil: l.appareil,
    robot: l.robot,
    vues: l.vues,
    premiereVue: l.premiereVue.toISOString(),
    derniereVue: l.derniereVue.toISOString(),
  };
}

function resume(visites: Visite[]): PreuveOuverture {
  const vraies = visites.filter((v) => !v.robot);
  const instants = vraies.map((v) => Date.parse(v.premiereVue));
  const derniers = vraies.map((v) => Date.parse(v.derniereVue));
  return {
    ouvert: vraies.length > 0,
    premiereOuverture: instants.length ? new Date(Math.min(...instants)).toISOString() : null,
    derniereOuverture: derniers.length ? new Date(Math.max(...derniers)).toISOString() : null,
    nbOuvertures: vraies.reduce((s, v) => s + v.vues, 0),
    visites,
  };
}

// Preuve d'ouverture d'une réservation (fiche réservation côté équipe).
export async function preuveOuverture(reservationId: string, cible: CibleLien = "sejour"): Promise<PreuveOuverture> {
  try {
    await assurerTableConsultations();
    const lignes = await getDb()
      .select()
      .from(consultationsLien)
      .where(and(eq(consultationsLien.reservationId, reservationId), eq(consultationsLien.cible, cible)))
      .orderBy(desc(consultationsLien.derniereVue))
      .limit(50);
    return resume(lignes.map(versVisite));
  } catch (err) {
    console.error("Lecture des consultations du lien impossible:", err);
    return { ouvert: false, premiereOuverture: null, derniereOuverture: null, nbOuvertures: 0, visites: [] };
  }
}

// Pour plusieurs réservations à la fois (listes, tableau de bord).
export async function preuvesOuverture(reservationIds: string[], cible: CibleLien = "sejour"): Promise<Map<string, PreuveOuverture>> {
  const parId = new Map<string, PreuveOuverture>();
  if (reservationIds.length === 0) return parId;
  try {
    await assurerTableConsultations();
    const lignes = await getDb()
      .select()
      .from(consultationsLien)
      .where(and(inArray(consultationsLien.reservationId, reservationIds), eq(consultationsLien.cible, cible)))
      .orderBy(desc(consultationsLien.derniereVue));
    const parResa = new Map<string, Visite[]>();
    for (const l of lignes) {
      const liste = parResa.get(l.reservationId) ?? [];
      liste.push(versVisite(l));
      parResa.set(l.reservationId, liste);
    }
    for (const [id, visites] of parResa) parId.set(id, resume(visites));
  } catch (err) {
    console.error("Lecture des consultations des liens impossible:", err);
  }
  return parId;
}

// --- Rattachement des autres liens client à leur réservation -----------------------------------
// L'espace voyageur porte déjà l'id de la réservation dans son adresse ; les autres liens envoyés
// au client sont identifiés autrement (fiche police, contrat, n° Beds24 pour la caution). Ces
// fonctions retrouvent la réservation pour que la preuve d'ouverture se range sur la même fiche.

// Contrat (conditions de séjour) : la fiche police le relie à la réservation. À défaut (contrat
// créé seul), rapproché par villa + date d'arrivée, comme lib/arrivees-documents.ts.
export async function reservationDuContrat(contratId: string): Promise<string | null> {
  try {
    const db = getDb();
    const [parFiche] = await db
      .select({ reservationId: gendarmerieForms.reservationId })
      .from(gendarmerieForms)
      .where(and(eq(gendarmerieForms.contratId, contratId), isNotNull(gendarmerieForms.reservationId)))
      .limit(1);
    if (parFiche?.reservationId) return parFiche.reservationId;

    const [contrat] = await db
      .select({ villaId: contratsLocation.villaId, dateArrivee: contratsLocation.dateArrivee })
      .from(contratsLocation)
      .where(eq(contratsLocation.id, contratId))
      .limit(1);
    if (!contrat?.villaId || !contrat.dateArrivee) return null;

    const debut = new Date(`${contrat.dateArrivee}T00:00:00Z`);
    const fin = new Date(`${contrat.dateArrivee}T23:59:59Z`);
    const [resa] = await db
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.villaId, contrat.villaId),
          ne(reservations.status, "annulee"),
          gte(reservations.checkIn, debut),
          lte(reservations.checkIn, fin)
        )
      )
      .limit(1);
    return resa?.id ?? null;
  } catch (err) {
    console.error("Réservation du contrat introuvable:", err);
    return null;
  }
}

// Caution : le lien envoyé par Beds24 porte le n° de réservation Beds24.
export async function reservationDuBooking(beds24BookingId: string): Promise<string | null> {
  try {
    const [resa] = await getDb()
      .select({ id: reservations.id })
      .from(reservations)
      .where(eq(reservations.beds24BookingId, beds24BookingId))
      .limit(1);
    return resa?.id ?? null;
  } catch (err) {
    console.error("Réservation du n° Beds24 introuvable:", err);
    return null;
  }
}

// Même usage que tracerOuvertureLien, quand l'id de réservation demande une recherche : les
// en-têtes sont lus tout de suite, la recherche et l'écriture partent après la réponse.
export async function tracerOuvertureLienDiffere(
  trouverReservation: () => Promise<string | null>,
  cible: CibleLien
): Promise<void> {
  const [origine, equipe] = await Promise.all([origineVisite(), estEquipeConnectee()]);
  if (equipe) return;
  after(async () => {
    try {
      const reservationId = await trouverReservation();
      if (reservationId) await ecrireConsultation(reservationId, cible, origine);
    } catch (err) {
      console.error("Échec enregistrement consultation (lien différé):", err);
    }
  });
}

export const LIBELLES_CIBLE: Record<string, string> = {
  sejour: "Espace voyageur",
  dossier: "Dossier (fiche police + conditions)",
  fiche: "Fiche police",
  contrat: "Conditions de séjour",
  caution: "Caution",
};

// Tous les liens client d'une réservation, chacun avec sa preuve d'ouverture (fiche réservation
// côté équipe). Seuls les liens réellement consultés ou prévisualisés ressortent.
export async function preuvesParLien(reservationId: string): Promise<{ cible: string; libelle: string; preuve: PreuveOuverture }[]> {
  try {
    await assurerTableConsultations();
    const lignes = await getDb()
      .select()
      .from(consultationsLien)
      .where(eq(consultationsLien.reservationId, reservationId))
      .orderBy(desc(consultationsLien.derniereVue))
      .limit(200);
    const parCible = new Map<string, Visite[]>();
    for (const l of lignes) {
      const liste = parCible.get(l.cible) ?? [];
      liste.push(versVisite(l));
      parCible.set(l.cible, liste);
    }
    const ordre = ["sejour", "dossier", "fiche", "contrat", "caution"];
    return [...parCible.entries()]
      .map(([cible, visites]) => ({ cible, libelle: LIBELLES_CIBLE[cible] ?? cible, preuve: resume(visites) }))
      .sort((a, b) => {
        const ia = ordre.indexOf(a.cible);
        const ib = ordre.indexOf(b.cible);
        return (ia === -1 ? ordre.length : ia) - (ib === -1 ? ordre.length : ib);
      });
  } catch (err) {
    console.error("Lecture des consultations par lien impossible:", err);
    return [];
  }
}
