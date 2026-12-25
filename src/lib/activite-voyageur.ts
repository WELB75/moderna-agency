import { and, inArray, like, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { demandesServices } from "@/db/schema-services";
import { resumerCommandeCuisine, type CommandeCuisine } from "@/lib/nouveautes-voyageur-resume";
import { estProprietaireDuLogement } from "@/lib/sejour-proprietaire";
import { notifier } from "@/lib/notifications";
import { notifDepuisActivite } from "@/lib/notifications-regles";

// Journal de tout ce que le voyageur fait dans son espace /sejour/[id] (Kamel, 2026-12-17 : « à
// chaque fois que le client choisit, ajoute ou modifie quelque chose, nous on le sait directement
// dans le tableau de bord »). Une ligne par évènement ; `cle` (facultative) permet de mettre à jour
// la même ligne quand le voyageur revient sur le même sujet (fiche police qui avance, service
// modifié...) au lieu d'empiler des doublons. `vu_at` vide = nouveauté pour l'équipe.
// Tables créées à la volée (CREATE TABLE IF NOT EXISTS), comme reservation_lignes : rien à lancer
// sur Neon avant le déploiement.

export type TypeActivite = "coordonnees" | "avantage" | "fiche_police" | "service" | "proposition" | "horaires" | "paiement";

export type ActiviteVoyageur = {
  id: string;
  reservationId: string;
  // Clé de mise à jour (« coordonnees », « proposition-piscine-chauffee »...), vide pour un
  // évènement libre : sert au tableau de bord à reconnaître l'évènement sans lire sa phrase.
  cle: string | null;
  type: TypeActivite;
  titre: string;
  detail: string | null;
  createdAt: string; // ISO
  vu: boolean;
};

export type ReponseProposition = "accepte" | "refuse";

let tablesPretes: Promise<void> | null = null;

export function assurerTablesVoyageur(): Promise<void> {
  if (!tablesPretes) {
    tablesPretes = (async () => {
      const db = getDb();
      // Requêtes séparées : l'API HTTP de Neon n'accepte qu'une instruction par requête.
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS activite_voyageur (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL,
          cle text,
          type text NOT NULL,
          titre text NOT NULL,
          detail text,
          created_at timestamptz NOT NULL DEFAULT now(),
          vu_at timestamptz
        )
      `);
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS activite_voyageur_cle_idx ON activite_voyageur (reservation_id, cle) WHERE cle IS NOT NULL`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS activite_voyageur_resa_idx ON activite_voyageur (reservation_id, created_at DESC)`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS voyageur_coordonnees (
          reservation_id uuid PRIMARY KEY,
          whatsapp text NOT NULL,
          email text,
          veut_avantage boolean NOT NULL DEFAULT false,
          avantage_pour text,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS voyageur_propositions (
          reservation_id uuid NOT NULL,
          cle text NOT NULL,
          proposee_at timestamptz NOT NULL DEFAULT now(),
          reponse text,
          repondue_at timestamptz,
          PRIMARY KEY (reservation_id, cle)
        )
      `);
    })().catch((e) => {
      tablesPretes = null;
      throw e;
    });
  }
  return tablesPretes;
}

// Ne doit jamais faire échouer l'action du voyageur : erreurs avalées et tracées.
export async function noterActivite(entree: { reservationId: string; type: TypeActivite; titre: string; detail?: string | null; cle?: string | null }): Promise<void> {
  try {
    await assurerTablesVoyageur();
    const db = getDb();
    const cle = entree.cle ?? null;
    const detail = entree.detail?.slice(0, 1500) ?? null;
    if (cle) {
      await db.execute(sql`
        INSERT INTO activite_voyageur (reservation_id, cle, type, titre, detail)
        VALUES (${entree.reservationId}, ${cle}, ${entree.type}, ${entree.titre}, ${detail})
        ON CONFLICT (reservation_id, cle) WHERE cle IS NOT NULL
        DO UPDATE SET titre = EXCLUDED.titre, detail = EXCLUDED.detail, type = EXCLUDED.type, created_at = now(), vu_at = NULL
      `);
    } else {
      await db.execute(sql`
        INSERT INTO activite_voyageur (reservation_id, type, titre, detail)
        VALUES (${entree.reservationId}, ${entree.type}, ${entree.titre}, ${detail})
      `);
    }
  } catch (e) {
    console.error("[activite-voyageur] écriture impossible :", e);
  }
  await notifierActivite(entree);
}

