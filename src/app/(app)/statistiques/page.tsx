import { and, asc, eq, gte, isNotNull, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { villas, domaines, reservations, cashEntries } from "@/db/schema";
import { logementEstIntegre } from "@/lib/domaines-actifs";
import {
  anneeEnd,
  anneeStart,
  logementDansPerimetre,
  montantProrata,
  nuiteesDansLeMois,
  parseTypeStats,
  versEuros,
} from "@/lib/logement-stats";
import { getMadParEur } from "@/lib/devises";
import { StatistiquesTable, type LogementMoisStats, type LogementStatsRow } from "@/components/app/statistiques-table";
import { StatistiquesCharts, type PortfolioMoisStats } from "@/components/app/statistiques-charts";
import { PerformanceEtActions } from "@/components/app/performance-et-actions";
import { StatistiquesCanauxLogements, type CanalStats, type LogementAnneeStats } from "@/components/app/statistiques-canaux-logements";
import { normaliseCanal, type CanalKey } from "@/lib/canal";
import { StatistiquesTypeTabs } from "@/components/app/statistiques-type-tabs";
import { StatistiquesNavMois } from "@/components/app/statistiques-nav-mois";
import { getUnreadChatCount } from "@/lib/actions/chat";
import { StatistiquesIndicateurs } from "@/components/app/statistiques-indicateurs";
import { calculerIndicateurs, type ReservationStats } from "@/lib/stats-avancees";
import { calculerRevenusPlateforme, prixBeds24DeRawData } from "@/lib/revenus-plateforme";
import { demandesServices } from "@/db/schema-services";
import { assurerColonnesExtras } from "@/lib/extras-paiement";
import { inArray } from "drizzle-orm";
import { statsEspaceVoyageur } from "@/lib/sejour-evenements";
import { StatistiquesEspaceVoyageur } from "@/components/app/statistiques-espace-voyageur";

export default async function StatistiquesPage({
  searchParams,
}: {
  searchParams: Promise<{ annee?: string; mois?: string; type?: string; jours?: string }>;
}) {
  const { annee, mois, type, jours } = await searchParams;
  const joursEspace = [30, 90, 365].includes(Number(jours)) ? Number(jours) : 90;
  const perimetre = parseTypeStats(type);
  const unreadChatCount = await getUnreadChatCount();
  const maintenant = new Date();
  const anneeDemandee = Math.trunc(Number(annee));
  const year = anneeDemandee >= 2020 && anneeDemandee <= 2100 ? anneeDemandee : maintenant.getFullYear();
  const moisDemande = Math.trunc(Number(mois));
  const moisChoisi = moisDemande >= 1 && moisDemande <= 12 ? moisDemande - 1 : maintenant.getMonth();
  const db = getDb();
  const madParEur = await getMadParEur();

  const debutAnnee = anneeStart(year);
  const finAnneeExclusive = anneeEnd(year);

  // Même périmètre que Hébergements (logementEstIntegre) : villas des domaines actifs + appartements
  // reliés à Beds24 — avant le 2026-11-02 la page ne voyait que les villas, les appartements
  // (domaine Noria, masqué) n'y figuraient pas. Puis filtre Villas / Appartements / Total.
  const allVillas = (
    await db
      .select({
        id: villas.id,
        nom: villas.nom,
        numero: villas.numero,
        type: villas.type,
        beds24RoomId: villas.beds24RoomId,
        domaineNom: domaines.nom,
      })
      .from(villas)
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .orderBy(asc(villas.type), asc(domaines.nom), asc(villas.numero))
  ).filter((v) => logementEstIntegre(v) && logementDansPerimetre(v.type, perimetre));
  const villaIds = new Set(allVillas.map((v) => v.id));

  // Réservations qui touchent l'année demandée, même partiellement (à cheval sur décembre/janvier) —
  // c'est nuiteesDansLeMois/montantProrata plus bas qui se chargent de ne compter que les nuits
  // réellement dans l'année.
  const reservationsAnnee = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        villaId: reservations.villaId,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        createdAt: reservations.createdAt,
        loyerTotal: reservations.loyerTotal,
        montantPaye: reservations.montantPaye,
        fraisMenage: reservations.fraisMenage,
        devisePaiement: reservations.devisePaiement,
        canal: reservations.canal,
        rawData: reservations.rawData,
      })
      .from(reservations)
      .where(and(ne(reservations.status, "annulee"), lt(reservations.checkIn, finAnneeExclusive), isNotNull(reservations.villaId)))
  ).filter((r) => r.villaId && villaIds.has(r.villaId) && new Date(r.checkOut) > debutAnnee);

  const depensesAnnee = (
    await db
      .select({
        villaId: cashEntries.villaId,
        montant: cashEntries.montant,
        devise: cashEntries.devise,
        createdAt: cashEntries.createdAt,
      })
      .from(cashEntries)
      .where(and(eq(cashEntries.type, "depense"), gte(cashEntries.createdAt, debutAnnee), lt(cashEntries.createdAt, finAnneeExclusive)))
  ).filter((d) => d.villaId && villaIds.has(d.villaId));

  function moisVide(): LogementMoisStats {
    return { nuitees: 0, ca: 0, encaisse: 0, depenses: 0, tresorerie: 0 };
  }

  const statsParVilla = new Map<string, LogementMoisStats[]>();
  for (const v of allVillas) {
    statsParVilla.set(v.id, Array.from({ length: 12 }, moisVide));
  }

  // Le loyer/montant payé ne vient jamais automatiquement de Superhote : leur iCal ne transmet
  // pas les prix (limitation du format), donc ces champs ne se remplissent que par saisie
  // manuelle ou par l'import du CSV Superhote (qui, lui, couvre tous les canaux — Direct, Airbnb,
  // Booking.com — pas seulement ce que Kamel encaisse en direct). Le bandeau qui prévenait d'un CA
  // sous-estimé (réservations sans loyer) a été retiré à la demande de Kamel, 2026-11-01.
  const CANAUX: CanalKey[] = ["airbnb", "booking", "direct", "autre", "bloque"];
  const canalVide = () => ({ nuitees: 0, ca: 0 });
  const parCanal = Object.fromEntries(CANAUX.map((c) => [c, { resas: 0, nuitees: 0, ca: 0 }])) as Record<CanalKey, CanalStats>;
  const anneeParVilla = new Map<string, LogementAnneeStats>(
    allVillas.map((v) => [
      v.id,
      {
        villaId: v.id,
        nom: v.nom,
        nuitees: 0,
        nuitsDisponibles: Math.round((finAnneeExclusive.getTime() - debutAnnee.getTime()) / 86_400_000),
        resas: 0,
        ca: 0,
        canaux: Object.fromEntries(CANAUX.map((c) => [c, canalVide()])) as LogementAnneeStats["canaux"],
      },
    ])
  );

  for (const r of reservationsAnnee) {
    if (!r.villaId) continue;
    const mois = statsParVilla.get(r.villaId);
    if (!mois) continue;
    const canal = normaliseCanal(r.canal);
    const annee = anneeParVilla.get(r.villaId)!;
    let nuitsAnnee = 0;
    const checkIn = new Date(r.checkIn);
    const checkOut = new Date(r.checkOut);
    const loyerTotal = r.loyerTotal ? Number(r.loyerTotal) : 0;
    const montantPaye = r.montantPaye ? Number(r.montantPaye) : 0;
    for (let m = 0; m < 12; m++) {
      const nuits = nuiteesDansLeMois(checkIn, checkOut, year, m);
      if (nuits <= 0) continue;
      mois[m].nuitees += nuits;
      nuitsAnnee += nuits;
      annee.nuitees += nuits;
      annee.canaux[canal].nuitees += nuits;
      parCanal[canal].nuitees += nuits;
      if (loyerTotal > 0) {
        const ca = versEuros(montantProrata(loyerTotal, checkIn, checkOut, year, m), r.devisePaiement, madParEur);
        mois[m].ca += ca;
        annee.ca += ca;
        annee.canaux[canal].ca += ca;
        parCanal[canal].ca += ca;
      }
      if (montantPaye > 0) {
        mois[m].encaisse += versEuros(montantProrata(montantPaye, checkIn, checkOut, year, m), r.devisePaiement, madParEur);
      }
    }
    if (nuitsAnnee > 0) {
      annee.resas += 1;
      parCanal[canal].resas += 1;
    }
  }

  for (const d of depensesAnnee) {
    if (!d.villaId) continue;
    const mois = statsParVilla.get(d.villaId);
    if (!mois) continue;
    const m = new Date(d.createdAt).getMonth();
    mois[m].depenses += versEuros(Number(d.montant), d.devise, madParEur);
  }

  for (const mois of statsParVilla.values()) {
    for (const m of mois) {
      m.tresorerie = m.encaisse - m.depenses;
    }
  }

  const rows: LogementStatsRow[] = allVillas.map((v) => ({
    villaId: v.id,
    nom: v.nom,
    numero: v.numero,
    domaineNom: v.domaineNom,
    mois: statsParVilla.get(v.id)!,
  }));

  // Vue d'ensemble du portefeuille (CA + taux d'occupation) au-dessus du détail par logement —
  // le taux d'occupation rapporte les nuitées réellement vendues au nombre de nuits disponibles
  // ce mois-là (nb de logements gérés × jours du mois), pas juste un compte brut de nuitées.
  const portfolioMois: PortfolioMoisStats[] = Array.from({ length: 12 }, (_, m) => {
    const joursDansLeMois = new Date(year, m + 1, 0).getDate();
    const nuitsDisponibles = allVillas.length * joursDansLeMois;
    let ca = 0;
    let nuitees = 0;
    for (const v of allVillas) {
      const stats = statsParVilla.get(v.id)![m];
      ca += stats.ca;
      nuitees += stats.nuitees;
    }
    return { ca, tauxOccupation: nuitsDisponibles > 0 ? (nuitees / nuitsDisponibles) * 100 : 0 };
  });

  // Même calcul pour l'année précédente (CA et taux d'occupation du portefeuille), superposé en
  // autre couleur sur les graphiques d'ensemble. Une seule requête de plus, pas de détail par logement.
  const anneePrec = year - 1;
  const debutPrec = anneeStart(anneePrec);
  const finPrecExclusive = anneeEnd(anneePrec);
  const reservationsPrec = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        villaId: reservations.villaId,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        createdAt: reservations.createdAt,
        loyerTotal: reservations.loyerTotal,
        fraisMenage: reservations.fraisMenage,
        devisePaiement: reservations.devisePaiement,
        canal: reservations.canal,
        rawData: reservations.rawData,
      })
      .from(reservations)
      .where(and(ne(reservations.status, "annulee"), lt(reservations.checkIn, finPrecExclusive), isNotNull(reservations.villaId)))
  ).filter((r) => r.villaId && villaIds.has(r.villaId) && new Date(r.checkOut) > debutPrec);
  const portfolioMoisPrec: PortfolioMoisStats[] = Array.from({ length: 12 }, (_, m) => {
    const joursDansLeMois = new Date(anneePrec, m + 1, 0).getDate();
    const nuitsDisponibles = allVillas.length * joursDansLeMois;
    let ca = 0;
    let nuitees = 0;
    for (const r of reservationsPrec) {
      const checkIn = new Date(r.checkIn);
      const checkOut = new Date(r.checkOut);
      const nuits = nuiteesDansLeMois(checkIn, checkOut, anneePrec, m);
      if (nuits <= 0) continue;
      nuitees += nuits;
      const loyerTotal = r.loyerTotal ? Number(r.loyerTotal) : 0;
      if (loyerTotal > 0) ca += versEuros(montantProrata(loyerTotal, checkIn, checkOut, anneePrec, m), r.devisePaiement, madParEur);
    }
    return { ca, tauxOccupation: nuitsDisponibles > 0 ? (nuitees / nuitsDisponibles) * 100 : 0 };
  });

  // Indicateurs avancés (CA brut / net, commissions, ADR, RevPAR, drill-down) — voir lib/stats-avancees.ts.
  // Extras : demandes de services confirmées ou payées, en dirhams, rattachées à la réservation.
  await assurerColonnesExtras();
  const idsAnnee = reservationsAnnee.map((r) => r.id);
  const extrasParResa = new Map<string, number>();
  if (idsAnnee.length > 0) {
    const extras = await db
      .select({ reservationId: demandesServices.reservationId, montantMad: demandesServices.montantMad, statut: demandesServices.statut })
      .from(demandesServices)
      .where(inArray(demandesServices.reservationId, idsAnnee));
    for (const e of extras) {
      if (!e.montantMad || (e.statut !== "confirmee" && e.statut !== "terminee")) continue;
      extrasParResa.set(e.reservationId, (extrasParResa.get(e.reservationId) ?? 0) + e.montantMad);
    }
  }
  const nomVilla = new Map(allVillas.map((v) => [v.id, v.nom]));
  const versStats = (r: (typeof reservationsAnnee)[number] | (typeof reservationsPrec)[number], extras: Map<string, number>): ReservationStats => {
    const loyer = r.loyerTotal ? Number(r.loyerTotal) : null;
    const fraisMenage = r.fraisMenage ? Number(r.fraisMenage) : null;
    const revenus = loyer && loyer > 0 ? calculerRevenusPlateforme(prixBeds24DeRawData(r.rawData), loyer, fraisMenage, r.canal) : null;
    return {
      id: r.id,
      guestName: r.guestName,
      villaId: r.villaId as string,
      villaNom: nomVilla.get(r.villaId as string) ?? "",
      checkIn: new Date(r.checkIn),
      checkOut: new Date(r.checkOut),
      createdAt: r.createdAt ? new Date(r.createdAt) : null,
      loyerTotal: loyer,
      devisePaiement: r.devisePaiement,
      canal: normaliseCanal(r.canal),
      commission: revenus?.fraisServiceHote ?? null,
      menageFacture: revenus ? revenus.fraisMenage : fraisMenage && loyer && fraisMenage < loyer ? fraisMenage : 0,
      extrasMad: extras.get(r.id) ?? 0,
    };
  };
  const indicateurs = calculerIndicateurs(
    reservationsAnnee.filter((r) => normaliseCanal(r.canal) !== "bloque").map((r) => versStats(r, extrasParResa)),
    year,
    allVillas.length,
    madParEur
  );
  const indicateursPrec = calculerIndicateurs(
    reservationsPrec.filter((r) => normaliseCanal(r.canal) !== "bloque").map((r) => versStats(r, new Map())),
    anneePrec,
    allVillas.length,
    madParEur
  );

  const statsEspace = await statsEspaceVoyageur(joursEspace).catch(() => null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Statistiques</h1>
        <p className="text-sm text-muted-foreground">Nuitées, chiffre d&apos;affaires, trésorerie et dépenses par logement, mois par mois</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatistiquesTypeTabs type={perimetre} year={year} month={moisChoisi} />
        <StatistiquesNavMois annee={year} mois={moisChoisi} type={perimetre} maintenant={maintenant} />
      </div>

      <PerformanceEtActions now={maintenant} annee={year} mois={moisChoisi} unreadChatCount={unreadChatCount} perimetre={perimetre} />

      <StatistiquesCharts mois={portfolioMois} moisPrecedent={portfolioMoisPrec} annee={year} perimetre={perimetre} />

      <StatistiquesIndicateurs year={year} actuel={indicateurs} precedent={indicateursPrec.resas > 0 ? indicateursPrec : null} />

      <StatistiquesCanauxLogements year={year} parCanal={parCanal} logements={[...anneeParVilla.values()]} />

      <StatistiquesTable rows={rows} year={year} month={moisChoisi} perimetre={perimetre} />

      {statsEspace ? <StatistiquesEspaceVoyageur stats={statsEspace} annee={year} mois={moisChoisi} type={perimetre} /> : null}
    </div>
  );
}
