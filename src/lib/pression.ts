import "server-only";
import { and, eq, gte, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personnelAffectations, reservations, villas } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { chargerArriveesDocuments } from "@/lib/arrivees-documents";
import { villaEstGeree } from "@/lib/domaines-actifs";
import { calculerEcheance } from "@/lib/echeance-documents";
import { calculerAttente } from "@/lib/inbox-attente";
import { lireAttente } from "@/lib/inbox-pastille";
import { KAMEL_PHONE } from "@/lib/kamel-phone";
import { nowInMorocco } from "@/lib/now";
import { pousserVers } from "@/lib/notifications";
import { sendWhatsAppTemplate, sendWhatsAppText } from "@/lib/whatsapp-agent/send";
import {
  aEscalader, dansLesHeures, duree, ECART_RELANCE_MS, NOM_RESPONSABLE, plusAncienneMin, responsableDe, resumeTaches, titreRelance,
  type Responsable, type TachePression, type TacheSuivie,
} from "@/lib/pression-regles";

// Relève ce qui attend Mohamed et Imane, et les relance (app + WhatsApp) jusqu'à ce que ce soit
// fait. Règles dans pression-regles.ts. Déclenché toutes les 30 min par
// .github/workflows/relances.yml, et tout de suite après une demande d'un voyageur.

const MODELE_WHATSAPP = "moderna_suivi_equipe";
const KAMEL_EMAIL = "tmshparis@gmail.com";

// Les numéros viennent des réglages Vercel : le dépôt est public.
export function telephoneResponsable(r: Responsable): string | null {
  return (r === "mohamed" ? process.env.RESPONSABLE_MOHAMED_TEL || "+33768907966" : process.env.RESPONSABLE_IMANE_TEL) || null;
}

const EMAIL_RESPONSABLE: Record<Responsable, string> = { mohamed: "grandeclasse89@gmail.com", imane: "modernaagency04@gmail.com" };

function court(logement: string | null | undefined): string {
  return (logement ?? "Logement").replace(/^Villa\s+/i, "").trim();
}

const jourMois = (jour: string) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

// ---------------------------------------------------------------------------------------------
// Ce qui reste à faire. Une source en panne n'empêche pas les autres.

async function demandesEnAttente(): Promise<TachePression[]> {
  const aujourdhui = nowInMorocco().toISOString().slice(0, 10);
  const rows = await getDb()
    .select({
      reservationId: demandesServices.reservationId, label: demandesServices.serviceLabel, jour: demandesServices.jour,
      guestName: reservations.guestName, villaNom: villas.nom, villaType: villas.type,
    })
    .from(demandesServices)
    .innerJoin(reservations, eq(demandesServices.reservationId, reservations.id))
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(and(eq(demandesServices.statut, "demandee"), ne(reservations.status, "annulee"), gte(demandesServices.jour, aujourdhui)));
  // Une tâche par séjour : une formule cuisinière fait une ligne par jour.
  const parResa = new Map<string, typeof rows>();
  for (const r of rows) parResa.set(r.reservationId, [...(parResa.get(r.reservationId) ?? []), r]);
  return [...parResa.entries()].map(([id, l]) => {
    const premier = l.map((x) => x.jour).sort()[0];
    const services = [...new Set(l.map((x) => x.label))].join(", ");
    return {
      cle: `demande-${id}`,
      responsable: responsableDe(l[0].villaType),
      libelle: `Demande à confirmer : ${court(l[0].villaNom)}, ${l[0].guestName} (${services}, dès le ${jourMois(premier)})`,
    };
  });
}

async function documentsEnRetard(): Promise<TachePression[]> {
  const maintenant = nowInMorocco();
  const arrivees = (await chargerArriveesDocuments(maintenant, 2)).filter((a) => !a.sejourProprietaire && villaEstGeree(a.villaNom ?? ""));
  return arrivees.flatMap((a) => {
    const e = calculerEcheance({ checkIn: a.checkIn, ficheStatut: a.ficheStatut, contratStatut: a.contratStatut }, maintenant);
    if (e.etat !== "retard" && e.etat !== "arrive") return [];
    return [{ cle: `documents-${a.id}`, responsable: responsableDe(a.villaType), libelle: `${e.manquants.join(" + ")} manquant : ${court(a.villaNom)}, ${a.guestName}` }];
  });
}