// Notification de l'app (cloche + téléphones) pour ce qui demande l'attention de l'équipe :
// demande de service, commande cuisinière, extras payés, fiche de police terminée (règles dans
// notifications-regles.ts). Jamais bloquant pour le voyageur.
async function notifierActivite(entree: { reservationId: string; type: TypeActivite; titre: string; detail?: string | null; cle?: string | null }): Promise<void> {
  try {
    if (!notifDepuisActivite(entree, { guestName: "", villaNom: null, villaType: null })) return;
    const res = await getDb().execute(sql`
      SELECT r.guest_name, v.nom AS villa_nom, v.type AS villa_type
      FROM reservations r LEFT JOIN villas v ON v.id = r.villa_id
      WHERE r.id = ${entree.reservationId}
    `);
    const r = (Array.isArray(res) ? res[0] : (res as unknown as { rows?: unknown[] }).rows?.[0]) as { guest_name: string; villa_nom: string | null; villa_type: "villa" | "appartement" | null } | undefined;
    if (!r) return;
    const n = notifDepuisActivite(entree, { guestName: r.guest_name, villaNom: r.villa_nom, villaType: r.villa_type });
    if (n) await notifier(n);
  } catch (e) {
    console.error("[activite-voyageur] notification impossible :", e);
  }
}

type Ligne = { id: string; reservation_id: string; cle: string | null; type: TypeActivite; titre: string; detail: string | null; created_at: string | Date; vu_at: string | Date | null };

function lignes(res: unknown): Ligne[] {
  const r = res as { rows?: Ligne[] } | Ligne[];
  return Array.isArray(r) ? r : (r.rows ?? []);
}

function versActivite(l: Ligne): ActiviteVoyageur {
  return { id: l.id, reservationId: l.reservation_id, cle: l.cle ?? null, type: l.type, titre: l.titre, detail: l.detail, createdAt: new Date(l.created_at).toISOString(), vu: l.vu_at != null };
}

export async function activiteDeLaReservation(reservationId: string): Promise<ActiviteVoyageur[]> {
  try {
    await assurerTablesVoyageur();
    const res = await getDb().execute(sql`SELECT * FROM activite_voyageur WHERE reservation_id = ${reservationId} ORDER BY created_at DESC LIMIT 100`);
    return lignes(res).map(versActivite);
  } catch (e) {
    console.error("[activite-voyageur] lecture impossible :", e);
    return [];
  }
}

// Nouveautés (non vues) de toutes les réservations, pour le tableau de bord.
export type NouveauteVoyageur = ActiviteVoyageur & { guestName: string; villaNom: string | null; villaType: "villa" | "appartement" | null; villaId: string | null; checkIn: string; canal: string | null; proprietaire: boolean };

export async function nouveautesVoyageur(limite = 60): Promise<NouveauteVoyageur[]> {
  try {
    await assurerTablesVoyageur();
    const res = await getDb().execute(sql`
      SELECT a.*, r.guest_name, v.nom AS villa_nom, v.type AS villa_type, r.villa_id, r.check_in, r.canal,
        r.guest_phone, v.proprietaire_nom, v.proprietaire_telephone
      FROM activite_voyageur a
      JOIN reservations r ON r.id = a.reservation_id
      LEFT JOIN villas v ON v.id = r.villa_id
      WHERE a.vu_at IS NULL AND r.status <> 'annulee'
      ORDER BY a.created_at DESC
      LIMIT ${limite}
    `);
    return (lignes(res) as (Ligne & { guest_name: string; villa_nom: string | null; villa_type: "villa" | "appartement" | null; villa_id: string | null; check_in: string | Date; canal: string | null; guest_phone: string | null; proprietaire_nom: string | null; proprietaire_telephone: string | null })[]).map((l) => ({
      ...versActivite(l),
      guestName: l.guest_name,
      villaNom: l.villa_nom,
      villaType: l.villa_type ?? null,
      villaId: l.villa_id ?? null,
      checkIn: new Date(l.check_in).toISOString(),
      canal: l.canal ?? null,
      proprietaire: estProprietaireDuLogement({ guestName: l.guest_name, guestPhone: l.guest_phone, proprietaireNom: l.proprietaire_nom, proprietaireTelephone: l.proprietaire_telephone }),
    }));
  } catch (e) {
    console.error("[activite-voyageur] nouveautés impossibles :", e);
    return [];
  }
}

