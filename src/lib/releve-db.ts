import { and, asc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, reservations, villas } from "@/db/schema";
import { CATEGORIES_DEPENSES_PROPRIETAIRE, estSejourDuProprietaire, isoJourMaroc } from "@/lib/bilan-proprietaire";
import { normaliseCanal } from "@/lib/canal";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { getMadParEur } from "@/lib/devises";
import { versEuros } from "@/lib/logement-stats";
import { nowInMorocco } from "@/lib/now";
import { depenseAChargeDeModerna } from "@/lib/petit-dej-offert";
import { calculerReleve, loyerNet, recuModernaParDefaut, type LigneDepense, type LigneLoyer, type Releve } from "@/lib/releve";
import { calculerRevenusPlateforme, estCanalPlateforme, prixBeds24DeRawData } from "@/lib/revenus-plateforme";
import { assurerTableVersements } from "@/lib/versements-proprietaire-db";

export const PREMIER_MOIS_RELEVE = "2026-10";

export type RecuPar = "proprietaire" | "moderna" | "partage";
export type LigneLoyerDetail = LigneLoyer & { recuPar: RecuPar; note: string | null };
export type ClotureReleve = { valideLe: string; validePar: string | null; regleLe: string | null; regleMoyen: string | null };
export type ReleveVilla = {
  villaId: string;
  villa: string;
  proprietaire: string | null;
  releve: Omit<Releve, "loyers"> & { loyers: LigneLoyerDetail[] };
  cloture: ClotureReleve | null; // validé : `releve` est la copie figée à la validation
};

