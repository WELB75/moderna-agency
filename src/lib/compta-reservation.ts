import { petitDejOffert } from "@/lib/petit-dej-offert";
import { extrasRecusParDevise, PRIX_MAD, type PaiementExtra } from "@/lib/compta-reservation-format";
import { differenceInCalendarDays } from "date-fns";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, domaines, personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { codeDevise, getMadParEur } from "@/lib/devises";
import { VILLAS } from "@/lib/whatsapp-agent/villas";
import { menageInclusDansOffre } from "@/lib/equipe-villa-sofya";
import { estPayeParProprietaire, nbRepasCuisine, tarifMenageJournalier, TARIF_REPAS } from "@/lib/personnel-tarifs";
import {
  arrondir,
  convertir,
  deviseDesExtras,
  ventiler,
  type CategorieLigne,
  TARIFS_PAR_DEFAUT,
  type ContexteOptions,
  type CoutSejour,
  type TarifsOptions,
  type LigneFacture,
  type Ventilation,
  reparerSejourConverti,
} from "@/lib/compta-reservation-format";
import { convertirDetailNote, lireDetailNote } from "@/lib/compta-note";
import { paiementsExtrasDeLaReservation } from "@/lib/encaissements-db";
import { calculerRevenusPlateforme, estCanalPlateforme, prixBeds24DeRawData, transmisParPlateforme, type RevenusPlateforme, type TransmisPlateforme } from "@/lib/revenus-plateforme";
import { estProlongationConfirmee } from "@/lib/prolongations";

// Lignes facturées au client pour une réservation (le "devis détaillé" de la comptable). Table
// créée à la volée, comme acces_equipe et equipiers_tournees : pas de migration à lancer sur Neon.

let tablePrete: Promise<void> | null = null;

export function assurerTableLignes(): Promise<void> {
  if (!tablePrete) {
    tablePrete = (async () => {
      const db = getDb();
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS reservation_lignes (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
          categorie text NOT NULL DEFAULT 'autre',
          libelle text NOT NULL DEFAULT '',
          quantite numeric(10,2) NOT NULL DEFAULT 1,
          prix_unitaire numeric(10,2) NOT NULL DEFAULT 0,
          ordre integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS reservation_lignes_resa_idx ON reservation_lignes (reservation_id, ordre)`);
      // Devise propre à chaque ligne (EUR, MAD...) : NULL = devise de la réservation, donc rien ne
      // change pour les lignes existantes. Ajout non destructif, comme la table elle-même.
      await db.execute(sql`ALTER TABLE reservation_lignes ADD COLUMN IF NOT EXISTS devise text`);
      // Note libre par prestation (petit crayon de la carte), ajout non destructif.
      await db.execute(sql`ALTER TABLE reservation_lignes ADD COLUMN IF NOT EXISTS note text`);
      // Pièces jointes de la prestation (reçu, photo, facture), ajoutables avant tout encaissement.
      await db.execute(sql`ALTER TABLE reservation_lignes ADD COLUMN IF NOT EXISTS pieces_jointes jsonb NOT NULL DEFAULT '[]'::jsonb`);
      await db.execute(sql`ALTER TABLE reservation_lignes ADD COLUMN IF NOT EXISTS demande_auto boolean NOT NULL DEFAULT false`);
      await db.execute(sql`ALTER TABLE reservation_lignes ADD COLUMN IF NOT EXISTS mode_prevu text`);
      // Réservations marquées « soldées » à la main (virement reçu, ou envoyé au propriétaire) :
      // table à part pour ne pas toucher à reservations (pas de migration à lancer sur Neon).
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS reservation_soldes (
          reservation_id uuid PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
          solde_at timestamptz NOT NULL DEFAULT now(),
          par text
        )
      `);
    })().catch((err) => {
      tablePrete = null;
      throw err;
    });
  }
  return tablePrete;
}