// Commande de cuisinière en cours (non refusée) de chaque réservation demandée, déjà regroupée
// pour l'affichage : jours, heures, menu, courses, précision (Kamel, 2026-12-18 : « si les clients
// choisissent la cuisinière qu'on puisse avoir les infos directement »). Une seule requête.
export async function commandesCuisine(reservationIds: string[]): Promise<Map<string, CommandeCuisine>> {
  const commandes = new Map<string, CommandeCuisine>();
  if (reservationIds.length === 0) return commandes;
  try {
    const lignes = await getDb()
      .select({
        reservationId: demandesServices.reservationId,
        serviceKey: demandesServices.serviceKey,
        jour: demandesServices.jour,
        heure: demandesServices.heure,
        nbPersonnes: demandesServices.nbPersonnes,
        note: demandesServices.note,
        statut: demandesServices.statut,
      })
      .from(demandesServices)
      .where(and(inArray(demandesServices.reservationId, reservationIds), like(demandesServices.serviceKey, "cuisiniere%"), ne(demandesServices.statut, "refusee")));
    for (const id of new Set(lignes.map((l) => l.reservationId))) {
      const commande = resumerCommandeCuisine(lignes.filter((l) => l.reservationId === id));
      if (commande) commandes.set(id, commande);
    }
  } catch (e) {
    console.error("[activite-voyageur] commandes cuisinière illisibles :", e);
  }
  return commandes;
}

export type CoordonneesVoyageur = { whatsapp: string; email: string | null; veutAvantage: boolean; avantagePour: string | null };

export async function lireCoordonnees(reservationId: string): Promise<CoordonneesVoyageur | null> {
  try {
    await assurerTablesVoyageur();
    const res = await getDb().execute(sql`SELECT whatsapp, email, veut_avantage, avantage_pour FROM voyageur_coordonnees WHERE reservation_id = ${reservationId}`);
    const l = (res as unknown as { rows?: Record<string, unknown>[] }).rows?.[0] ?? (Array.isArray(res) ? (res[0] as Record<string, unknown>) : undefined);
    if (!l) return null;
    return { whatsapp: String(l.whatsapp), email: (l.email as string | null) ?? null, veutAvantage: Boolean(l.veut_avantage), avantagePour: (l.avantage_pour as string | null) ?? null };
  } catch (e) {
    console.error("[activite-voyageur] coordonnées illisibles :", e);
    return null;
  }
}

export type Proposition = { cle: string; reponse: ReponseProposition | null };

export async function lirePropositions(reservationId: string): Promise<Proposition[]> {
  try {
    await assurerTablesVoyageur();
    const res = await getDb().execute(sql`SELECT cle, reponse FROM voyageur_propositions WHERE reservation_id = ${reservationId}`);
    const r = res as unknown as { rows?: { cle: string; reponse: ReponseProposition | null }[] } | { cle: string; reponse: ReponseProposition | null }[];
    return (Array.isArray(r) ? r : (r.rows ?? [])).map((x) => ({ cle: x.cle, reponse: x.reponse }));
  } catch {
    return [];
  }
}

// Propositions faites au voyageur, avec leur réponse, pour la fiche réservation côté équipe.
export async function lirePropositionsEquipe(reservationId: string): Promise<{ cle: string; reponse: ReponseProposition | null; reponduLe: string | null }[]> {
  try {
    await assurerTablesVoyageur();
    const res = await getDb().execute(sql`SELECT cle, reponse, repondue_at FROM voyageur_propositions WHERE reservation_id = ${reservationId} ORDER BY proposee_at`);
    const r = res as unknown as { rows?: { cle: string; reponse: ReponseProposition | null; repondue_at: string | Date | null }[] } | { cle: string; reponse: ReponseProposition | null; repondue_at: string | Date | null }[];
    return (Array.isArray(r) ? r : (r.rows ?? [])).map((x) => ({ cle: x.cle, reponse: x.reponse, reponduLe: x.repondue_at ? new Date(x.repondue_at).toISOString() : null }));
  } catch {
    return [];
  }
}
