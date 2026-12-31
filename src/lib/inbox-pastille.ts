import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { notifier } from "@/lib/notifications";
import { nouveauxMessages, notifDepuisMessage } from "@/lib/notifications-regles";

// Instantané PARTAGÉ des conversations en attente de réponse, pour la pastille "Messages" du menu.
//
// Avant : chaque rafraîchissement de la pastille (toutes les 15 min, par onglet ouvert) relançait
// le chargement complet de la boîte de réception (Beds24 en masse + WhatsApp + base), car le cache
// mémoire d'instance (2 min) expirait toujours entre deux appels. Sur Hobby (4 h de CPU actif par
// mois pour toute l'équipe) c'était le poste le plus régulier.
//
// Maintenant : le résultat du chargement est gardé en base, donc commun à toutes les instances et
// à tous les onglets. Un seul recalcul toutes les DUREE_VALIDE_MS, quel que soit le nombre
// d'onglets ; le reste du temps un appel = une lecture de deux petites tables. Un nouveau message
// WhatsApp ou une nouvelle réservation Beds24 invalide l'instantané (invaliderInstantane) : le
// prochain rafraîchissement de la pastille recalcule tout de suite. Table créée à la volée, comme
// reservation_lignes : pas de migration à lancer sur Neon.

// `nom` et `logement` (facultatifs, absents des instantanés d'avant le 2026-12-18) : pour le texte
// de la notification « message à répondre ».
// `type`, `nonLu`, `equipe` (depuis le 2026-12-29) : la liste garde toute conversation sans réponse,
// même déjà ouverte, pour les relances (lib/pression.ts).
export type Attente = { key: string; lastAt: number; channel: string; nom?: string | null; logement?: string | null; type?: "villa" | "appartement" | null; nonLu?: boolean; equipe?: boolean; sansSuite?: boolean };

const DUREE_VALIDE_MS = 20 * 60 * 1000;

let tablePrete: Promise<void> | null = null;

function assurerTable(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS inbox_pastille (
          id integer PRIMARY KEY,
          attente jsonb NOT NULL DEFAULT '[]'::jsonb,
          calcule_at timestamptz NOT NULL DEFAULT to_timestamp(0),
          calcul_en_cours_at timestamptz
        )
      `);
      await db.execute(sql`INSERT INTO inbox_pastille (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
    })().catch((e) => {
      tablePrete = null; // on retentera au prochain appel
      throw e;
    });
  }
  return tablePrete;
}

type Ligne = { attente: Attente[]; perime: boolean };

async function lire(): Promise<Ligne> {
  const rows = (await getDb().execute(sql`
    SELECT attente, (calcule_at < now() - make_interval(secs => ${DUREE_VALIDE_MS / 1000})) AS perime
    FROM inbox_pastille WHERE id = 1
  `)) as unknown as { rows?: Array<{ attente: Attente[]; perime: boolean }> } | Array<{ attente: Attente[]; perime: boolean }>;
  const ligne = Array.isArray(rows) ? rows[0] : rows.rows?.[0];
  return { attente: ligne?.attente ?? [], perime: ligne?.perime ?? true };
}

// Un seul appelant gagne le droit de recalculer (les autres reçoivent l'ancien instantané) : sans
// ça, plusieurs onglets qui se rafraîchissent en même temps relanceraient chacun le calcul lourd.
// Le verrou expire au bout de 2 minutes si le calcul plante.
async function reserverRecalcul(): Promise<boolean> {
  const rows = (await getDb().execute(sql`
    UPDATE inbox_pastille SET calcul_en_cours_at = now()
    WHERE id = 1 AND (calcul_en_cours_at IS NULL OR calcul_en_cours_at < now() - interval '2 minutes')
    RETURNING id
  `)) as unknown as { rows?: unknown[] } | unknown[];
  const liste = Array.isArray(rows) ? rows : (rows.rows ?? []);
  return liste.length > 0;
}

async function enregistrer(attente: Attente[]): Promise<void> {
  await getDb().execute(sql`
    UPDATE inbox_pastille
    SET attente = ${JSON.stringify(attente)}::jsonb, calcule_at = now(), calcul_en_cours_at = NULL
    WHERE id = 1
  `);
}

export async function lireAttente(calculer: () => Promise<Attente[]>, force = false): Promise<Attente[]> {
  await assurerTable();
  const actuel = await lire();
  if (!force && !actuel.perime) return actuel.attente;
  if (!(await reserverRecalcul())) return actuel.attente;
  try {
    const frais = await calculer();
    await enregistrer(frais);
    // Conversations où un voyageur vient d'écrire (nouvelles, ou relancées depuis le dernier
    // relevé) : notification de l'app, une seule fois par message (clé = conversation + heure).
    // Au plus cinq d'un coup : au-delà c'est un rattrapage, pas une alerte.
    for (const m of nouveauxMessages(actuel.attente, frais).filter((a) => frais.some((f) => f.key === a.key && f.nonLu !== false)).slice(0, 5)) await notifier(notifDepuisMessage(m));
    return frais;
  } catch (e) {
    await getDb().execute(sql`UPDATE inbox_pastille SET calcul_en_cours_at = NULL WHERE id = 1`).catch(() => undefined);
    throw e;
  }
}

// À appeler quand une nouvelle conversation arrive (message WhatsApp reçu, réservation Beds24
// créée ou modifiée) : le prochain rafraîchissement de la pastille recalcule. Coûte un UPDATE.
export async function invaliderInstantane(): Promise<void> {
  try {
    await assurerTable();
    await getDb().execute(sql`UPDATE inbox_pastille SET calcule_at = to_timestamp(0) WHERE id = 1`);
  } catch (e) {
    console.error("[inbox-pastille] invalidation impossible :", e);
  }
}