type LigneBrute = { id: string; reservation_id: string; categorie: string; libelle: string; quantite: string; prix_unitaire: string; devise: string | null; note: string | null; pieces_jointes?: unknown; demande_auto?: boolean; mode_prevu?: string | null; loyer_total?: string | null; devise_paiement?: string | null };

// Toute lecture des lignes passe par ici : un séjour gonflé ×10 ou ×100 par l'ancien bouton de
// devise est ramené au loyer enregistré (voir reparerSejourConverti), partout à la fois.
function reparer(lignes: LigneFacture[], brute: LigneBrute | undefined): LigneFacture[] {
  if (!brute) return lignes;
  return reparerSejourConverti(lignes, brute.loyer_total != null ? Number(brute.loyer_total) : null, brute.devise_paiement || "EUR");
}

function versLigne(r: LigneBrute): LigneFacture {
  return {
    id: r.id,
    categorie: r.categorie as CategorieLigne,
    libelle: r.libelle,
    quantite: Number(r.quantite),
    prixUnitaire: Number(r.prix_unitaire),
    devise: r.devise ? r.devise : null,
    note: r.note ? r.note : null,
    piecesJointes: Array.isArray(r.pieces_jointes) ? r.pieces_jointes.filter((u): u is string => typeof u === "string") : [],
    demandeAuto: Boolean(r.demande_auto),
    modePrevu: r.mode_prevu === "especes" || r.mode_prevu === "virement" ? r.mode_prevu : null,
  };
}

export async function lignesDeLaReservation(reservationId: string): Promise<LigneFacture[]> {
  await assurerTableLignes();
  const res = await getDb().execute(sql`
    SELECT l.id, l.reservation_id, l.categorie, l.libelle, l.quantite, l.prix_unitaire, l.devise, l.note, l.pieces_jointes, l.demande_auto, l.mode_prevu, r.loyer_total, r.devise_paiement
    FROM reservation_lignes l LEFT JOIN reservations r ON r.id = l.reservation_id
    WHERE l.reservation_id = ${reservationId} ORDER BY l.ordre, l.created_at
  `);
  const rows = res.rows as LigneBrute[];
  return reparer(rows.map(versLigne), rows[0]);
}

export async function reservationEstSoldee(reservationId: string): Promise<boolean> {
  await assurerTableLignes();
  const res = await getDb().execute(sql`SELECT 1 FROM reservation_soldes WHERE reservation_id = ${reservationId} LIMIT 1`);
  return res.rows.length > 0;
}

