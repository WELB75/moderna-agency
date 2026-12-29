import "server-only";
import webpush from "web-push";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableAcces, estAdminPermanent, normaliserEmail } from "@/lib/acces";
import { normaliserRole, type RoleAcces } from "@/lib/acces-roles";
import { perimetreDesEmails, type Perimetre } from "@/lib/perimetre-logements";
import { peutRecevoir, type CategorieNotif, type NotifAEnvoyer } from "@/lib/notifications-regles";

// Notifications de l'app : une ligne par évènement (table notifications), montrée dans la cloche
// de l'en-tête et poussée sur les téléphones qui l'ont activée (Web Push, service worker
// public/sw.js). Règles dans notifications-regles.ts.
//
// - Rien à configurer sur Vercel : la paire de clés qui signe les envois (VAPID) est créée au
//   premier besoin et gardée en base (table push_config), comme les autres tables « à la volée ».
// - notifier() ne lève jamais : une alerte qui échoue ne doit pas faire échouer l'action du
//   voyageur, la synchro Beds24 ou un cron.
// - Les droits sont relus à chaque envoi (table acces_equipe) : un compte retiré de l'équipe ne
//   reçoit plus rien, même si son téléphone est encore abonné.

export type NotificationApp = { id: string; categorie: CategorieNotif; titre: string; corps: string; lien: string; createdAt: string; nonLue: boolean };

type Rows<T> = { rows?: T[] } | T[];
function lignes<T>(res: unknown): T[] {
  const r = res as Rows<T>;
  return Array.isArray(r) ? r : (r.rows ?? []);
}

let tablesPretes: Promise<void> | null = null;

