import { and, asc, eq, gte, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, reservations, villas } from "@/db/schema";
import { estSejourDuProprietaire, isoJourMaroc } from "@/lib/bilan-proprietaire";
import { normaliseCanal } from "@/lib/canal";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { depensesAjoutees, reglagesDepenses } from "@/lib/depenses-releve-db";
import { codeDevise, getMadParEur, tauxPourUnEuro } from "@/lib/devises";
import { nowInMorocco } from "@/lib/now";
import { depenseAChargeDeModerna } from "@/lib/petit-dej-offert";
import { DEVISES_RELEVE, REGLES, arrondir, calculerReleve, encaisseurParDefaut, factureeParDefaut, loyerNet, type LigneDepense, type LigneRecette, type Paiement, type Releve, type ReleveEuros } from "@/lib/releve";
import { calculerRevenusPlateforme, estCanalPlateforme, prixBeds24DeRawData } from "@/lib/revenus-plateforme";
import { tarifsOptionsLogement } from "@/lib/compta-reservation";
import { assurerTableVersements } from "@/lib/versements-proprietaire-db";

export const PREMIER_MOIS_RELEVE = "2026-10";

export type ClotureReleve = { valideLe: string; validePar: string | null; regleLe: string | null; regleMoyen: string | null };
export type ReleveVilla = {
  villaId: string;
  villa: string;
  proprietaire: string | null;
  releve: Releve | ReleveEuros; // euros : validé avant le passage en dirhams
  notes: Record<string, string>; // note de chaque réservation, pour l'équipe seulement
  nonFacturees: LigneDepense[]; // dépenses du logement laissées hors du relevé, pour l'équipe seulement
  nouveauCalcul: Releve | null; // validé avec d'anciennes règles : ce que donneraient les règles actuelles
  cloture: ClotureReleve | null; // validé : `releve` est la copie figée à la validation
};
type MoisCalcule = Omit<ReleveVilla, "cloture" | "releve" | "nouveauCalcul"> & { releve: Releve };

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
        ALTER TABLE releve_loyers
          ADD COLUMN IF NOT EXISTS paiements jsonb,
          ADD COLUMN IF NOT EXISTS commission_origine numeric(12,2),
          ADD COLUMN IF NOT EXISTS valide_le timestamptz,
          ADD COLUMN IF NOT EXISTS valide_par text,
          ADD COLUMN IF NOT EXISTS menage_facture boolean,
          ADD COLUMN IF NOT EXISTS versement_exact boolean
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
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS releve_taux (
          mois text PRIMARY KEY,
          eur numeric(10,4) NOT NULL,
          usd numeric(10,4) NOT NULL,
          saisi_le timestamptz NOT NULL DEFAULT now(),
          saisi_par text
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

// Taux de référence du mois, saisi par la comptabilité : dirhams pour 1 euro et pour 1 dollar.
export type TauxMois = { eur: number; usd: number; par: string | null };
export async function tauxDuMois(mois: string): Promise<TauxMois | null> {
  await assurerTablesReleve();
  const res = await getDb().execute(sql`SELECT eur, usd, saisi_par FROM releve_taux WHERE mois = ${mois}`);
  const t = res.rows[0] as { eur: string; usd: string; saisi_par: string | null } | undefined;
  return t ? { eur: Number(t.eur), usd: Number(t.usd), par: t.saisi_par } : null;
}

// Dirhams pour une unité de chaque devise. Sans taux de référence pour le mois : 11 pour l'euro,
// taux du jour pour le dollar. La livre suit toujours le taux du jour, à partir de l'euro.
export async function tauxDirhams(reference: TauxMois | null): Promise<Record<string, number>> {
  const madParEur = reference?.eur ?? (await getMadParEur());
  const taux = await Promise.all(DEVISES_RELEVE.map(async (d) => [d, madParEur / ((await tauxPourUnEuro(d)) ?? 1)] as const));
  return { ...Object.fromEntries(taux), MAD: 1, EUR: madParEur, ...(reference ? { USD: reference.usd } : {}) };
}

const LIBELLES_PLATEFORME: Record<string, string> = { airbnb: "Airbnb", booking: "Booking", direct: "Direct" };

type SaisieLoyer = {
  reservation_id: string;
  recu_par: "proprietaire" | "moderna" | "partage" | null;
  montant_moderna: string | null; // ancienne saisie, en euros
  commission: string | null; // ancienne saisie, en euros
  commission_origine: string | null;
  paiements: Paiement[] | null;
  valide_le: string | null;
  valide_par: string | null;
  menage_facture: boolean | null; // ménage compris dans le versement, donc à déduire
  versement_exact: boolean | null; // saisi selon la règle du 2026-12-31 : ménage compris
};

// Tant que rien n'est validé : le loyer attendu, reçu par qui l'encaisse d'habitude (ou par qui la
// comptabilité l'avait déjà indiqué avant le passage en dirhams).
function paiementsProposes(saisie: SaisieLoyer | undefined, canal: string, net: number, devise: string, mad: (n: number, d: string) => number): Paiement[] {
  const ligne = (par: Paiement["par"], montant: number, d: string): Paiement => ({ par, montant, devise: d, moyen: "virement", mad: mad(montant, d) });
  if (saisie?.recu_par === "partage") {
    const moderna = Math.min(mad(Number(saisie.montant_moderna ?? 0), "EUR"), mad(net, devise));
    return [ligne("moderna", moderna, "MAD"), ligne("proprietaire", arrondir(mad(net, devise) - moderna), "MAD")];
  }
  return [ligne(saisie?.recu_par ?? encaisseurParDefaut(canal), net, devise)];
}

async function calculerMois(mois: string, villaId?: string): Promise<MoisCalcule[]> {
  await Promise.all([assurerTablesReleve(), assurerTableVersements()]);
  const db = getDb();
  const debut = new Date(`${mois}-01T00:00:00Z`);
  const fin = new Date(`${decalerMois(mois, 1)}-01T00:00:00Z`);
  // Les dépenses ont un vrai horodatage : on élargit d'un jour puis on filtre sur le jour marocain.
  const jour = 86400000;
  const reference = await tauxDuMois(mois);
  const [taux, reglages, ajoutees] = await Promise.all([tauxDirhams(reference), reglagesDepenses(), depensesAjoutees({ mois, villaId })]);
  const mad = (n: number, d: string) => arrondir(n * (taux[d] ?? taux.EUR));
  // Le taux de référence s'applique aussi aux recettes déjà validées, tant que le relevé ne l'est pas.
  const auTauxDuMois = (p: Paiement): Paiement => (reference && (p.devise === "EUR" || p.devise === "USD") ? { ...p, mad: mad(p.montant, p.devise) } : p);
  // Dépenses dont la vraie date tombe dans le mois, même saisies bien après.
  const redatees = [...reglages].filter(([, r]) => r.date?.slice(0, 7) === mois).map(([id]) => id);
  const [listeVillas, resas, caisse] = await Promise.all([
    db.select({ id: villas.id, nom: villas.nom, proprietaire: villas.proprietaireNom, type: villas.type, repasInclus: villas.repasInclusDansLoyer }).from(villas).where(villaId ? eq(villas.id, villaId) : undefined).orderBy(asc(villas.nom)),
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
    // Toutes les caisses et toutes les catégories : le tri facturé / non facturé se fait plus bas.
    db
      .select({ id: cashEntries.id, villaId: cashEntries.villaId, categorie: cashEntries.categorie, caisse: cashEntries.caisse, montant: cashEntries.montant, devise: cashEntries.devise, description: cashEntries.description, photoUrls: cashEntries.photoUrls, createdAt: cashEntries.createdAt })
      .from(cashEntries)
      .where(
        and(
          eq(cashEntries.type, "depense"),
          villaId ? eq(cashEntries.villaId, villaId) : isNotNull(cashEntries.villaId),
          or(
            and(gte(cashEntries.createdAt, new Date(debut.getTime() - jour)), lt(cashEntries.createdAt, new Date(fin.getTime() + jour))),
            redatees.length > 0 ? inArray(cashEntries.id, redatees) : undefined
          )
        )
      )
      .orderBy(asc(cashEntries.createdAt)),
  ]);

  const ids = resas.map((r) => r.id);
  const liste = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
  const [saisies, versements] = ids.length
    ? await Promise.all([
        db.execute(sql`SELECT reservation_id, recu_par, montant_moderna, commission, commission_origine, paiements, valide_le, valide_par, menage_facture, versement_exact FROM releve_loyers WHERE reservation_id IN (${liste})`),
        db.execute(sql`SELECT reservation_id, montant, devise FROM versements_proprietaire WHERE reservation_id IN (${liste})`),
      ])
    : [{ rows: [] }, { rows: [] }];
  const saisieDe = new Map((saisies.rows as SaisieLoyer[]).map((s) => [s.reservation_id, s]));

  return listeVillas
    .map((villa) => {
      // Ménage de la fiche du logement (en euros), quand ni la plateforme ni la réservation ne le donnent.
      const menageFiche = tarifsOptionsLogement({ villaId: villa.id, type: villa.type ?? null, repasInclus: Boolean(villa.repasInclus) }).menage ?? 0;
      const notes: Record<string, string> = {};
      const depenses: LigneDepense[] = [];
      const nonFacturees: LigneDepense[] = [];
      const recettes: LigneRecette[] = resas
        .filter((r) => r.villaId === villa.id)
        .filter((r) => !sejourSansVoyageur({ canal: r.canal, guestName: r.nom }) && normaliseCanal(r.canal) !== "bloque")
        .filter((r) => !estSejourDuProprietaire(r.nom, villa.proprietaire, Number(r.loyerTotal ?? 0) > 0))
        .map((r) => {
          const saisie = saisieDe.get(r.id);
          const devise = codeDevise(r.devise);
          const total = Number(r.loyerTotal ?? 0) > 0 ? Number(r.loyerTotal) : Number(r.montantPaye ?? 0);
          const menage = Number(r.fraisMenage ?? 0);
          const canal = normaliseCanal(r.canal);
          const plateforme = estCanalPlateforme(r.canal);
          const revenus = plateforme && total > 0 ? calculerRevenusPlateforme(prixBeds24DeRawData(r.rawData), total, menage > 0 ? menage : arrondir(mad(menageFiche, "EUR") / (taux[devise] ?? taux.EUR)), r.canal) : null;
          const loyer = arrondir(revenus ? revenus.fraisChambre : menage > 0 && menage < total ? total - menage : total);
          const commissionSaisie =
            saisie?.commission_origine != null ? Number(saisie.commission_origine) : saisie?.commission != null ? arrondir(mad(Number(saisie.commission), "EUR") / (taux[devise] ?? taux.EUR)) : null;
          const commission = commissionSaisie ?? (plateforme ? (revenus?.fraisServiceHote ?? null) : canal === "direct" ? 0 : null);
          const net = loyerNet({ loyer, commission });
          const note = [r.notesPaiement, r.notes].filter(Boolean).join(" · ");
          if (note) notes[r.id] = note;
          // Airbnb et Booking versent le loyer et le ménage ensemble. Un ménage seulement repris de la
          // fiche du logement reste à confirmer : il n'est pas déduit tant que ce n'est pas coché.
          const menageSejour = revenus ? arrondir(revenus.fraisMenage) : 0;
          const menageConfirme = menageSejour > 0 && (revenus?.origineMenage === "plateforme" || menage > 0);
          // Airbnb verse aussi ses autres frais (voyageur en plus, par exemple) ; sur Booking ce sont des taxes.
          const attendu = arrondir(net + menageSejour + (canal === "airbnb" ? (revenus?.autresFrais ?? 0) : 0));
          const menageInclus = menageSejour > 0 && (saisie?.menage_facture ?? menageConfirme);
          // Saisies d'avant le 2026-12-31, faites hors ménage : on rajoute le ménage dans la même devise.
          const aVerifier = saisie?.paiements != null && !saisie.versement_exact && menageConfirme && menageInclus;
          let paiements = saisie?.paiements?.map(auTauxDuMois) ?? paiementsProposes(saisie, canal, attendu, devise, mad);
          if (aVerifier) {
            const cible = Math.max(0, paiements.findIndex((p) => p.par === "proprietaire"));
            paiements = paiements.map((p, i) => {
              if (i !== cible) return p;
              const ajout = mad(menageSejour, devise);
              return { ...p, montant: arrondir(p.montant + ajout / (taux[p.devise] ?? taux.EUR)), mad: arrondir(p.mad + ajout) };
            });
          }
          if (menageSejour > 0) {
            const facturee = menageInclus;
            (facturee ? depenses : nonFacturees).push({
              id: `menage-${r.id}`,
              date: new Date(r.checkOut).toISOString().slice(0, 10),
              libelle: `Ménage du séjour de ${r.nom}`,
              categorie: `Ménage ${LIBELLES_PLATEFORME[canal]}`,
              caisse: null,
              photos: [],
              mad: mad(menageSejour, devise),
              menageDe: r.id,
            });
          }
          return {
            reservationId: r.id,
            nom: r.nom,
            plateforme: LIBELLES_PLATEFORME[canal] ?? r.canal?.trim() ?? "Autre",
            arrivee: new Date(r.checkIn).toISOString().slice(0, 10),
            depart: new Date(r.checkOut).toISOString().slice(0, 10),
            devise,
            loyer,
            commission,
            net,
            netMad: mad(net, devise),
            attendu,
            attenduMad: mad(attendu, devise),
            paiements,
            recu: saisie?.paiements != null,
            menage: menageSejour,
            menageConfirme,
            menageInclus,
            aVerifier,
            valideLe: saisie?.valide_le && !aVerifier ? new Date(saisie.valide_le).toISOString() : null,
            validePar: saisie?.valide_par ?? null,
          };
        });

      for (const d of caisse) {
        if (d.villaId !== villa.id) continue;
        const reglage = reglages.get(d.id);
        const date = reglage?.date ?? isoJourMaroc(new Date(d.createdAt));
        if (date.slice(0, 7) !== mois) continue;
        const facturee =
          reglage?.facturee ?? (factureeParDefaut({ categorie: d.categorie, description: d.description, jour: date }) && !depenseAChargeDeModerna({ villaId: villa.id, description: d.description, jour: date }));
        (facturee ? depenses : nonFacturees).push({
          id: d.id,
          date,
          libelle: (d.description ?? "").trim() || (d.categorie === "jardinier" ? "Jardinage" : "Dépense pour le logement"),
          categorie: d.categorie ?? "personnel",
          caisse: d.caisse,
          photos: d.photoUrls ?? [],
          mad: mad(Number(d.montant), codeDevise(d.devise)),
        });
      }
      for (const d of ajoutees) {
        if (d.villaId === villa.id) depenses.push({ id: d.id, date: d.date, libelle: d.description || d.type, categorie: d.type, caisse: null, par: d.par, photos: d.photos, mad: mad(d.montant, d.devise) });
      }
      depenses.sort((a, b) => a.date.localeCompare(b.date));
      nonFacturees.sort((a, b) => a.date.localeCompare(b.date));

      const sejoursIds = new Set(recettes.map((l) => l.reservationId));
      const dejaVerse = (versements.rows as { reservation_id: string; montant: string; devise: string }[])
        .filter((v) => sejoursIds.has(v.reservation_id))
        .reduce((s, v) => s + mad(Number(v.montant), codeDevise(v.devise)), 0);

      return { villaId: villa.id, villa: villa.nom, proprietaire: villa.proprietaire, releve: calculerReleve(recettes, depenses, dejaVerse), notes, nonFacturees };
    })
    .filter((v) => v.releve.recettes.length > 0 || v.releve.depenses.length > 0 || v.nonFacturees.length > 0);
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
    return f ? { ...v, releve: f.donnees as ReleveVilla["releve"], nonFacturees: [], nouveauCalcul: (f.donnees as Partial<Releve>).regles === REGLES || (f.donnees as Partial<Releve>).balance === v.releve.balance ? null : v.releve, cloture: cloture(f) } : { ...v, nouveauCalcul: null, cloture: null };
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

// Un mois validé est figé : plus aucune recette ni dépense n'y entre ou n'en sort.
export async function moisEstValide(villaId: string, mois: string): Promise<boolean> {
  await assurerTablesReleve();
  const res = await getDb().execute(sql`SELECT 1 FROM releves_proprietaire WHERE villa_id = ${villaId}::uuid AND mois = ${mois}`);
  return res.rows.length > 0;
}

// Hébergements sans séjour ni dépense dans le mois : absents de la liste, mais on doit pouvoir leur
// ajouter une dépense (pisciniste d'une villa vide, par exemple).
export async function hebergementsSansReleve(presents: string[]): Promise<{ id: string; nom: string }[]> {
  const liste = await getDb().select({ id: villas.id, nom: villas.nom }).from(villas).orderBy(asc(villas.nom));
  return liste.filter((v) => !presents.includes(v.id));
}