export async function reservationsSoldees(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  await assurerTableLignes();
  const res = await getDb().execute(sql`SELECT reservation_id FROM reservation_soldes WHERE reservation_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  return new Set((res.rows as { reservation_id: string }[]).map((r) => r.reservation_id));
}

export async function lignesDesReservations(ids: string[]): Promise<Map<string, LigneFacture[]>> {
  const parResa = new Map<string, LigneFacture[]>();
  if (ids.length === 0) return parResa;
  await assurerTableLignes();
  const res = await getDb().execute(sql`
    SELECT l.id, l.reservation_id, l.categorie, l.libelle, l.quantite, l.prix_unitaire, l.devise, l.note, l.pieces_jointes, l.demande_auto, l.mode_prevu, r.loyer_total, r.devise_paiement
    FROM reservation_lignes l LEFT JOIN reservations r ON r.id = l.reservation_id
    WHERE l.reservation_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ORDER BY l.ordre, l.created_at
  `);
  const premiere = new Map<string, LigneBrute>();
  for (const r of res.rows as LigneBrute[]) {
    const liste = parResa.get(r.reservation_id) ?? [];
    liste.push(versLigne(r));
    parResa.set(r.reservation_id, liste);
    if (!premiere.has(r.reservation_id)) premiere.set(r.reservation_id, r);
  }
  for (const [id, liste] of parResa) parResa.set(id, reparer(liste, premiere.get(id)));
  return parResa;
}

type AffectationCompta = {
  role: "menage" | "cuisine";
  nom: string;
  moment: string;
  faitAt: Date | null;
  nbJours: number | null;
  avecDejeuner: boolean;
  // Cuisine repas par repas (null = ancienne règle jours x formule), voir nbRepasCuisine.
  nbRepas?: number | null;
  // Ménage jour par jour (null = ancienne règle jours x tarif).
  montantMenage?: number | null;
};
type DepenseCompta = { id: string; categorie: string | null; montant: string; devise: string; description: string | null };

// Détail d'une ligne qui ne coûte rien à l'agence : on rappelle le barème pour garder la trace de
// la prestation, sans l'ajouter aux frais.
function detailSansCout(raison: "proprietaire" | "offre", base: string, mad: number): string {
  return raison === "offre" ? `${base} · comprise dans l'offre du logement` : `${base} · barème ${mad} MAD réglé par le propriétaire`;
}

export function calculerCouts(e: {
  devise: string;
  nuits: number;
  domaineNom: string | null;
  nbChambres: number | null;
  madParEur: number;
  affectations: AffectationCompta[];
  depenses: DepenseCompta[];
  // Personnes payées directement par le propriétaire du logement (colonne de la villa) : leur
  // barème ne sort pas de la caisse agence, la ligne est donc comptée 0.
  payeParProprietaireNoms?: string[] | null;
  // Logement du séjour : sert à repérer les prestations comprises dans l'offre (Villa Sofya).
  villaId?: string | null;
}): CoutSejour[] {
  const { devise, nuits, madParEur, affectations, depenses } = e;
  // Pourquoi, le cas échéant, cette intervention ne coûte rien à l'agence. Mêmes règles que le
  // cash à prévoir de la fiche réservation et du dashboard, pour que les deux chiffres concordent.
  const sansCout = (a: AffectationCompta): CoutSejour["sansCoutAgence"] => {
    if (menageInclusDansOffre({ villaId: e.villaId ?? null, role: a.role, moment: a.moment })) return "offre";
    if (estPayeParProprietaire(e.payeParProprietaireNoms, a.nom)) return "proprietaire";
    return undefined;
  };
  const r = { domaineNom: e.domaineNom, nbChambres: e.nbChambres };
  const couts: CoutSejour[] = [];
  const ligneCaisse = (d: (typeof depenses)[number], categorie: CoutSejour["categorie"], libelle: string): CoutSejour => ({
    cle: `caisse-${d.id}`,
    categorie,
    libelle,
    montant: arrondir(convertir(Number(d.montant), d.devise, devise, madParEur)),
    montantOrigine: Number(d.montant),
    deviseOrigine: d.devise,
    reel: true,
    detail: d.description,
  });

  const depMenage = depenses.filter((d) => d.categorie === "femmes_menage");
  const depCuisine = depenses.filter((d) => d.categorie === "cuisinieres");
  const autres = depenses.filter((d) => d.categorie !== "femmes_menage" && d.categorie !== "cuisinieres");

  if (depMenage.length > 0) {
    for (const d of depMenage) couts.push(ligneCaisse(d, "menage", "Ménage"));
  } else {
    const faits = affectations.filter((a) => a.role === "menage");
    const tarif = tarifMenageJournalier({ domaineNom: r.domaineNom, nbChambres: r.nbChambres });
    for (const a of faits) {
      const jours = a.nbJours ?? 1;
      const mad = a.montantMenage != null ? a.montantMenage : jours * tarif;
      const sans = sansCout(a);
      couts.push({
        cle: `menage-${a.nom}-${a.moment}`,
        categorie: "menage",
        libelle: `Ménage · ${a.nom}${a.moment === "sejour" ? " (pendant le séjour)" : a.moment === "arrivee" ? " (gros ménage avant l'arrivée)" : ""}`,
        montant: sans ? 0 : arrondir(convertir(mad, "MAD", devise, madParEur)),
        montantOrigine: sans ? 0 : mad,
        deviseOrigine: "MAD",
        reel: false,
        detail: sans ? detailSansCout(sans, `${jours} j`, mad) : a.faitAt ? "barème, fait" : "barème, prévu",
        sansCoutAgence: sans,
      });
    }
  }

  if (depCuisine.length > 0) {
    for (const d of depCuisine) couts.push(ligneCaisse(d, "cuisine", "Cuisine"));
  } else {
    for (const a of affectations.filter((x) => x.role === "cuisine")) {
      const jours = a.nbJours ?? Math.max(1, nuits);
      const nbRepas = nbRepasCuisine(a, nuits);
      const mad = nbRepas * TARIF_REPAS;
      const sans = sansCout(a);
      const repas = a.nbRepas != null ? ", repas notés" : a.avecDejeuner ? ", petit-déj + déjeuner" : ", petit-déj";
      couts.push({
        cle: `cuisine-${a.nom}`,
        categorie: "cuisine",
        libelle: `Cuisine · ${a.nom}`,
        montant: sans ? 0 : arrondir(convertir(mad, "MAD", devise, madParEur)),
        montantOrigine: sans ? 0 : mad,
        deviseOrigine: "MAD",
        reel: false,
        detail: sans ? detailSansCout(sans, `${jours} j${repas}`, mad) : `${jours} j${repas} (barème)`,
        sansCoutAgence: sans,
      });
    }
  }

  for (const d of autres) couts.push(ligneCaisse(d, "caisse", d.description?.trim() || "Dépense de caisse"));
  return couts;
}

export type ComptaReservation = {
  reservationId: string;
  devise: string;
  nuits: number;
  loyerTotal: number | null;
  montantPaye: number | null;
  fraisMenage: number | null;
  moyenPaiement: string | null;
  notesPaiement: string | null;
  lignes: LigneFacture[];
  // Détail lu dans la note libre de la réservation (lib/compta-note.ts), proposé au pré-remplissage.
  lignesDeNote: LigneFacture[];
  ventilation: Ventilation;
  canal: string | null;
  // Airbnb / Booking.com seulement : nuitées, ménage, frais de service hôte, net (null si autre canal)
  revenus: RevenusPlateforme | null;
  revenusEnAttente: boolean; // canal Airbnb/Booking mais détail pas encore reçu de Beds24
  // Ce que la plateforme a écrit, tel quel (tarif par nuit, lignes, remarques du voyageur).
  transmis: TransmisPlateforme | null;
  soldeManuel: boolean;
};

// Coûts du séjour, sans double compte : pour le ménage et la cuisine, si la caisse contient déjà
// des dépenses rattachées à cette réservation dans la catégorie, ce sont elles qui font foi
// ("réel") ; sinon on retombe sur le barème de l'agence appliqué aux affectations (200 MAD par
// ménage fait, 100/200 MAD par jour de cuisine, 100/150 MAD à Noria) — "prévu" tant que rien n'est
// sorti de la caisse. Les autres dépenses de caisse liées à la réservation sont ajoutées telles quelles.
export async function chargerComptaReservation(reservationId: string, madParEurFourni?: number): Promise<ComptaReservation | null> {
  const db = getDb();
  const [r] = await db
    .select({
      id: reservations.id,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      loyerTotal: reservations.loyerTotal,
      montantPaye: reservations.montantPaye,
      fraisMenage: reservations.fraisMenage,
      notes: reservations.notes,
      devise: reservations.devisePaiement,
      moyenPaiement: reservations.moyenPaiement,
      notesPaiement: reservations.notesPaiement,
      canal: reservations.canal,
      rawData: reservations.rawData,
      domaineNom: domaines.nom,
      nbChambres: villas.nbChambres,
      villaId: reservations.villaId,
      villaType: villas.type,
      repasInclus: villas.repasInclusDansLoyer,
      payeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .leftJoin(domaines, eq(villas.domaineId, domaines.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) return null;

  const devise = r.devise || "EUR";
  const nuits = Math.max(0, differenceInCalendarDays(r.checkOut, r.checkIn));
  const madParEur = madParEurFourni ?? (await getMadParEur());
  const [lignes, soldeManuel] = await Promise.all([lignesDeLaReservation(reservationId), reservationEstSoldee(reservationId)]);

  const affectations = await db
    .select({
      role: personnel.role,
      nom: personnel.nom,
      moment: personnelAffectations.moment,
      faitAt: personnelAffectations.faitAt,
      nbJours: personnelAffectations.nbJours,
      avecDejeuner: personnelAffectations.avecDejeuner,
      nbRepas: personnelAffectations.nbRepas,
      montantMenage: personnelAffectations.montantMenage,
    })
    .from(personnelAffectations)
    .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
    .where(eq(personnelAffectations.reservationId, reservationId));

  const depenses = await db
    .select({
      id: cashEntries.id,
      categorie: cashEntries.categorie,
      montant: cashEntries.montant,
      devise: cashEntries.devise,
      description: cashEntries.description,
    })
    .from(cashEntries)
    .where(and(eq(cashEntries.reservationId, reservationId), eq(cashEntries.type, "depense")));

  const couts = calculerCouts({ devise, nuits, domaineNom: r.domaineNom, nbChambres: r.nbChambres, madParEur, affectations, depenses, payeParProprietaireNoms: r.payeParProprietaireNoms, villaId: r.villaId });

  const loyerTotal = r.loyerTotal != null ? Number(r.loyerTotal) : null;
  const montantPaye = r.montantPaye != null ? Number(r.montantPaye) : null;

  const plateforme = estCanalPlateforme(r.canal);
  const revenus = plateforme
    ? calculerRevenusPlateforme(
        prixBeds24DeRawData(r.rawData),
        loyerTotal,
        // Ménage non saisi sur la réservation : celui de la fiche du logement (Airbnb le facture
        // toujours au voyageur, Sanaa, 2026-11-04 : « il y a des frais de ménage sur Airbnb »).
        r.fraisMenage != null && Number(r.fraisMenage) > 0
          ? Number(r.fraisMenage)
          : convertir(tarifsOptionsLogement({ villaId: r.villaId, type: r.villaType ?? null, repasInclus: Boolean(r.repasInclus) }).menage ?? 0, "EUR", devise, madParEur),
        r.canal
      )
    : null;

  // Détail lu dans la note libre de la réservation, proposé à l'enregistrement du détail financier.
  const lu = lireDetailNote([r.notes, r.notesPaiement].filter(Boolean).join(" . "), nuits);
  const nc = lu ? convertirDetailNote(lu, loyerTotal, (m, d) => convertir(m, d, devise, madParEur)) : null;
  const lignesDeNote: LigneFacture[] = nc
    ? ([
        { categorie: "sejour", libelle: nuits > 0 ? `Séjour (${nuits} nuit${nuits > 1 ? "s" : ""})` : "Séjour", quantite: 1, prixUnitaire: nc.location },
        { categorie: "menage", libelle: "Frais de ménage de fin de séjour", quantite: 1, prixUnitaire: nc.menage },
        { categorie: "cuisine", libelle: "Service cuisinière", quantite: 1, prixUnitaire: nc.cuisine },
        { categorie: "menage_journalier", libelle: "Ménage pendant le séjour", quantite: 1, prixUnitaire: nc.menageExtra },
        { categorie: "piscine", libelle: "Piscine chauffée (pompe à chaleur)", quantite: 1, prixUnitaire: nc.pompeAChaleur },
      ] as LigneFacture[]).filter((l) => l.prixUnitaire > 0)
    : [];

  return {
    canal: r.canal,
    lignesDeNote,
    revenus,
    revenusEnAttente: plateforme && !revenus,
    transmis: plateforme ? transmisParPlateforme(r.rawData) : null,
    reservationId,
    devise,
    nuits,
    loyerTotal,
    montantPaye,
    fraisMenage: r.fraisMenage != null ? Number(r.fraisMenage) : null,
    moyenPaiement: r.moyenPaiement,
    notesPaiement: r.notesPaiement,
    lignes,
    soldeManuel,
    ventilation: ventiler({ devise, loyerTotal, montantPaye, lignes, couts, madParEur, soldeManuel, plateforme, extrasRecus: extrasRecusParDevise(lignes, await paiementsExtrasDeLaReservation(reservationId), devise, plateforme) }),
  };
}

// Prix des options d'un logement : le ménage de fin de séjour vient de la fiche tarifaire des
// logements (60 € ou 80 € selon la villa, 20 € en appartement, voir whatsapp-agent/villas.ts). La
// cuisinière et la piscine chauffée ne se facturent que sur les villas ; la cuisinière n'est pas
// proposée quand les repas sont déjà compris dans le loyer. Logement absent de la fiche : tarif
// selon son type.
// Villas où la femme de ménage est comprise dans le loyer (Kamel, 2026-11-03 : « la cuisinière n'est
// pas incluse dans la Villa Sofya, c'est la femme de ménage qui l'est »).
const VILLAS_MENAGE_INCLUS = ["bf33c8ba-2f65-4a09-bedd-870646fcdd08"]; // Villa Sofya

export function tarifsOptionsLogement(l: { villaId: string | null; type: "villa" | "appartement" | null; repasInclus: boolean }): TarifsOptions {
  const connu = l.villaId ? VILLAS.find((v) => v.id === l.villaId) : undefined;
  const type = connu?.type ?? l.type ?? "villa";
  if (type === "appartement") {
    return { menage: connu?.menage ?? 20, cuisine: null, cuisinePetitDej: null, cuisineDejeuner: null, cuisineIncluse: false, piscine: null, menageJournalier: 20, menageJournalierIncluse: false };
  }
  const inclus = l.villaId !== null && VILLAS_MENAGE_INCLUS.includes(l.villaId);
  return {
    ...TARIFS_PAR_DEFAUT,
    // Villa Sofya (Kamel, 2026-12-01) : plus aucun frais de ménage à facturer, tout est dans le loyer.
    menage: inclus ? 0 : (connu?.menage ?? TARIFS_PAR_DEFAUT.menage),
    menageFinIncluse: inclus,
    cuisineIncluse: l.repasInclus,
    // Villa Azur : petit-déjeuner offert, seul le déjeuner se facture.
    ...(petitDejOffert(l.villaId) ? { cuisinePetitDej: 0 } : {}),
    menageJournalierIncluse: l.villaId !== null && VILLAS_MENAGE_INCLUS.includes(l.villaId),
  };
}

// Devise dans laquelle les tarifs des options sont proposés : euros ou dirhams, rien d'autre (un
// séjour en dollars ou en livres facture ses extras sur place en dirhams).
export function deviseDesTarifs(devise: string | null | undefined): "EUR" | "MAD" {
  return codeDevise(devise) === "EUR" ? "EUR" : "MAD";
}

// Tarifs des options dans la devise voulue : le prix fixe en dirhams de PRIX_MAD, ou les euros tels quels.
export function tarifsEnDevise(t: TarifsOptions, devise: string): TarifsOptions {
  if (deviseDesTarifs(devise) === "EUR") return t;
  const c = (m: number | null) => (m === null ? null : (PRIX_MAD[m] ?? m));
  return { ...t, menage: c(t.menage) ?? t.menage, cuisine: c(t.cuisine), cuisinePetitDej: c(t.cuisinePetitDej), cuisineDejeuner: c(t.cuisineDejeuner), piscine: c(t.piscine), menageJournalier: c(t.menageJournalier) };
}

export type ContexteOptionsReservation = ContexteOptions & { montantPaye: number | null; devise: string; deviseTarifs: "EUR" | "MAD"; canal: string | null; plateforme: boolean };

// `deviseTarifs` : devise dans laquelle exprimer les tarifs des options (celle des extras) ; par
// défaut la devise de la réservation.
export async function chargerContexteOptions(reservationId: string, deviseTarifs?: string | null): Promise<ContexteOptionsReservation | null> {
  const [r] = await getDb()
    .select({
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      loyerTotal: reservations.loyerTotal,
      montantPaye: reservations.montantPaye,
      fraisMenage: reservations.fraisMenage,
      devise: reservations.devisePaiement,
      canal: reservations.canal,
      villaId: reservations.villaId,
      type: villas.type,
      repasInclus: villas.repasInclusDansLoyer,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!r) return null;
  const devise = r.devise || "EUR";
  const tarifs = tarifsEnDevise(tarifsOptionsLogement({ villaId: r.villaId, type: r.type ?? null, repasInclus: Boolean(r.repasInclus) }), deviseTarifs || devise);
  if (await estProlongationConfirmee(reservationId)) tarifs.menageFinDejaPaye = true;
  return {
    devise,
    canal: r.canal,
    plateforme: estCanalPlateforme(r.canal),
    nuits: Math.max(1, differenceInCalendarDays(r.checkOut, r.checkIn)),
    loyerTotal: r.loyerTotal != null ? Number(r.loyerTotal) : null,
    montantPaye: r.montantPaye != null ? Number(r.montantPaye) : null,
    fraisMenage: r.fraisMenage != null ? Number(r.fraisMenage) : null,
    deviseTarifs: deviseDesTarifs(deviseTarifs || devise),
    tarifs,
  };
}

// État renvoyé à la carte du tableau de bord (et à la fenêtre de note) : lignes, devise de la
// réservation (celle du loyer), devise des extras et tarifs des options dans cette devise.
// `deviseExtras` absente : celle des extras déjà saisis, sinon la devise de la réservation.
export type EtatOptions = {
  lignes: LigneFacture[];
  devise: string;
  deviseExtras: string;
  // Devise dans laquelle `tarifs` est exprimé (euros ou dirhams, prix fixes, aucune conversion).
  deviseTarifs: "EUR" | "MAD";
  canal: string | null;
  plateforme: boolean;
  tarifs: TarifsOptions;
  loyerTotal: number | null;
  montantPaye: number | null;
  fraisMenage: number | null;
  soldeManuel: boolean;
  // Paiements reçus extra par extra (lib/encaissements.ts).
  paiementsExtras: PaiementExtra[];
};

export async function etatOptionsReservation(reservationId: string, deviseExtras?: string | null): Promise<EtatOptions> {
  const [lignes, base, soldeManuel, paiementsExtras] = await Promise.all([
    lignesDeLaReservation(reservationId),
    chargerContexteOptions(reservationId),
    reservationEstSoldee(reservationId),
    paiementsExtrasDeLaReservation(reservationId),
  ]);
  if (!base) throw new Error("Réservation introuvable.");
  const extras = deviseExtras ? codeDevise(deviseExtras) : deviseDesExtras(lignes, base.devise, base.plateforme);
  const contexte = codeDevise(extras) === codeDevise(base.devise) ? base : await chargerContexteOptions(reservationId, extras);
  if (!contexte) throw new Error("Réservation introuvable.");
  return {
    lignes,
    devise: contexte.devise,
    deviseExtras: extras,
    deviseTarifs: contexte.deviseTarifs,
    canal: contexte.canal,
    plateforme: contexte.plateforme,
    tarifs: contexte.tarifs,
    loyerTotal: contexte.loyerTotal,
    montantPaye: contexte.montantPaye,
    fraisMenage: contexte.fraisMenage,
    soldeManuel,
    paiementsExtras,
  };
}