// Tables créées à la volée, comme les autres tables de la compta : pas de migration à lancer.
let tablesPretes: Promise<void> | null = null;
export function assurerTablesReleve(): Promise<void> {
  if (!tablesPretes) {
    tablesPretes = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS releve_loyers (
          reservation_id uuid PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
          recu_par text,
          montant_moderna numeric(12,2),
          commission numeric(12,2)
        )
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS releves_proprietaire (
          villa_id uuid NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
          mois text NOT NULL,
          donnees jsonb NOT NULL,
          valide_le timestamptz NOT NULL DEFAULT now(),
          valide_par text,
          regle_le timestamptz,
          regle_moyen text,
          regle_par text,
          PRIMARY KEY (villa_id, mois)
        )
      `);
    })().catch((err) => {
      tablesPretes = null;
      throw err;
    });
  }
  return tablesPretes;
}

export function moisValide(mois: string | undefined): mois is string {
  return !!mois && /^\d{4}-(0[1-9]|1[0-2])$/.test(mois) && mois >= PREMIER_MOIS_RELEVE;
}

export function decalerMois(mois: string, delta: number): string {
  const [a, m] = mois.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

// Jusqu'au 10, on travaille encore sur le mois précédent (règlement avant le 10).
export function moisParDefaut(): string {
  const maintenant = nowInMorocco();
  const courant = maintenant.toISOString().slice(0, 7);
  const mois = maintenant.getUTCDate() <= 10 ? decalerMois(courant, -1) : courant;
  return mois < PREMIER_MOIS_RELEVE ? PREMIER_MOIS_RELEVE : mois;
}

export function moisTermine(mois: string): boolean {
  return mois < nowInMorocco().toISOString().slice(0, 7);
}

async function calculerMois(mois: string, villaId?: string): Promise<Omit<ReleveVilla, "cloture">[]> {
  await Promise.all([assurerTablesReleve(), assurerTableVersements()]);
  const db = getDb();
  const debut = new Date(`${mois}-01T00:00:00Z`);
  const fin = new Date(`${decalerMois(mois, 1)}-01T00:00:00Z`);
  // Les dépenses ont un vrai horodatage : on élargit d'un jour puis on filtre sur le jour marocain.
  const jour = 86400000;
  const [madParEur, listeVillas, resas, caisse] = await Promise.all([
    getMadParEur(),
    db.select({ id: villas.id, nom: villas.nom, proprietaire: villas.proprietaireNom }).from(villas).where(villaId ? eq(villas.id, villaId) : undefined).orderBy(asc(villas.nom)),
    db
      .select({
        id: reservations.id,
        villaId: reservations.villaId,
        nom: reservations.guestName,
        canal: reservations.canal,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        loyerTotal: reservations.loyerTotal,
        montantPaye: reservations.montantPaye,
        devise: reservations.devisePaiement,
        fraisMenage: reservations.fraisMenage,
        rawData: reservations.rawData,
        notes: reservations.notes,
        notesPaiement: reservations.notesPaiement,
      })
      .from(reservations)
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkIn, debut), lt(reservations.checkIn, fin), villaId ? eq(reservations.villaId, villaId) : undefined))
      .orderBy(asc(reservations.checkIn)),
    db
      .select({ id: cashEntries.id, villaId: cashEntries.villaId, categorie: cashEntries.categorie, montant: cashEntries.montant, devise: cashEntries.devise, description: cashEntries.description, createdAt: cashEntries.createdAt })
      .from(cashEntries)
      .where(
        and(
          eq(cashEntries.type, "depense"),
          inArray(cashEntries.categorie, [...CATEGORIES_DEPENSES_PROPRIETAIRE]),
          gte(cashEntries.createdAt, new Date(debut.getTime() - jour)),
          lt(cashEntries.createdAt, new Date(fin.getTime() + jour)),
          villaId ? eq(cashEntries.villaId, villaId) : undefined
        )
      )
      .orderBy(asc(cashEntries.createdAt)),
  ]);

  const ids = resas.map((r) => r.id);
  const liste = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
  const [saisies, versements] = ids.length
    ? await Promise.all([
        db.execute(sql`SELECT reservation_id, recu_par, montant_moderna, commission FROM releve_loyers WHERE reservation_id IN (${liste})`),
        db.execute(sql`SELECT reservation_id, montant, devise FROM versements_proprietaire WHERE reservation_id IN (${liste})`),
      ])
    : [{ rows: [] }, { rows: [] }];
  const saisieDe = new Map((saisies.rows as { reservation_id: string; recu_par: RecuPar | null; montant_moderna: string | null; commission: string | null }[]).map((s) => [s.reservation_id, s]));

  return listeVillas
    .map((villa) => {
      const loyers: LigneLoyerDetail[] = resas
        .filter((r) => r.villaId === villa.id)
        .filter((r) => !sejourSansVoyageur({ canal: r.canal, guestName: r.nom }) && normaliseCanal(r.canal) !== "bloque")
        .filter((r) => !estSejourDuProprietaire(r.nom, villa.proprietaire, Number(r.loyerTotal ?? 0) > 0))
        .map((r) => {
          const saisie = saisieDe.get(r.id);
          const brut = Number(r.loyerTotal ?? 0) > 0 ? Number(r.loyerTotal) : Number(r.montantPaye ?? 0);
          const total = versEuros(brut, r.devise, madParEur);
          const menage = versEuros(Number(r.fraisMenage ?? 0), r.devise, madParEur);
          const canal = normaliseCanal(r.canal) ?? "autre";
          const plateforme = estCanalPlateforme(r.canal);
          const revenus = plateforme && total > 0 ? calculerRevenusPlateforme(prixBeds24DeRawData(r.rawData), total, menage > 0 ? menage : null, r.canal) : null;
          const loyer = revenus ? revenus.fraisChambre : menage > 0 && menage < total ? total - menage : total;
          const commissionSaisie = saisie?.commission != null ? Number(saisie.commission) : null;
          const commission = commissionSaisie ?? (plateforme ? (revenus?.fraisServiceHote ?? null) : 0);
          const net = loyerNet({ loyer, commission });
          const recuPar: RecuPar = saisie?.recu_par ?? (recuModernaParDefaut(canal, net) > 0 ? "moderna" : "proprietaire");
          const recuModerna = recuPar === "moderna" ? net : recuPar === "partage" ? Number(saisie?.montant_moderna ?? 0) : 0;
          return {
            reservationId: r.id,
            nom: r.nom,
            canal,
            arrivee: new Date(r.checkIn).toISOString().slice(0, 10),
            depart: new Date(r.checkOut).toISOString().slice(0, 10),
            loyer,
            commission,
            recuPar,
            recuModerna,
            recuSaisi: saisie?.recu_par != null,
            note: [r.notesPaiement, r.notes].filter(Boolean).join(" · ") || null,
          };
        });

      const depenses: LigneDepense[] = caisse
        .filter((d) => d.villaId === villa.id)
        .map((d) => ({ d, date: isoJourMaroc(new Date(d.createdAt)) }))
        .filter(({ d, date }) => date.slice(0, 7) === mois && !depenseAChargeDeModerna({ villaId: villa.id, description: d.description, jour: date }))
        .map(({ d, date }) => ({
          id: d.id,
          date,
          libelle: (d.description ?? "").trim() || (d.categorie === "jardinier" ? "Jardinage" : "Dépense pour le logement"),
          montant: versEuros(Number(d.montant), d.devise, madParEur),
        }));

      const sejoursIds = new Set(loyers.map((l) => l.reservationId));
      const dejaVerse = (versements.rows as { reservation_id: string; montant: string; devise: string }[])
        .filter((v) => sejoursIds.has(v.reservation_id))
        .reduce((s, v) => s + versEuros(Number(v.montant), v.devise, madParEur), 0);

      const releve = calculerReleve(loyers, depenses, dejaVerse) as ReleveVilla["releve"];
      return { villaId: villa.id, villa: villa.nom, proprietaire: villa.proprietaire, releve };
    })
    .filter((v) => v.releve.loyers.length > 0 || v.releve.depenses.length > 0);
}

type LigneCloture = { villa_id: string; mois: string; donnees: unknown; valide_le: string; valide_par: string | null; regle_le: string | null; regle_moyen: string | null };

const cloture = (l: LigneCloture): ClotureReleve => ({
  valideLe: new Date(l.valide_le).toISOString(),
  validePar: l.valide_par,
  regleLe: l.regle_le ? new Date(l.regle_le).toISOString() : null,
  regleMoyen: l.regle_moyen,
});

export async function relevesDuMois(mois: string): Promise<ReleveVilla[]> {
  const calcules = await calculerMois(mois);
  const res = await getDb().execute(sql`SELECT * FROM releves_proprietaire WHERE mois = ${mois}`);
  const figes = new Map((res.rows as LigneCloture[]).map((l) => [l.villa_id, l]));
  return calcules.map((v) => {
    const f = figes.get(v.villaId);
    return f ? { ...v, releve: f.donnees as ReleveVilla["releve"], cloture: cloture(f) } : { ...v, cloture: null };
  });
}

export async function releveVilla(villaId: string, mois: string) {
  return (await calculerMois(mois, villaId))[0] ?? null;
}

// Ce que voit le propriétaire : uniquement les mois validés par Moderna, tels que validés.
export async function relevesValides(villaId: string): Promise<{ mois: string; releve: ReleveVilla["releve"]; cloture: ClotureReleve }[]> {
  await assurerTablesReleve();
  const res = await getDb().execute(sql`SELECT * FROM releves_proprietaire WHERE villa_id = ${villaId}::uuid ORDER BY mois DESC LIMIT 12`);
  return (res.rows as LigneCloture[]).map((l) => ({ mois: l.mois, releve: l.donnees as ReleveVilla["releve"], cloture: cloture(l) }));
}