async function menagesNonAssignes(): Promise<TachePression[]> {
  const n = nowInMorocco();
  const debut = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  const fin = new Date(debut.getTime() + 2 * 86_400_000);
  const departs = await getDb()
    .select({ id: reservations.id, canal: reservations.canal, checkOut: reservations.checkOut, villaNom: villas.nom, villaType: villas.type })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(and(
      ne(reservations.status, "annulee"), gte(reservations.checkOut, debut), lt(reservations.checkOut, fin),
      sql`NOT EXISTS (SELECT 1 FROM ${personnelAffectations} pa WHERE pa.reservation_id = ${reservations.id} AND pa.moment = 'depart')`
    ));
  return departs
    .filter((d) => !(d.canal ?? "").startsWith("Blocage") && villaEstGeree(d.villaNom ?? ""))
    .map((d) => ({
      cle: `menage-${d.id}`,
      responsable: responsableDe(d.villaType),
      libelle: `Ménage de départ non assigné : ${court(d.villaNom)}, départ le ${jourMois(new Date(d.checkOut).toISOString().slice(0, 10))}`,
    }));
}

// Le voyageur a écrit en dernier, depuis moins de 48 h (au-delà, ce n'est plus une relance utile).
async function messagesSansReponse(): Promise<TachePression[]> {
  const limite = Date.now() - 48 * 3_600_000;
  return (await lireAttente(calculerAttente))
    .filter((m) => m.lastAt >= limite && !m.equipe)
    .map((m) => ({
      cle: `message-${m.key}-${m.lastAt}`,
      responsable: responsableDe(m.type),
      libelle: `Message sans réponse : ${m.nom?.trim() || "un voyageur"}${m.logement ? ` (${court(m.logement)})` : ""}`,
    }));
}

export async function tachesOuvertes(): Promise<TachePression[]> {
  const sources = await Promise.allSettled([demandesEnAttente(), documentsEnRetard(), menagesNonAssignes(), messagesSansReponse()]);
  for (const s of sources) if (s.status === "rejected") console.error("[pression] source illisible :", s.reason);
  return sources.flatMap((s) => (s.status === "fulfilled" ? s.value : []));
}

// ---------------------------------------------------------------------------------------------
// Suivi en base. Une tâche disparue est gardée 7 jours : une source momentanément en panne
// (Beds24…) ne doit pas remettre son chrono à zéro.

let tablesPretes: Promise<void> | null = null;

