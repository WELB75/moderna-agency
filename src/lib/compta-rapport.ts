import { extrasRecusParDevise } from "@/lib/compta-reservation-format";
import { differenceInCalendarDays } from "date-fns";
import { and, gte, inArray, lt, ne, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, domaines, personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { normaliseCanal } from "@/lib/canal";
import { periodeBounds } from "@/lib/caisse-periode";
import { paiementsExtrasDesReservations } from "@/lib/encaissements-db";
import { calculerCouts, lignesDesReservations, reservationsSoldees, tarifsOptionsLogement } from "@/lib/compta-reservation";
import {
  arrondir,
  convertir,
  ventiler,
  type CoutSejour,
  type LigneFacture,
  type Ventilation,
} from "@/lib/compta-reservation-format";
import { getMadParEur } from "@/lib/devises";
import { villaEstGeree } from "@/lib/domaines-actifs";
import { convertirDetailNote, lireDetailNote } from "@/lib/compta-note";
import { detailComptable, totalDetail, sommeDetails, type DetailComptable } from "@/lib/compta-detail";
import { calculerRevenusPlateforme, estCanalPlateforme, prixBeds24DeRawData, type RevenusPlateforme } from "@/lib/revenus-plateforme";

// Rapport comptable par réservation, pour la période de la comptable (11 du mois → 10 du suivant,
// voir caisse-periode.ts). Choix : une réservation compte dans la période où le client PART
// (séjour terminé, donc ménage et cuisine faits), pas celle de l'arrivée. Sont exclus les
// annulations, les blocages (propriétaire, travaux, famille) et les logements retirés de la gestion.
// Tout est ramené en euros (les dépenses sont saisies en dirhams) au taux du jour.

export type LigneRapport = {
  id: string;
  depart: Date;
  arrivee: Date;
  nuits: number;
  client: string;
  logement: string;
  canal: string;
  deviseOrigine: string;
  lignes: LigneFacture[];
  ventilation: Ventilation; // en euros
  facturation: { sejour: number; menage: number; options: number };
  detaille: boolean;
  notesPaiement: string | null;
  // Comment le séjour a été réglé (« Virement 1 500 € + Espèces 7 500 MAD »), tel que saisi.
  moyenPaiement: string | null;
  revenus: RevenusPlateforme | null; // Airbnb / Booking.com
  plateforme: boolean;
  // Les cinq montants demandés par la comptable, voir lib/compta-detail.ts.
  detail: DetailComptable;
};

export type RapportCompta = {
  lignes: LigneRapport[];
  madParEur: number;
  totaux: {
    facture: number;
    encaisse: number;
    reste: number;
    sejour: number;
    menage: number;
    options: number;
    coutMenage: number;
    coutCuisine: number;
    coutAutres: number;
    totalCouts: number;
    solde: number;
    nonDetailles: number;
  };
  plateformes: { nb: number; sansDetail: number; fraisChambre: number; fraisMenage: number; fraisService: number; net: number };
};

const sommeCouts = (couts: CoutSejour[], categorie: CoutSejour["categorie"]) =>
  arrondir(couts.filter((c) => c.categorie === categorie).reduce((s, c) => s + c.montant, 0));

// `type` : ne garder que les villas ou que les appartements (Kamel, 2026-12-05 : « scinder la
// section villa et appartement »). Sans lui, tous les logements.
export type TypeLogementCompta = "villa" | "appartement";

export function typeLogementCompta(v: string | null | undefined): TypeLogementCompta | null {
  return v === "villa" || v === "appartement" ? v : null;
}

export async function chargerRapportCompta(ancre: Date, type?: TypeLogementCompta | null): Promise<RapportCompta> {
  const db = getDb();
  const { debut, finExclusive } = periodeBounds(ancre);
  const madParEur = await getMadParEur();

  const resas = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        canal: reservations.canal,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        loyerTotal: reservations.loyerTotal,
        montantPaye: reservations.montantPaye,
        devise: reservations.devisePaiement,
        notesPaiement: reservations.notesPaiement,
        moyenPaiement: reservations.moyenPaiement,
        notes: reservations.notes,
        fraisMenage: reservations.fraisMenage,
        rawData: reservations.rawData,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        nbChambres: villas.nbChambres,
        domaineNom: domaines.nom,
        villaId: reservations.villaId,
        villaType: villas.type,
        repasInclus: villas.repasInclusDansLoyer,
        payeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
      })
      .from(reservations)
      .innerJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkOut, debut), lt(reservations.checkOut, finExclusive)))
  )
    .filter((r) => normaliseCanal(r.canal) !== "bloque" && villaEstGeree(r.villaNom))
    .filter((r) => !type || (r.villaType ?? "villa") === type)
    // Blocage saisi comme une réservation « Direct » (« Travaux Azur », sans loyer) : ce n'est pas
    // un séjour, il ne compte ni dans le nombre de séjours ni dans les lignes à compléter.
    .filter((r) => !(r.loyerTotal == null || Number(r.loyerTotal) === 0 ? /^\s*(travaux|blocage|propri[eé]taire|m[eé]nage|famille)(\s|$)/i.test(r.guestName ?? "") : false))
    .sort((a, b) => a.checkOut.getTime() - b.checkOut.getTime());

  const ids = resas.map((r) => r.id);
  const [lignesParResa, soldees, paiementsExtras] = await Promise.all([lignesDesReservations(ids), reservationsSoldees(ids), paiementsExtrasDesReservations(ids)]);

  const affectations = ids.length
    ? await db
        .select({
          reservationId: personnelAffectations.reservationId,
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
        .where(inArray(personnelAffectations.reservationId, ids))
    : [];

  const depenses = ids.length
    ? await db
        .select({
          reservationId: cashEntries.reservationId,
          id: cashEntries.id,
          categorie: cashEntries.categorie,
          montant: cashEntries.montant,
          devise: cashEntries.devise,
          description: cashEntries.description,
        })
        .from(cashEntries)
        .where(and(inArray(cashEntries.reservationId, ids), eq(cashEntries.type, "depense")))
    : [];

  const lignes: LigneRapport[] = resas.map((r) => {
    const devise = "EUR";
    const deviseOrigine = r.devise || "EUR";
    const nuits = Math.max(0, differenceInCalendarDays(r.checkOut, r.checkIn));
    const aEUR = (m: number) => arrondir(convertir(m, deviseOrigine, devise, madParEur));

    const lignesOrigine = lignesParResa.get(r.id) ?? [];
    // Chaque ligne est convertie depuis SA devise (celle de la réservation si elle n'en a pas).
    const lignesEur = lignesOrigine.map((l) => ({ ...l, devise: "EUR", prixUnitaire: arrondir(convertir(l.prixUnitaire, l.devise || deviseOrigine, devise, madParEur)) }));

    const couts = calculerCouts({
      devise,
      nuits,
      domaineNom: r.domaineNom,
      nbChambres: r.nbChambres,
      madParEur,
      affectations: affectations.filter((a) => a.reservationId === r.id),
      depenses: depenses.filter((d) => d.reservationId === r.id),
      payeParProprietaireNoms: r.payeParProprietaireNoms,
      villaId: r.villaId,
    });

    const loyer = r.loyerTotal != null ? aEUR(Number(r.loyerTotal)) : null;
    const ventilation = ventiler({
      devise,
      loyerTotal: loyer,
      montantPaye: r.montantPaye != null ? aEUR(Number(r.montantPaye)) : null,
      lignes: lignesEur,
      couts,
      soldeManuel: soldees.has(r.id),
      // Airbnb / Booking : le loyer est encaissé par la plateforme, seuls les extras restent dus.
      plateforme: estCanalPlateforme(r.canal),
      // Extras encaissés un par un : calculés sur les lignes d'origine, puis ramenés en euros.
      extrasRecus: [
        {
          devise,
          montant: arrondir(
            extrasRecusParDevise(lignesOrigine, paiementsExtras.get(r.id) ?? [], deviseOrigine, estCanalPlateforme(r.canal)).reduce((t, e) => t + convertir(e.montant, e.devise, devise, madParEur), 0)
          ),
        },
      ],
    });

    const parCat = (cat: string) => arrondir(lignesEur.filter((l) => l.categorie === cat).reduce((s, l) => s + l.quantite * l.prixUnitaire, 0));
    const detaille = lignesEur.length > 0;
    const totalDu = detaille ? ventilation.facture : (loyer ?? 0);
    const sejour = detaille ? parCat("sejour") : totalDu;
    const menage = detaille ? parCat("menage") : 0;

    const plateforme = estCanalPlateforme(r.canal);
    const revenus = plateforme
      ? calculerRevenusPlateforme(
          prixBeds24DeRawData(r.rawData),
          loyer,
          // Ménage non saisi : celui de la fiche du logement (en euros), voir compta-reservation.ts.
          r.fraisMenage != null && Number(r.fraisMenage) > 0
            ? aEUR(Number(r.fraisMenage))
            : (tarifsOptionsLogement({ villaId: r.villaId, type: r.villaType ?? null, repasInclus: Boolean(r.repasInclus) }).menage ?? null),
          r.canal
        )
      : null;

    return {
      revenus,
      plateforme,
      detail: detailComptable({
        lignes: lignesEur,
        loyerTotal: totalDu,
        revenus,
        // Rien de détaillé : on essaie de lire le détail dans la note de la réservation.
        note: (() => {
          if (detaille || revenus) return null;
          const lu = lireDetailNote([r.notes, r.notesPaiement].filter(Boolean).join(" . "), nuits);
          if (!lu) return null;
          const c = convertirDetailNote(lu, loyer, (m, d) => convertir(m, d, "EUR", madParEur));
          return { location: c.location, menage: c.menage, cuisine: c.cuisine, menageExtra: c.menageExtra, pompeAChaleur: c.pompeAChaleur };
        })(),
      }),
      id: r.id,
      depart: r.checkOut,
      arrivee: r.checkIn,
      nuits,
      client: r.guestName,
      logement: r.villaNumero && r.villaNumero !== "?" ? `${r.villaNom} (n°${r.villaNumero})` : (r.villaNom ?? "—"),
      canal: r.canal ?? "Direct",
      deviseOrigine,
      lignes: lignesEur,
      ventilation,
      facturation: { sejour, menage, options: arrondir(totalDu - sejour - menage) },
      detaille,
      notesPaiement: r.notesPaiement,
      moyenPaiement: r.moyenPaiement,
    };
  });

  const somme = (f: (l: LigneRapport) => number) => arrondir(lignes.reduce((s, l) => s + f(l), 0));
  const pf = lignes.filter((l) => l.plateforme);
  const avec = pf.filter((l) => l.revenus);
  return {
    plateformes: {
      nb: pf.length,
      sansDetail: pf.length - avec.length,
      fraisChambre: somme((l) => l.revenus?.fraisChambre ?? 0),
      fraisMenage: somme((l) => l.revenus?.fraisMenage ?? 0),
      fraisService: somme((l) => l.revenus?.fraisServiceHote ?? 0),
      net: somme((l) => l.revenus?.prixNetNuitees ?? 0),
    },
    lignes,
    madParEur,
    totaux: {
      facture: somme((l) => (l.detaille ? l.ventilation.facture : l.facturation.sejour)),
      encaisse: somme((l) => l.ventilation.encaisse),
      reste: somme((l) => l.ventilation.reste),
      sejour: somme((l) => l.facturation.sejour),
      menage: somme((l) => l.facturation.menage),
      options: somme((l) => l.facturation.options),
      coutMenage: somme((l) => sommeCouts(l.ventilation.couts, "menage")),
      coutCuisine: somme((l) => sommeCouts(l.ventilation.couts, "cuisine")),
      coutAutres: somme((l) => sommeCouts(l.ventilation.couts, "caisse")),
      totalCouts: somme((l) => l.ventilation.totalCouts),
      solde: somme((l) => l.ventilation.solde),
      nonDetailles: lignes.filter((l) => !l.detaille).length,
    },
  };
}

function csvCellule(v: string | number): string {
  const t = String(v);
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

// Séparateur point-virgule et virgule décimale : s'ouvre directement dans Excel en français.
export function rapportEnCsv(r: RapportCompta): string {
  const num = (n: number) => n.toFixed(2).replace(".", ",");
  const entetes = [
    "Départ", "Arrivée", "Nuits", "Client", "Logement", "Canal",
    "Séjour (EUR)", "Ménage facturé (EUR)", "Options (EUR)", "Total facturé (EUR)", "Encaissé (EUR)", "Reste (EUR)",
    "Frais ménage (EUR)", "Frais cuisine (EUR)", "Autres dépenses (EUR)", "Total frais (EUR)", "Encaissé moins frais (EUR)",
    "Détail renseigné", "Règlement",
    "Plateforme : frais de chambre (EUR)", "Plateforme : frais de ménage (EUR)", "Plateforme : frais de service hôte (EUR)", "Plateforme : prix net des nuitées (EUR)",
  ];
  const jour = (d: Date) => d.toISOString().slice(0, 10);
  const rows = r.lignes.map((l) => {
    const v = l.ventilation;
    return [
      jour(l.depart), jour(l.arrivee), l.nuits, l.client, l.logement, l.canal,
      num(l.facturation.sejour), num(l.facturation.menage), num(l.facturation.options),
      num(l.detaille ? v.facture : l.facturation.sejour), num(v.encaisse), num(v.reste),
      num(sommeCouts(v.couts, "menage")), num(sommeCouts(v.couts, "cuisine")), num(sommeCouts(v.couts, "caisse")),
      num(v.totalCouts), num(v.solde), l.detaille ? "oui" : "non", l.notesPaiement ?? "",
      l.revenus ? num(l.revenus.fraisChambre) : "", l.revenus ? num(l.revenus.fraisMenage) : "",
      l.revenus?.fraisServiceHote != null ? num(l.revenus.fraisServiceHote) : "", l.revenus?.prixNetNuitees != null ? num(l.revenus.prixNetNuitees) : "",
    ];
  });
  const t = r.totaux;
  rows.push([
    "TOTAL", "", "", "", "", "",
    num(t.sejour), num(t.menage), num(t.options), num(t.facture), num(t.encaisse), num(t.reste),
    num(t.coutMenage), num(t.coutCuisine), num(t.coutAutres), num(t.totalCouts), num(t.solde), "", "",
    num(r.plateformes.fraisChambre), num(r.plateformes.fraisMenage), num(r.plateformes.fraisService), num(r.plateformes.net),
  ]);
  return "﻿" + [entetes, ...rows].map((ligne) => ligne.map(csvCellule).join(";")).join("\r\n");
}

// « Réglé par » : qui a encaissé le séjour, en clair pour la comptable (rapprochement bancaire).
export function regleParTexte(l: Pick<LigneRapport, "plateforme" | "canal" | "moyenPaiement" | "ventilation">): string {
  if (l.plateforme) return /booking/i.test(l.canal) ? "Booking.com" : "Airbnb";
  const moyen = (l.moyenPaiement ?? "").trim();
  if (moyen) return moyen;
  return l.ventilation.encaisse > 0.009 ? "Moyen non précisé" : "Non encaissé";
}

// Récapitulatif par canal (Kamel, 2026-12-05 : « quelque chose de plus clair pour la comptable ») :
// la comptable rapproche les versements d'Airbnb et de Booking.com d'un côté, les encaissements
// directs de l'agence de l'autre. Une ligne par canal, avec la commission et le net attendu.
export type RecapCanal = { canal: "airbnb" | "booking" | "direct"; libelle: string; sejours: number; total: number; commission: number; net: number; encaisse: number; reste: number; commissionIncomplete: boolean };

export function recapParCanal(lignes: LigneRapport[]): RecapCanal[] {
  const groupes: { canal: RecapCanal["canal"]; libelle: string; garde: (l: LigneRapport) => boolean }[] = [
    { canal: "airbnb", libelle: "Airbnb", garde: (l) => l.plateforme && !/booking/i.test(l.canal) },
    { canal: "booking", libelle: "Booking.com", garde: (l) => l.plateforme && /booking/i.test(l.canal) },
    { canal: "direct", libelle: "Direct", garde: (l) => !l.plateforme },
  ];
  return groupes
    .map((g) => {
      const ls = lignes.filter(g.garde);
      const somme = (f: (l: LigneRapport) => number) => arrondir(ls.reduce((s, l) => s + f(l), 0));
      const total = somme((l) => totalDetail(l.detail));
      const commission = somme((l) => l.revenus?.fraisServiceHote ?? 0);
      return {
        canal: g.canal,
        libelle: g.libelle,
        sejours: ls.length,
        total,
        commission,
        net: arrondir(total - commission),
        encaisse: somme((l) => l.ventilation.encaisse),
        reste: somme((l) => l.ventilation.reste),
        commissionIncomplete: g.canal !== "direct" && ls.some((l) => l.revenus?.fraisServiceHote == null),
      };
    })
    .filter((g) => g.sejours > 0);
}

// Export Excel de la page « Comptabilité » : les cinq montants de la comptable par séjour.
export function detailEnCsv(r: RapportCompta): string {
  const num = (n: number) => n.toFixed(2).replace(".", ",");
  const entetes = [
    "Départ", "Arrivée", "Nuits", "Client", "Logement", "Canal",
    "Prix location sans extra (EUR)", "Prix frais de ménage check-out (EUR)", "Prix extra cuisinière (EUR)", "Prix extra ménage (EUR)", "Prix extra pompe à chaleur (EUR)", "Autres extras (EUR)", "Taxe de séjour et frais plateforme (EUR)",
    "Total (EUR)", "Encaissé (EUR)", "Reste (EUR)", "Commission plateforme (EUR)", "Net après commission (EUR)", "Réglé par", "Détail",
  ];
  const jour = (d: Date) => d.toISOString().slice(0, 10);
  const rows = r.lignes.map((l) => [
    jour(l.depart), jour(l.arrivee), l.nuits, l.client, l.logement, l.canal,
    num(l.detail.location), num(l.detail.menageCheckout), num(l.detail.cuisine), num(l.detail.menageExtra), num(l.detail.pompeAChaleur), num(l.detail.autresExtras), num(l.detail.taxes),
    num(totalDetail(l.detail)), num(l.ventilation.encaisse), num(l.ventilation.reste),
    l.revenus?.fraisServiceHote != null ? num(l.revenus.fraisServiceHote) : "", l.revenus?.fraisServiceHote != null ? num(arrondir(totalDetail(l.detail) - l.revenus.fraisServiceHote)) : "", regleParTexte(l),
    l.detail.source === "non_detaille" ? "non détaillé (loyer total)" : l.detail.source === "plateforme" ? "détail plateforme" : l.detail.source === "note" ? "déduit de la note (à vérifier)" : "détail saisi",
  ]);
  const t = sommeDetails(r.lignes.map((l) => l.detail));
  rows.push([
    "TOTAL", "", "", "", "", "",
    num(t.location), num(t.menageCheckout), num(t.cuisine), num(t.menageExtra), num(t.pompeAChaleur), num(t.autresExtras), num(t.taxes),
    num(totalDetail(t)), num(r.totaux.encaisse), num(r.totaux.reste), num(r.plateformes.fraisService), "", "", "",
  ]);
  return "\ufeff" + [entetes, ...rows].map((ligne) => ligne.map(csvCellule).join(";")).join("\r\n");
}