export function assurerTablesNotifications(): Promise<void> {
  if (!tablesPretes) {
    tablesPretes = (async () => {
      const db = getDb();
      // Une instruction par requête (API HTTP de Neon).
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS notifications (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          categorie text NOT NULL,
          titre text NOT NULL,
          corps text NOT NULL DEFAULT '',
          lien text NOT NULL DEFAULT '/dashboard',
          type_logement text,
          reservation_id uuid,
          cle text,
          auteur_user_id text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS notifications_cle_idx ON notifications (cle) WHERE cle IS NOT NULL`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS notifications_date_idx ON notifications (created_at DESC)`);
      await db.execute(sql`CREATE TABLE IF NOT EXISTS notifications_vues (clerk_user_id text PRIMARY KEY, vu_at timestamptz NOT NULL DEFAULT now())`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS push_abonnements (
          endpoint text PRIMARY KEY,
          clerk_user_id text NOT NULL,
          email text NOT NULL,
          p256dh text NOT NULL,
          auth text NOT NULL,
          appareil text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE TABLE IF NOT EXISTS push_config (cle text PRIMARY KEY, valeur text NOT NULL)`);
    })().catch((e) => {
      tablesPretes = null;
      throw e;
    });
  }
  return tablesPretes;
}

// Les tables ne sont créées que si une requête échoue parce qu'elles manquent (première
// utilisation) : en temps normal, aucune instruction CREATE ne part — la cloche est lue à chaque
// page, six allers-retours de plus à chaque démarrage à froid se seraient sentis.
async function avecTables<T>(requete: () => Promise<T>): Promise<T> {
  try {
    return await requete();
  } catch (e) {
    const err = e as { code?: string; message?: string; cause?: { code?: string; message?: string } };
    const manquante = err?.code === "42P01" || err?.cause?.code === "42P01" || /does not exist|n'existe pas/i.test(`${err?.message ?? ""} ${err?.cause?.message ?? ""}`);
    if (!manquante) throw e;
    await assurerTablesNotifications();
    return requete();
  }
}

// ---------------------------------------------------------------------------------------------
// Clés VAPID

let cles: Promise<{ publique: string; privee: string }> | null = null;

function clesVapid(): Promise<{ publique: string; privee: string }> {
  if (!cles) {
    cles = (async () => {
      const db = getDb();
      const lire = async () => {
        const r = lignes<{ cle: string; valeur: string }>(await avecTables(() => db.execute(sql`SELECT cle, valeur FROM push_config WHERE cle IN ('vapid_publique', 'vapid_privee')`)));
        const publique = r.find((x) => x.cle === "vapid_publique")?.valeur;
        const privee = r.find((x) => x.cle === "vapid_privee")?.valeur;
        return publique && privee ? { publique, privee } : null;
      };
      const existantes = await lire();
      if (existantes) return existantes;
      // Première fois : on crée la paire. Deux instances en même temps : la première écrite gagne
      // (ON CONFLICT DO NOTHING en un seul INSERT), l'autre relit.
      const neuves = webpush.generateVAPIDKeys();
      await db.execute(sql`INSERT INTO push_config (cle, valeur) VALUES ('vapid_publique', ${neuves.publicKey}), ('vapid_privee', ${neuves.privateKey}) ON CONFLICT (cle) DO NOTHING`);
      return (await lire()) ?? { publique: neuves.publicKey, privee: neuves.privateKey };
    })().catch((e) => {
      cles = null;
      throw e;
    });
  }
  return cles;
}

// Clé publique à donner au navigateur pour s'abonner. null si la base est injoignable.
export async function clePubliqueVapid(): Promise<string | null> {
  try {
    return (await clesVapid()).publique;
  } catch (e) {
    console.error("[notifications] clé publique indisponible :", e);
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Abonnements (un par appareil)

export type AbonnementPush = { endpoint: string; p256dh: string; auth: string };

export async function enregistrerAbonnement(userId: string, email: string, a: AbonnementPush, appareil: string | null): Promise<void> {
  await avecTables(() => getDb().execute(sql`
    INSERT INTO push_abonnements (endpoint, clerk_user_id, email, p256dh, auth, appareil)
    VALUES (${a.endpoint}, ${userId}, ${normaliserEmail(email)}, ${a.p256dh}, ${a.auth}, ${appareil?.slice(0, 200) ?? null})
    ON CONFLICT (endpoint) DO UPDATE SET clerk_user_id = EXCLUDED.clerk_user_id, email = EXCLUDED.email, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, appareil = EXCLUDED.appareil
  `));
}

export async function supprimerAbonnement(userId: string, endpoint: string): Promise<void> {
  await avecTables(() => getDb().execute(sql`DELETE FROM push_abonnements WHERE endpoint = ${endpoint} AND clerk_user_id = ${userId}`));
}

type LigneAbonnement = { endpoint: string; clerk_user_id: string; email: string; p256dh: string; auth: string };

// Rôle actuel de chaque adresse (comptes autorisés seulement), relu en base à chaque envoi.
async function rolesActuels(): Promise<Map<string, RoleAcces>> {
  const roles = new Map<string, RoleAcces>();
  try {
    await assurerTableAcces();
    const r = lignes<{ email: string; role: string }>(await getDb().execute(sql`SELECT email, role FROM acces_equipe WHERE statut = 'autorise'`));
    for (const l of r) roles.set(normaliserEmail(l.email), normaliserRole(l.role));
  } catch (e) {
    console.error("[notifications] rôles illisibles :", e);
  }
  return roles;
}

function roleDe(email: string, roles: Map<string, RoleAcces>): RoleAcces | null {
  if (estAdminPermanent(email)) return "admin";
  return roles.get(normaliserEmail(email)) ?? null;
}

type Charge = { titre: string; corps: string; lien: string; tag: string; son?: "caisse" };

async function pousser(abonnements: LigneAbonnement[], charge: Charge): Promise<number> {
  if (abonnements.length === 0) return 0;
  const { publique, privee } = await clesVapid();
  const options = { vapidDetails: { subject: "https://admin.superhosts.ma", publicKey: publique, privateKey: privee }, TTL: 12 * 3600, urgency: "high" as const, timeout: 3000 };
  const perimes: string[] = [];
  const resultats = await Promise.allSettled(
    abonnements.map((a) =>
      webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(charge), options).catch((e: { statusCode?: number }) => {
        // 404 / 410 : l'appareil s'est désabonné (app supprimée, autorisation retirée).
        if (e?.statusCode === 404 || e?.statusCode === 410) perimes.push(a.endpoint);
        throw e;
      })
    )
  );
  for (const endpoint of perimes) await getDb().execute(sql`DELETE FROM push_abonnements WHERE endpoint = ${endpoint}`).catch(() => undefined);
  return resultats.filter((r) => r.status === "fulfilled").length;
}

// ---------------------------------------------------------------------------------------------
// Créer et envoyer

// Enregistre la notification (cloche) et la pousse sur les téléphones abonnés qui y ont droit.
// Renvoie true si elle vient d'être créée (false : même clé déjà notifiée, ou erreur).
export async function notifier(n: NotifAEnvoyer): Promise<boolean> {
  return (await notifierAvecBilan(n)).creee;
}

// Même chose, avec le bilan de l'envoi sur les téléphones : combien de comptes et d'appareils
// étaient visés, et combien d'envois les services de notification (Apple, Google…) ont acceptés.
// Sert à l'annonce à l'équipe, pour dire à son auteur où elle est partie. Ne lève jamais.
export type BilanEnvoi = { creee: boolean; comptes: number; appareils: number; recus: number };

export async function notifierAvecBilan(n: NotifAEnvoyer): Promise<BilanEnvoi> {
  const bilan: BilanEnvoi = { creee: false, comptes: 0, appareils: 0, recus: 0 };
  try {
    const db = getDb();
    const cree = lignes<{ id: string }>(
      await avecTables(() =>
        db.execute(sql`
          INSERT INTO notifications (categorie, titre, corps, lien, type_logement, reservation_id, cle, auteur_user_id)
          VALUES (${n.categorie}, ${n.titre.slice(0, 120)}, ${n.corps.slice(0, 400)}, ${n.lien}, ${n.typeLogement ?? null}, ${n.reservationId ?? null}, ${n.cle ?? null}, ${n.sauf ?? null})
          ON CONFLICT (cle) WHERE cle IS NOT NULL DO NOTHING
          RETURNING id
        `)
      )
    );
    if (cree.length === 0) return bilan;
    bilan.creee = true;
    try {
      const [abonnements, roles] = await Promise.all([db.execute(sql`SELECT endpoint, clerk_user_id, email, p256dh, auth FROM push_abonnements`).then((r) => lignes<LigneAbonnement>(r)), rolesActuels()]);
      const destinataires = abonnements.filter((a) => a.clerk_user_id !== n.sauf && peutRecevoir(roleDe(a.email, roles), perimetreDesEmails([a.email]), n));
      bilan.appareils = destinataires.length;
      bilan.comptes = new Set(destinataires.map((a) => a.clerk_user_id)).size;
      bilan.recus = await pousser(destinataires, { titre: n.titre, corps: n.corps, lien: n.lien, tag: n.cle ?? cree[0].id, son: n.son });
    } catch (e) {
      console.error("[notifications] envoi sur les téléphones impossible :", e);
    }
    return bilan;
  } catch (e) {
    console.error("[notifications] notification non créée :", e);
    return bilan;
  }
}

// Pousse sur les téléphones de ces comptes seulement, sans ligne dans la cloche : les relances
// (lib/pression.ts) reviennent toutes les 30 min et la rempliraient. Ne lève jamais.
export async function pousserVers(emails: string[], charge: Charge): Promise<number> {
  try {
    const voulus = new Set(emails.map(normaliserEmail));
    const [abonnements, roles] = await Promise.all([
      avecTables(() => getDb().execute(sql`SELECT endpoint, clerk_user_id, email, p256dh, auth FROM push_abonnements`)).then((r) => lignes<LigneAbonnement>(r)),
      rolesActuels(),
    ]);
    return await pousser(abonnements.filter((a) => voulus.has(normaliserEmail(a.email)) && roleDe(a.email, roles)), charge);
  } catch (e) {
    console.error("[notifications] relance non poussée :", e);
    return 0;
  }
}

// Envoi d'essai (bouton « Tester » de la cloche) sur l'appareil qui le demande, et lui seul.
// Avant le 2026-12-19 l'essai partait sur tous les appareils du compte : il annonçait « envoyée »
// dès qu'un autre appareil (le téléphone) l'acceptait, même si celui qu'on testait ne recevait rien.
// connu : cet appareil est bien enregistré pour ce compte ; accepte : le service de notification
// (Apple, Google…) a pris l'envoi. L'arrivée à l'écran, elle, est constatée par l'app elle-même.
export async function pousserTest(userId: string, endpoint: string): Promise<{ connu: boolean; accepte: boolean }> {
  const abonnements = lignes<LigneAbonnement>(
    await avecTables(() => getDb().execute(sql`SELECT endpoint, clerk_user_id, email, p256dh, auth FROM push_abonnements WHERE clerk_user_id = ${userId} AND endpoint = ${endpoint}`))
  );
  if (abonnements.length === 0) return { connu: false, accepte: false };
  const recus = await pousser(abonnements, { titre: "Superhosts", corps: "Les notifications sont actives sur cet appareil.", lien: "/dashboard", tag: "test" });
  return { connu: true, accepte: recus > 0 };
}

// ---------------------------------------------------------------------------------------------
// Cloche

const JOURS_GARDES = 14;

// Les dernières notifications que ce compte a le droit de voir, et combien sont nouvelles depuis
// sa dernière ouverture de la cloche. Une seule requête.
export async function notificationsDuCompte(userId: string, role: RoleAcces | null, perimetre: Perimetre, limite = 30): Promise<{ items: NotificationApp[]; nonLues: number }> {
  try {
    const r = lignes<{ id: string; categorie: CategorieNotif; titre: string; corps: string; lien: string; type_logement: string | null; auteur_user_id: string | null; created_at: string | Date; non_lue: boolean }>(
      await avecTables(() =>
        getDb().execute(sql`
          SELECT n.id, n.categorie, n.titre, n.corps, n.lien, n.type_logement, n.auteur_user_id, n.created_at,
                 (n.created_at > COALESCE((SELECT vu_at FROM notifications_vues WHERE clerk_user_id = ${userId}), to_timestamp(0))) AS non_lue
          FROM notifications n
          WHERE n.created_at > now() - make_interval(days => ${JOURS_GARDES})
          ORDER BY n.created_at DESC
          LIMIT ${limite * 2}
        `)
      )
    );
    const items = r
      .filter((l) => peutRecevoir(role, perimetre, { typeLogement: l.type_logement }))
      .slice(0, limite)
      .map((l) => ({ id: l.id, categorie: l.categorie, titre: l.titre, corps: l.corps, lien: l.lien, createdAt: new Date(l.created_at).toISOString(), nonLue: Boolean(l.non_lue) && l.auteur_user_id !== userId }));
    return { items, nonLues: items.filter((i) => i.nonLue).length };
  } catch (e) {
    console.error("[notifications] cloche illisible :", e);
    return { items: [], nonLues: 0 };
  }
}

export async function marquerNotificationsVues(userId: string): Promise<void> {
  await avecTables(() => getDb().execute(sql`INSERT INTO notifications_vues (clerk_user_id, vu_at) VALUES (${userId}, now()) ON CONFLICT (clerk_user_id) DO UPDATE SET vu_at = now()`));
}