function assurerTables(): Promise<void> {
  if (!tablesPretes) {
    tablesPretes = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS pression_taches (
          cle text PRIMARY KEY,
          vue_at timestamptz NOT NULL DEFAULT now(),
          presente_at timestamptz NOT NULL DEFAULT now(),
          nb integer NOT NULL DEFAULT 0,
          escalade_at timestamptz,
          ecartee_at timestamptz,
          ecartee_par text
        )
      `);
      await db.execute(sql`CREATE TABLE IF NOT EXISTS pression_envois (responsable text PRIMARY KEY, envoye_at timestamptz NOT NULL DEFAULT to_timestamp(0))`);
    })().catch((e) => {
      tablesPretes = null;
      throw e;
    });
  }
  return tablesPretes;
}

type Suivi = { cle: string; vue_at: string; nb: number; escalade_at: string | null; ecartee_at: string | null };

async function lireSuivi(): Promise<Map<string, Suivi>> {
  await assurerTables();
  const r = (await getDb().execute(sql`SELECT cle, vue_at, nb, escalade_at, ecartee_at FROM pression_taches`)) as unknown as { rows?: Suivi[] };
  return new Map((r.rows ?? []).map((l) => [l.cle, l]));
}

function suivre(taches: TachePression[], suivi: Map<string, Suivi>, maintenant: Date): TacheSuivie[] {
  return taches.flatMap((t) => {
    const s = suivi.get(t.cle);
    if (s?.ecartee_at) return [];
    return [{ ...t, vueAt: s ? new Date(s.vue_at) : maintenant, nb: s?.nb ?? 0, escaladeAt: s?.escalade_at ? new Date(s.escalade_at) : null }];
  });
}

// Pour la page /relances : ce qui est ouvert, sans rien envoyer ni écrire.
export async function etatPression(): Promise<TacheSuivie[]> {
  const [taches, suivi] = await Promise.all([tachesOuvertes(), lireSuivi()]);
  return suivre(taches, suivi, new Date());
}

async function ecarterTache(cle: string, par: string): Promise<void> {
  await assurerTables();
  await getDb().execute(sql`
    INSERT INTO pression_taches (cle, ecartee_at, ecartee_par) VALUES (${cle}, now(), ${par})
    ON CONFLICT (cle) DO UPDATE SET ecartee_at = now(), ecartee_par = ${par}
  `);
}

// Qui a fermé quoi sans le faire : montré à toute l'équipe, pour que « Rien à faire » se voie.
export async function tachesEcartees(): Promise<{ cle: string; par: string }[]> {
  await assurerTables();
  const r = (await getDb().execute(sql`SELECT cle, ecartee_par AS par FROM pression_taches WHERE ecartee_at > now() - interval '7 days' ORDER BY ecartee_at DESC`)) as unknown as { rows?: { cle: string; par: string }[] };
  return r.rows ?? [];
}

export async function ecarterTacheAvecLibelle(cle: string, par: string): Promise<void> {
  const t = (await tachesOuvertes()).find((x) => x.cle === cle);
  if (t) await ecarterTache(cle, `${par} — ${t.libelle}`);
}

// ---------------------------------------------------------------------------------------------
// Envoi

// Modèle Meta (seul à passer hors de la fenêtre de 24 h) ; texte simple tant qu'il n'est pas approuvé.
async function whatsApp(tel: string | null, nom: string, quoi: string, depuis: string): Promise<boolean> {
  if (!tel) return false;
  if (await sendWhatsAppTemplate(tel, MODELE_WHATSAPP, "fr", [nom, quoi, depuis], "pression")) return true;
  return sendWhatsAppText(tel, `${nom}, à traiter dans l'app (en attente depuis ${depuis}) : ${quoi}`, "pression");
}

// Droit d'envoyer à cette personne maintenant : une seule instance le gagne (cron et demande d'un
// voyageur peuvent tomber en même temps). Une nouveauté part sans attendre les 25 min.
async function reserverEnvoi(r: Responsable, nouveaute: boolean): Promise<boolean> {
  const ecart = (nouveaute ? 60_000 : ECART_RELANCE_MS) / 1000;
  await getDb().execute(sql`INSERT INTO pression_envois (responsable) VALUES (${r}) ON CONFLICT (responsable) DO NOTHING`);
  const res = (await getDb().execute(sql`
    UPDATE pression_envois SET envoye_at = now()
    WHERE responsable = ${r} AND envoye_at < now() - make_interval(secs => ${ecart})
    RETURNING responsable
  `)) as unknown as { rows?: unknown[] };
  return (res.rows ?? []).length > 0;
}

export type BilanPression = { envoi: boolean; taches: number; relances: Responsable[]; escalades: number };

// seulementNouveautes : appel en direct après une demande, qui ne doit pas relancer le reste.
export async function executerPression(options: { seulementNouveautes?: boolean } = {}): Promise<BilanPression> {
  const maintenant = new Date();
  const bilan: BilanPression = { envoi: dansLesHeures(maintenant), taches: 0, relances: [], escalades: 0 };
  if (!bilan.envoi) return bilan;

  const [taches, suivi] = await Promise.all([tachesOuvertes(), lireSuivi()]);
  const db = getDb();
  for (const t of taches) {
    await db.execute(sql`INSERT INTO pression_taches (cle) VALUES (${t.cle}) ON CONFLICT (cle) DO UPDATE SET presente_at = now()`);
  }
  await db.execute(sql`DELETE FROM pression_taches WHERE presente_at < now() - interval '7 days'`);
  const ouvertes = suivre(taches, suivi, maintenant);
  bilan.taches = ouvertes.length;

  for (const r of ["mohamed", "imane"] as const) {
    const siennes = ouvertes.filter((t) => t.responsable === r);
    const nouveaute = siennes.some((t) => !suivi.has(t.cle));
    if (siennes.length === 0 || (options.seulementNouveautes && !nouveaute)) continue;
    if (!(await reserverEnvoi(r, nouveaute))) continue;
    const titre = titreRelance(r, siennes);
    const quoi = resumeTaches(siennes);
    const depuis = duree(plusAncienneMin(siennes, maintenant));
    await Promise.all([
      pousserVers([EMAIL_RESPONSABLE[r]], { titre, corps: quoi, lien: "/relances", tag: `pression-${r}` }),
      whatsApp(telephoneResponsable(r), NOM_RESPONSABLE[r], quoi, depuis),
    ]);
    for (const t of siennes) await db.execute(sql`UPDATE pression_taches SET nb = nb + 1 WHERE cle = ${t.cle}`);
    bilan.relances.push(r);

    const enRetard = aEscalader(siennes, maintenant);
    if (enRetard.length === 0) continue;
    // Marquées d'abord : Kamel n'est prévenu qu'une fois par tâche.
    for (const t of enRetard) await db.execute(sql`UPDATE pression_taches SET escalade_at = now() WHERE cle = ${t.cle}`);
    const resume = `${NOM_RESPONSABLE[r]} n'a pas traité : ${resumeTaches(enRetard)}`;
    const age = duree(plusAncienneMin(enRetard, maintenant));
    await Promise.all([
      pousserVers([KAMEL_EMAIL], { titre: `${NOM_RESPONSABLE[r]} est en retard (${age})`, corps: resume, lien: "/relances", tag: `escalade-${r}` }),
      whatsApp(KAMEL_PHONE, "Kamel", resume, age),
    ]);
    bilan.escalades += enRetard.length;
  }
  return bilan;
}
