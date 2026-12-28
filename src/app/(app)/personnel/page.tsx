import Link from "@/components/app/link";
import { asc, and, ne, gte, lte, eq, inArray, isNull, or } from "drizzle-orm";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  subMonths,
  addMonths,
  subYears,
  addYears,
  startOfWeek,
  endOfWeek,
  subWeeks,
  addWeeks,
  addDays,
  differenceInCalendarDays,
  subDays,
  startOfDay,
  isSameDay,
  isBefore,
  isAfter,
} from "date-fns";
import { fr } from "date-fns/locale";
import { getDb } from "@/db";
import { personnel, personnelAffectations, reservations, villas, domaines, maintenanceRecords } from "@/db/schema";
import { PaiementsMensuels } from "@/components/app/paiements-mensuels";
import { releveMensuel, type EvenementPaiement } from "@/lib/paiements-mensuels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PersonnelTabs } from "@/components/app/personnel-tabs";
import { CloseCarteButton } from "@/components/app/close-carte-button";
import { GlobalSearchBar } from "@/components/app/global-search-bar";
import { AddPersonnelDialog } from "@/components/app/add-personnel-dialog";
import { EditPersonnelDialog } from "@/components/app/edit-personnel-dialog";
import { PersonnelActifToggle } from "@/components/app/personnel-actif-toggle";
import { PersonnelEnqueteBadge } from "@/components/app/personnel-enquete-badge";
import { PersonnelAffectationEditor, type PersonnelAssigne } from "@/components/app/personnel-affectation-editor";
import { PhoneLink } from "@/components/app/phone-link";
import { MarkPaidButton } from "@/components/app/mark-paid-button";
import { PersonnelPlanningGrid } from "@/components/app/personnel-planning-grid";
import { TourneesSemaine } from "@/components/app/tournees-semaine";
import { chargerEquipiersTournees } from "@/lib/tournees";
import { PersonnelCarteLoader } from "@/components/app/personnel-carte-loader";
import type { CarteStaff, CarteDomaine } from "@/components/app/personnel-carte";
import { domaineEstActif } from "@/lib/domaines-actifs";
import { nowInMorocco } from "@/lib/now";
import { montantMenageDu, montantCuisineDu, estPayeParProprietaire } from "@/lib/personnel-tarifs";
import { distanceKm } from "@/lib/geo";
import { buildPersonnelOptions, getQualiteMoyenneById, type PersonnelOption } from "@/lib/personnel-options";
import { plagesJoursParReservation } from "@/lib/planning-jours-affectation";
import {
  Users,
  CalendarClock,
  CalendarDays,
  BarChart3,
  Wallet,
  History,
  LogIn,
  LogOut,
  Trophy,
  Star,
  ChevronLeft,
  ChevronRight,
  MapPin,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ONGLETS_VALIDES = ["equipe", "affectations", "planning", "carte", "statistiques", "historique", "paiements"];

function statsPeriodeHref(date: Date, vue: "mois" | "annee"): string {
  const base = `/personnel?onglet=statistiques&mois=${format(date, "yyyy-MM")}`;
  return vue === "annee" ? `${base}&vue=annee` : base;
}

function planningHref(date: Date): string {
  return `/personnel?onglet=planning&semaine=${format(date, "yyyy-MM-dd")}`;
}

export default async function PersonnelPage({
  searchParams,
}: {
  searchParams: Promise<{ onglet?: string; mois?: string; vue?: string; semaine?: string }>;
}) {
  const { onglet, mois, vue, semaine } = await searchParams;
  const ongletActif = onglet && ONGLETS_VALIDES.includes(onglet) ? onglet : "equipe";
  const db = getDb();
  const now = nowInMorocco();

  // Onglet Statistiques : navigable mois par mois, ou vue annuelle complète — pour comparer
  // la charge sur une plus longue période que le seul mois en cours.
  const vueStats: "mois" | "annee" = vue === "annee" ? "annee" : "mois";
  const moisAncre = mois && /^\d{4}-\d{2}$/.test(mois) ? new Date(`${mois}-01T00:00:00`) : now;

  // Onglet Planning : semaine par semaine (lundi à dimanche), navigable — le vrai planning
  // "qui travaille où, quel jour", à partir des affectations confirmées (personnelAffectations),
  // modifiable directement depuis la grille (bouton retirer) ou depuis la fiche réservation
  // complète pour affecter un remplaçant. Kamel, 2026-08-05 : "un vrai planning a la semaine qui
  // sera modulable si elle change d'avis".
  const semaineAncre = semaine && /^\d{4}-\d{2}-\d{2}$/.test(semaine) ? new Date(`${semaine}T00:00:00`) : now;
  const debutSemaine = startOfWeek(semaineAncre, { weekStartsOn: 1 });
  const finSemaine = endOfWeek(debutSemaine, { weekStartsOn: 1 });

  const allPersonnel = await db.select().from(personnel).orderBy(asc(personnel.nom));
  const menageRoster = allPersonnel.filter((p) => p.role === "menage");
  const cuisineRoster = allPersonnel.filter((p) => p.role === "cuisine");
  const personnelById = new Map(allPersonnel.map((p) => [p.id, p]));

  // Options triées par proximité du domaine du séjour concerné (voir buildPersonnelOptions),
  // précalculées pour chaque domaine avant le rendu (pas de cache paresseux pendant le rendu).
  const domainesCoordsRoster = await db.select({ nom: domaines.nom, latitude: domaines.latitude, longitude: domaines.longitude }).from(domaines);
  // Moyenne long terme de la note qualité (voir QualiteNoteControl dans
  // personnel-affectation-editor.tsx) — toute la période, pas juste le mois affiché dans
  // l'onglet Statistiques, puisque c'est une réputation qui se construit sur la durée. Kamel,
  // 2026-08-09 : "sur le long terme on aura une moyenne pareil pour les cuisinieres". Calculée
  // ici (avant les options du menu déroulant) pour être réutilisée aussi bien dans le menu de
  // choix ménage/cuisine que dans le roster ci-dessous.
  const qualiteById = await getQualiteMoyenneById(db);
  function moyenneQualite(personnelId: string): { moyenne: number; total: number } | null {
    return qualiteById.get(personnelId) ?? null;
  }
  const menageOptionsByDomaine = new Map<string | null, PersonnelOption[]>(
    domainesCoordsRoster.map((d) => [d.nom, buildPersonnelOptions(allPersonnel, "menage", d, qualiteById)])
  );
  const cuisineOptionsByDomaine = new Map<string | null, PersonnelOption[]>(
    domainesCoordsRoster.map((d) => [d.nom, buildPersonnelOptions(allPersonnel, "cuisine", d, qualiteById)])
  );
  const menageOptionsSansDomaine = buildPersonnelOptions(allPersonnel, "menage", null, qualiteById);
  const cuisineOptionsSansDomaine = buildPersonnelOptions(allPersonnel, "cuisine", null, qualiteById);
  function menageOptionsFor(domaineNom: string | null): PersonnelOption[] {
    return (domaineNom && menageOptionsByDomaine.get(domaineNom)) || menageOptionsSansDomaine;
  }
  function cuisineOptionsFor(domaineNom: string | null): PersonnelOption[] {
    return (domaineNom && cuisineOptionsByDomaine.get(domaineNom)) || cuisineOptionsSansDomaine;
  }

  // Onglet Carte : dernière position connue de chaque personne (voir personnel.latitude/
  // longitude dans db/schema.ts, alimenté par un partage de localisation WhatsApp — voir
  // updateStaffPosition), avec la distance à chaque domaine pour repérer d'un coup d'œil qui
  // envoyer en cas d'urgence. Demande du patron, 2026-08-12 — TOUS les domaines avec des
  // coordonnées doivent apparaître ici, y compris ceux masqués ailleurs dans l'app pendant la
  // phase de test (voir domaines-actifs.ts) : cette carte sert à localiser le personnel, pas à
  // filtrer les biens en location.
  const domainesAvecCoords: CarteDomaine[] = (
    await db.select({ id: domaines.id, nom: domaines.nom, latitude: domaines.latitude, longitude: domaines.longitude }).from(domaines)
  )
    .filter((d): d is typeof d & { latitude: string; longitude: string } => d.latitude !== null && d.longitude !== null)
    .map((d) => ({ id: d.id, nom: d.nom, latitude: Number(d.latitude), longitude: Number(d.longitude) }));

  type StaffCarteEntry = {
    id: string;
    nom: string;
    telephone: string | null;
    roles: Set<"menage" | "cuisine">;
    latitude: number | null;
    longitude: number | null;
    positionMajAt: Date | null;
  };
  // Regroupé par nom : une même personne a une fiche par métier (menage/cuisine, voir
  // personnel.role) mais une seule position réelle — même logique que PublicStaffAvailability.
  const staffParNom = new Map<string, StaffCarteEntry>();
  for (const p of allPersonnel.filter((p) => p.actif)) {
    const existant = staffParNom.get(p.nom);
    const positionPlusRecente = p.positionMajAt && (!existant?.positionMajAt || p.positionMajAt > existant.positionMajAt);
    if (existant) {
      existant.roles.add(p.role);
      existant.telephone ??= p.telephone;
      if (positionPlusRecente && p.latitude && p.longitude) {
        existant.latitude = Number(p.latitude);
        existant.longitude = Number(p.longitude);
        existant.positionMajAt = p.positionMajAt;
      }
    } else {
      staffParNom.set(p.nom, {
        id: p.id,
        nom: p.nom,
        telephone: p.telephone,
        roles: new Set([p.role]),
        latitude: p.latitude ? Number(p.latitude) : null,
        longitude: p.longitude ? Number(p.longitude) : null,
        positionMajAt: p.positionMajAt,
      });
    }
  }
  const staffCarte: CarteStaff[] = [...staffParNom.values()]
    .map((s) => ({
      ...s,
      roles: [...s.roles],
      // Renseigné plus bas (occupeAujourdhuiParNom, une fois planningPourJour disponible) —
      // false ici n'est qu'un placeholder le temps que les affectations du jour soient calculées.
      occupeAujourdhui: false,
      distances:
        s.latitude === null || s.longitude === null
          ? []
          : domainesAvecCoords
              .map((d) => ({ domaineId: d.id, domaineNom: d.nom, km: distanceKm(s.latitude!, s.longitude!, d.latitude, d.longitude) }))
              .sort((a, b) => a.km - b.km),
    }))
    .sort((a, b) => {
      const distA = a.distances[0]?.km ?? null;
      const distB = b.distances[0]?.km ?? null;
      if (distA === null && distB === null) return a.nom.localeCompare(b.nom);
      if (distA === null) return 1;
      if (distB === null) return -1;
      return distA - distB;
    });

  // Séparé en deux listes distinctes plutôt qu'une seule "à venir" mélangeant les deux dates :
  // la cuisine se prépare pour une arrivée, le ménage se fait après un départ. On garde une
  // entrée visible tant que le check-in/check-out n'est pas validé, OU si il vient d'être
  // validé récemment (le ménage se fait juste après un départ réel, même anticipé — ex.
  // propriétaire parti plus tôt que prévu, on doit encore pouvoir affecter qui nettoie).
  const fenetreBasse = subDays(now, 2);
  const arrivees = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        checkIn: reservations.checkIn,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
        personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(
        and(
          ne(reservations.status, "annulee"),
          gte(reservations.checkIn, fenetreBasse),
          or(isNull(reservations.checkinValideAt), gte(reservations.checkinValideAt, fenetreBasse))
        )
      )
      .orderBy(asc(reservations.checkIn))
  ).filter((r) => domaineEstActif(r.domaineNom));

  const departs = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        checkOut: reservations.checkOut,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
        personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(
        and(
          ne(reservations.status, "annulee"),
          gte(reservations.checkOut, fenetreBasse),
          or(isNull(reservations.checkoutValideAt), gte(reservations.checkoutValideAt, fenetreBasse))
        )
      )
      .orderBy(asc(reservations.checkOut))
  ).filter((r) => domaineEstActif(r.domaineNom));

  const affectationIds = Array.from(new Set([...arrivees.map((r) => r.id), ...departs.map((r) => r.id)]));
  const upcomingAffectations =
    affectationIds.length > 0
      ? await db.select().from(personnelAffectations).where(inArray(personnelAffectations.reservationId, affectationIds))
      : [];
  const affectationsByReservation = new Map<
    string,
    {
      affectationId: string;
      personnelId: string;
      role: string;
      moment: string;
      faitAt: Date | null;
      nbJours: number | null;
      avecDejeuner: boolean;
      nbRepas: number | null;
      montantMenage: number | null;
      payeAt: Date | null;
      commentaire: string | null;
      qualiteNote: number | null;
    }[]
  >();
  for (const a of upcomingAffectations) {
    const p = personnelById.get(a.personnelId);
    if (!p) continue;
    const list = affectationsByReservation.get(a.reservationId) ?? [];
    list.push({
      affectationId: a.id,
      personnelId: a.personnelId,
      role: p.role,
      moment: a.moment,
      faitAt: a.faitAt,
      nbJours: a.nbJours,
      avecDejeuner: a.avecDejeuner,
      nbRepas: a.nbRepas,
      montantMenage: a.montantMenage,
      payeAt: a.payeAt,
      commentaire: a.commentaire,
      qualiteNote: a.qualiteNote,
    });
    affectationsByReservation.set(a.reservationId, list);
  }
  // "Départs" (ménage) sur cet onglet, c'est le ménage de fin de séjour qui prépare l'arrivée
  // suivante — le ménage sollicité PENDANT le séjour (moment "sejour") ne concerne pas cette vue,
  // il se gère depuis la carte de check-in du dashboard.
  function assignedFor(reservationId: string, role: "menage" | "cuisine"): PersonnelAssigne[] {
    return (affectationsByReservation.get(reservationId) ?? [])
      .filter((a) => a.role === role && (role !== "menage" || a.moment === "depart"))
      .map((a) => ({
        affectationId: a.affectationId,
        personnelId: a.personnelId,
        nom: personnelById.get(a.personnelId)!.nom,
        telephone: personnelById.get(a.personnelId)!.telephone,
        faitAt: a.faitAt,
        nbJours: a.nbJours,
        avecDejeuner: a.avecDejeuner,
        nbRepas: a.nbRepas,
        montantMenage: a.montantMenage,
        payeAt: a.payeAt,
        commentaire: a.commentaire,
        qualiteNote: a.qualiteNote,
      }));
  }

  // Statistiques de la période sélectionnée (mois ou année entière) : pour le ménage, on ne
  // compte que les affectations confirmées faites (pas juste assignées) ; pour la cuisine, le
  // nombre de jours réels (nbJours si renseigné, sinon la durée du séjour) — pour repérer les
  // déséquilibres.
  const debutMois = vueStats === "annee" ? startOfYear(moisAncre) : startOfMonth(moisAncre);
  const finMois = vueStats === "annee" ? endOfYear(moisAncre) : endOfMonth(moisAncre);
  const moisReservations = (
    await db
      .select({
        id: reservations.id,
        villaId: reservations.villaId,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        checkoutValideAt: reservations.checkoutValideAt,
        domaineNom: domaines.nom,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkOut, debutMois), lte(reservations.checkOut, finMois)))
  ).filter((r) => domaineEstActif(r.domaineNom));
  const moisReservationIds = moisReservations.map((r) => r.id);
  const moisReservationById = new Map(moisReservations.map((r) => [r.id, r]));

  const moisAffectations =
    moisReservationIds.length > 0
      ? await db.select().from(personnelAffectations).where(inArray(personnelAffectations.reservationId, moisReservationIds))
      : [];

  // Montant réellement reçu ce mois-ci par une personne (pas ce qui est dû) — affiché à côté de
  // son total dans les classements, pour voir directement combien chacune a touché.
  function montantPayeCeMois(personnelId: string, role: "menage" | "cuisine") {
    return moisAffectations
      .filter((a) => a.personnelId === personnelId && a.payeAt)
      .reduce((sum, a) => {
        const r = moisReservationById.get(a.reservationId);
        if (!r) return sum;
        const montant =
          role === "menage"
            ? montantMenageDu(a.faitAt, a.nbJours, null, a.montantMenage)
            : montantCuisineDu(a.nbJours, new Date(r.checkIn), new Date(r.checkOut), r.checkoutValideAt, a.avecDejeuner, null, undefined, a.nbRepas);
        return sum + montant;
      }, 0);
  }

  function computeStatsMenage(roster: typeof allPersonnel) {
    return roster
      .map((p) => {
        const mine = moisAffectations.filter((a) => a.personnelId === p.id);
        const villaIds = mine.map((a) => moisReservationById.get(a.reservationId)?.villaId).filter((v): v is string => Boolean(v));
        return {
          id: p.id,
          nom: p.nom,
          actif: p.actif,
          total: mine.length,
          villasDistinctes: new Set(villaIds).size,
          montantPaye: montantPayeCeMois(p.id, "menage"),
        };
      })
      .sort((a, b) => b.total - a.total);
  }

  function computeStatsCuisine(roster: typeof allPersonnel) {
    return roster
      .map((p) => {
        const mine = moisAffectations.filter((a) => a.personnelId === p.id);
        const villaIds = mine.map((a) => moisReservationById.get(a.reservationId)?.villaId).filter((v): v is string => Boolean(v));
        const totalJours = mine.reduce((sum, a) => {
          const r = moisReservationById.get(a.reservationId);
          if (!r) return sum;
          const jours = a.nbJours ?? Math.max(1, differenceInCalendarDays(new Date(r.checkOut), new Date(r.checkIn)));
          return sum + jours;
        }, 0);
        return {
          id: p.id,
          nom: p.nom,
          actif: p.actif,
          total: totalJours,
          villasDistinctes: new Set(villaIds).size,
          montantPaye: montantPayeCeMois(p.id, "cuisine"),
        };
      })
      .sort((a, b) => b.total - a.total);
  }
  const statsMenage = computeStatsMenage(menageRoster);
  const statsCuisine = computeStatsCuisine(cuisineRoster);

  // Total réellement remis en main propre ce mois-ci (pas ce qui est dû, ce qui a déjà été payé)
  // — pour avoir un repère global à côté des classements par personne.
  const totalPayeMois = moisAffectations.reduce((sum, a) => {
    if (!a.payeAt) return sum;
    const p = personnelById.get(a.personnelId);
    const r = moisReservationById.get(a.reservationId);
    if (!p || !r) return sum;
    const montant =
      p.role === "menage"
        ? montantMenageDu(a.faitAt, a.nbJours, null, a.montantMenage)
        : montantCuisineDu(a.nbJours, new Date(r.checkIn), new Date(r.checkOut), r.checkoutValideAt, a.avecDejeuner, null, undefined, a.nbRepas);
    return sum + montant;
  }, 0);

  // Paiements dus (200 MAD/ménage confirmé, 100 ou 200 MAD/jour de cuisine selon petit-déjeuner
  // seul ou avec déjeuner) : sur toutes les affectations pas encore payées, pas seulement le
  // mois en cours — une dette ne doit pas disparaître simplement parce qu'on a changé de mois.
  const unpaidAffectations = await db.select().from(personnelAffectations).where(isNull(personnelAffectations.payeAt));
  const unpaidReservationIds = Array.from(new Set(unpaidAffectations.map((a) => a.reservationId)));
  const unpaidReservations =
    unpaidReservationIds.length > 0
      ? await db
          .select({
            id: reservations.id,
            guestName: reservations.guestName,
            checkIn: reservations.checkIn,
            checkOut: reservations.checkOut,
            checkoutValideAt: reservations.checkoutValideAt,
            villaId: reservations.villaId,
            villaNom: villas.nom,
            villaNumero: villas.numero,
            personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
          })
          .from(reservations)
          .leftJoin(villas, eq(reservations.villaId, villas.id))
          .where(inArray(reservations.id, unpaidReservationIds))
      : [];
  const unpaidReservationById = new Map(unpaidReservations.map((r) => [r.id, r]));

  function computeDus(roster: typeof allPersonnel, role: "menage" | "cuisine") {
    return roster
      .map((p) => {
        const mine = unpaidAffectations.filter((a) => a.personnelId === p.id);
        let montant = 0;
        const affectationIds: string[] = [];
        const details: {
          villaId: string | null;
          villaNom: string | null;
          villaNumero: string | null;
          guestName: string;
          montant: number;
        }[] = [];
        for (const a of mine) {
          const r = unpaidReservationById.get(a.reservationId);
          if (!r || estPayeParProprietaire(r.personnelPayeParProprietaireNoms, p.nom)) continue;
          const m =
            role === "menage"
              ? montantMenageDu(a.faitAt, a.nbJours, null, a.montantMenage)
              : montantCuisineDu(a.nbJours, new Date(r.checkIn), new Date(r.checkOut), r.checkoutValideAt, a.avecDejeuner, null, undefined, a.nbRepas);
          if (m > 0) {
            montant += m;
            affectationIds.push(a.id);
            details.push({
              villaId: r.villaId,
              villaNom: r.villaNom,
              villaNumero: r.villaNumero,
              guestName: r.guestName,
              montant: m,
            });
          }
        }
        return { id: p.id, nom: p.nom, actif: p.actif, montant, affectationIds, details };
      })
      .sort((a, b) => b.montant - a.montant);
  }
  const dusMenage = computeDus(menageRoster, "menage");
  const dusCuisine = computeDus(cuisineRoster, "cuisine");
  const totalDu = [...dusMenage, ...dusCuisine].reduce((sum, r) => sum + r.montant, 0);

  // Historique hebdomadaire : pour se souvenir de ce qui a été fait semaine par semaine depuis
  // le début, pas seulement le mois en cours — au moins les 8 dernières semaines demandées.
  const historyAffectations = (
    await db
      .select({
        personnelId: personnelAffectations.personnelId,
        faitAt: personnelAffectations.faitAt,
        nbJours: personnelAffectations.nbJours,
        avecDejeuner: personnelAffectations.avecDejeuner,
        nbRepas: personnelAffectations.nbRepas,
        montantMenage: personnelAffectations.montantMenage,
        payeAt: personnelAffectations.payeAt,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        checkoutValideAt: reservations.checkoutValideAt,
        guestName: reservations.guestName,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
        personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
      })
      .from(personnelAffectations)
      .innerJoin(reservations, eq(personnelAffectations.reservationId, reservations.id))
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
  ).filter((r) => domaineEstActif(r.domaineNom));

  type HistoryEvent = {
    nom: string;
    role: "menage" | "cuisine";
    montant: number;
    jours: number | null;
    villaNom: string | null;
    villaNumero: string | null;
    guestName: string;
    date: Date;
    payeAt: Date | null;
    // Payée directement par le propriétaire sur cette villa : rien à sortir de la caisse (voir
    // estPayeParProprietaire) — gardée dans l'historique, exclue du relevé mensuel.
    payeParProprietaire: boolean;
  };
  const historyEvents: HistoryEvent[] = [];
  for (const a of historyAffectations) {
    const p = personnelById.get(a.personnelId);
    if (!p) continue;
    const payeParProprietaire = estPayeParProprietaire(a.personnelPayeParProprietaireNoms, p.nom);
    if (p.role === "menage") {
      if (!a.faitAt) continue;
      historyEvents.push({
        nom: p.nom,
        role: "menage",
        montant: montantMenageDu(a.faitAt, a.nbJours, null, a.montantMenage),
        jours: a.nbJours ?? 1,
        villaNom: a.villaNom,
        villaNumero: a.villaNumero,
        guestName: a.guestName,
        date: a.faitAt,
        payeAt: a.payeAt,
        payeParProprietaire,
      });
    } else {
      const montant = montantCuisineDu(a.nbJours, new Date(a.checkIn), new Date(a.checkOut), a.checkoutValideAt, a.avecDejeuner, null, undefined, a.nbRepas);
      if (montant <= 0) continue;
      const jours = a.nbJours ?? Math.max(1, differenceInCalendarDays(new Date(a.checkOut), new Date(a.checkIn)));
      historyEvents.push({
        nom: p.nom,
        role: "cuisine",
        montant,
        jours,
        villaNom: a.villaNom,
        villaNumero: a.villaNumero,
        guestName: a.guestName,
        date: a.checkoutValideAt ?? new Date(a.checkOut),
        payeAt: a.payeAt,
        payeParProprietaire,
      });
    }
  }

  // Antécédents de paiement (demandés en plus des dus) : ce qui a déjà été payé, le plus
  // récent d'abord, pour se souvenir de qui a été payé quand sans avoir à rouvrir la caisse.
  function computePaidHistory(role: "menage" | "cuisine") {
    const parPersonne = new Map<
      string,
      { nom: string; total: number; items: { villaNom: string | null; villaNumero: string | null; guestName: string; montant: number; payeAt: Date }[] }
    >();
    for (const e of historyEvents) {
      if (e.role !== role || !e.payeAt) continue;
      const cur = parPersonne.get(e.nom) ?? { nom: e.nom, total: 0, items: [] };
      cur.total += e.montant;
      cur.items.push({ villaNom: e.villaNom, villaNumero: e.villaNumero, guestName: e.guestName, montant: e.montant, payeAt: e.payeAt });
      parPersonne.set(e.nom, cur);
    }
    return Array.from(parPersonne.values())
      .map((p) => ({ ...p, items: p.items.sort((a, b) => b.payeAt.getTime() - a.payeAt.getTime()) }))
      .sort((a, b) => b.items[0].payeAt.getTime() - a.items[0].payeAt.getTime());
  }
  const paidHistoryMenage = computePaidHistory("menage");
  const paidHistoryCuisine = computePaidHistory("cuisine");

  // Relevé mensuel des paiements prestataires (2026-12-05, lib/paiements-mensuels.ts) : ménages
  // et cuisine depuis l'historique ci-dessus (hors personnes payées par le propriétaire), plus les
  // interventions de maintenance avec un coût et un prestataire nommé. Mois = ?mois=AAAA-MM (le
  // même paramètre que l'onglet Statistiques), mois courant sinon.
  const moisReleve = mois && /^\d{4}-\d{2}$/.test(mois) ? { annee: Number(mois.slice(0, 4)), mois: Number(mois.slice(5, 7)) - 1 } : { annee: now.getUTCFullYear(), mois: now.getUTCMonth() };
  const debutReleve = new Date(Date.UTC(moisReleve.annee, moisReleve.mois, 1));
  const finReleve = new Date(Date.UTC(moisReleve.annee, moisReleve.mois + 1, 1));
  const maintenanceDuMois = await db
    .select({ prestataire: maintenanceRecords.prestataire, cout: maintenanceRecords.cout, date: maintenanceRecords.dateIntervention, equipement: maintenanceRecords.equipement, villaNom: villas.nom })
    .from(maintenanceRecords)
    .leftJoin(villas, eq(maintenanceRecords.villaId, villas.id))
    .where(and(gte(maintenanceRecords.dateIntervention, debutReleve), lte(maintenanceRecords.dateIntervention, finReleve)));
  const evenementsReleve: EvenementPaiement[] = [
    ...historyEvents.filter((e) => !e.payeParProprietaire).map((e) => ({ nom: e.nom, role: e.role, montant: e.montant, jours: e.jours, date: e.date, payeAt: e.payeAt, villaNom: e.villaNom, libelle: e.guestName })),
    ...maintenanceDuMois
      .filter((m) => m.prestataire?.trim() && m.cout && Number(m.cout) > 0)
      .map((m) => ({ nom: m.prestataire!.trim(), role: "maintenance" as const, montant: Math.round(Number(m.cout)), jours: null, date: new Date(m.date), payeAt: null, villaNom: m.villaNom, libelle: m.equipement })),
  ];
  const releve = releveMensuel(evenementsReleve, moisReleve.annee, moisReleve.mois);
  const estMoisCourantReleve = moisReleve.annee === now.getUTCFullYear() && moisReleve.mois === now.getUTCMonth();

  const NB_SEMAINES_HISTORIQUE = 8;
  const semaines = Array.from({ length: NB_SEMAINES_HISTORIQUE }, (_, i) => {
    const debut = startOfWeek(subWeeks(now, i), { weekStartsOn: 1 });
    const fin = endOfWeek(debut, { weekStartsOn: 1 });
    const events = historyEvents.filter((e) => e.date >= debut && e.date <= fin);
    const menageEvents = events.filter((e) => e.role === "menage");
    const cuisineEvents = events.filter((e) => e.role === "cuisine");
    return {
      debut,
      fin,
      estCetteSemaine: i === 0,
      menageCount: menageEvents.length,
      menageMontant: menageEvents.reduce((sum, e) => sum + e.montant, 0),
      menageEvents,
      cuisineJours: cuisineEvents.reduce((sum, e) => sum + (e.jours ?? 0), 0),
      cuisineMontant: cuisineEvents.reduce((sum, e) => sum + e.montant, 0),
      cuisineEvents,
    };
  });

  // Réservations dont le séjour chevauche la semaine affichée (pas seulement le ménage/la cuisine
  // qui tombe dedans) : la fenêtre de recherche doit couvrir toute la durée du séjour car un jour
  // de cuisine peut tomber n'importe où entre le lendemain du check-in et le check-out.
  // Contrairement aux autres onglets, le Planning n'applique PAS le filtre domaineEstActif : Kamel,
  // 2026-08-16 — "je veux juste que tout soit visible dans le planning seulement" (Zaraba/Noria
  // restent masqués partout ailleurs pendant la phase de test, voir domaines-actifs.ts).
  const planningReservations = await db
    .select({
      id: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      villaId: reservations.villaId,
      villaNom: villas.nom,
      villaNumero: villas.numero,
      domaineNom: domaines.nom,
      personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .leftJoin(domaines, eq(villas.domaineId, domaines.id))
    .where(and(ne(reservations.status, "annulee"), lte(reservations.checkIn, finSemaine), gte(reservations.checkOut, debutSemaine)))
    .orderBy(asc(reservations.checkIn));
  const planningReservationIds = planningReservations.map((r) => r.id);
  const planningAffectations =
    planningReservationIds.length > 0
      ? await db.select().from(personnelAffectations).where(inArray(personnelAffectations.reservationId, planningReservationIds))
      : [];
  const planningReservationById = new Map(planningReservations.map((r) => [r.id, r]));
  // Quand plusieurs personnes se partagent les jours d'une même réservation (cuisine, ou ménage
  // "pendant le séjour"), sait désormais QUEL jour revient à QUI au lieu de toutes les montrer
  // sur tous les jours — voir le commentaire dans planning-jours-affectation.ts.
  const planningAffectationPlages = plagesJoursParReservation(
    planningAffectations.map((a) => ({
      id: a.id,
      reservationId: a.reservationId,
      role: personnelById.get(a.personnelId)?.role ?? "menage",
      moment: a.moment,
      nbJours: a.nbJours,
      createdAt: a.createdAt,
    })),
    planningReservationById
  );

  type PlanningEntry = {
    affectationId: string;
    reservationId: string;
    villaNom: string | null;
    villaNumero: string | null;
    guestName: string;
    role: "menage" | "cuisine";
    moment: "sejour" | "depart" | "unique" | "arrivee";
    personnelNom: string;
    avecDejeuner: boolean;
    montantVisible: boolean;
  };
  function planningPourJour(jour: Date): PlanningEntry[] {
    const jourDebut = startOfDay(jour);
    const entries: PlanningEntry[] = [];
    for (const a of planningAffectations) {
      const r = planningReservationById.get(a.reservationId);
      const p = personnelById.get(a.personnelId);
      if (!r || !p) continue;
      const checkOut = new Date(r.checkOut);
      // Ménage "sejour" (pendant le séjour, à la demande du client) et cuisine suivent la plage
      // calculée par personne (voir planning-jours-affectation.ts) ; ménage "depart" (prépare
      // l'arrivée suivante) reste un seul jour, le check-out — voir personnelAffectationMomentEnum
      // dans schema.ts.
      const plage = planningAffectationPlages.get(a.id);
      const concerne =
        a.moment === "arrivee"
          ? isSameDay(jourDebut, new Date(r.checkIn))
          : p.role === "menage" && a.moment === "depart"
          ? isSameDay(jourDebut, checkOut)
          : Boolean(plage) && jourDebut >= plage!.debut && jourDebut <= plage!.fin;
      if (!concerne) continue;
      entries.push({
        affectationId: a.id,
        reservationId: r.id,
        villaNom: r.villaNom,
        villaNumero: r.villaNumero,
        guestName: r.guestName,
        role: p.role,
        moment: a.moment,
        personnelNom: p.nom,
        avecDejeuner: a.avecDejeuner,
        montantVisible: !estPayeParProprietaire(r.personnelPayeParProprietaireNoms ?? [], p.nom),
      });
    }
    // Ménage toujours en haut, cuisine toujours en bas, homogène d'une colonne à l'autre (voir le
    // même choix sur le lien public de planning, planning/[token]/page.tsx).
    return entries.sort((a, b) => {
      if (a.role !== b.role) return a.role === "menage" ? -1 : 1;
      return (a.villaNom ?? "").localeCompare(b.villaNom ?? "");
    });
  }
  // Onglet Carte : "Occupée aujourd'hui" = a une affectation qui la concerne aujourd'hui (même
  // logique que planningPourJour — ex. ménage de départ dont le check-out est aujourd'hui).
  // Demande du patron, 2026-08-12 : savoir d'un coup d'œil si la personne est disponible.
  const occupeesAujourdhuiNoms = new Set(planningPourJour(now).map((e) => e.personnelNom));
  for (const s of staffCarte) {
    s.occupeAujourdhui = occupeesAujourdhuiNoms.has(s.nom);
  }
  const joursSemaine = Array.from({ length: 7 }, (_, i) => addDays(debutSemaine, i));
  // Brahim (jardinier) et Rachid (pisciniste) : tournées hebdomadaires, hors réservations.
  const equipiersTournees = await chargerEquipiersTournees().catch(() => []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Ménages et équipe</h1>
        <p className="text-sm text-muted-foreground">Femmes de ménage et cuisinières — affectations et suivi</p>
      </div>

      <PersonnelTabs defaultTab={ongletActif}>
        <TabsList className="w-full flex-nowrap justify-start overflow-x-auto">
          <TabsTrigger value="equipe" className="shrink-0">
            <Users className="hidden h-4 w-4 2xl:block" />
            Équipe
          </TabsTrigger>
          <TabsTrigger value="affectations" className="shrink-0">
            <CalendarClock className="hidden h-4 w-4 2xl:block" />
            Affectations
          </TabsTrigger>
          <TabsTrigger value="planning" className="shrink-0">
            <CalendarDays className="hidden h-4 w-4 2xl:block" />
            Planning
          </TabsTrigger>
          <TabsTrigger value="carte" className="shrink-0">
            <MapPin className="hidden h-4 w-4 2xl:block" />
            Carte
          </TabsTrigger>
          <TabsTrigger value="statistiques" className="shrink-0">
            <BarChart3 className="hidden h-4 w-4 2xl:block" />
            Statistiques
          </TabsTrigger>
          <TabsTrigger value="historique" className="shrink-0">
            <History className="hidden h-4 w-4 2xl:block" />
            Historique
          </TabsTrigger>
          <TabsTrigger value="paiements" className="shrink-0">
            <Wallet className="hidden h-4 w-4 2xl:block" />
            Paiements
            {totalDu > 0 ? <span className="text-xs font-normal tabular-nums text-primary">{totalDu} MAD</span> : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="equipe" className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <RosterSection title="Femmes de ménage" role="menage" people={menageRoster} moyenneQualite={moyenneQualite} />
          <RosterSection title="Cuisinières" role="cuisine" people={cuisineRoster} moyenneQualite={moyenneQualite} />
          {equipiersTournees.length > 0 ? (
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Jardinier et pisciniste</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                {equipiersTournees.map((e) => (
                  <p key={e.id}>
                    <span className="font-medium">{e.nom}</span>
                    <span className="text-muted-foreground"> · {e.metier}</span>
                  </p>
                ))}
                <Link href="/personnel?onglet=planning" className="inline-flex min-h-11 items-center text-sm font-medium text-[#2B1F33] underline-offset-4 hover:underline">
                  Voir leurs tournées dans le Planning
                </Link>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="affectations" className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {/* Les deux colonnes ci-dessous ne montrent que les 2 derniers jours + à venir (le
              quotidien). Pour retrouver une réservation plus ancienne et y assigner du personnel
              oublié, la recherche mène directement à sa fiche complète (/reservations/[id]), où
              l'affectation reste modifiable quelle que soit l'ancienneté du séjour. */}
          <div className="lg:col-span-2">
            <p className="mb-1.5 text-xs text-muted-foreground">
              Une réservation plus ancienne à corriger ? Cherche-la ici pour l&apos;ouvrir et affecter le personnel manquant.
            </p>
            <GlobalSearchBar />
          </div>
          {/* Départs en premier : c'est le plus urgent, la villa doit être prête avant l'arrivée
              suivante. Les deux colonnes restent visibles côte à côte sur grand écran, sans
              devoir scroller jusqu'en bas pour retrouver le ménage. */}
          <AffectationSection
            title="Départs"
            description="Un client part : qui fait le ménage juste après ?"
            icon={LogOut}
            list={departs}
            dateLabel="départ"
            getDate={(r) => r.checkOut}
            role="menage"
            label="Ménage"
            optionsFor={(item) => menageOptionsFor(item.domaineNom)}
            assignedFor={assignedFor}
            emptyLabel="Aucun départ en attente."
            now={now}
          />
          <AffectationSection
            title="Arrivées"
            description="Un client arrive : qui s'occupe de la cuisine pendant son séjour (si besoin) ?"
            icon={LogIn}
            list={arrivees}
            dateLabel="arrivée"
            getDate={(r) => r.checkIn}
            role="cuisine"
            label="Cuisine"
            optionsFor={(item) => cuisineOptionsFor(item.domaineNom)}
            assignedFor={assignedFor}
            emptyLabel="Aucune arrivée en attente."
            now={now}
          />
        </TabsContent>

        <TabsContent value="planning" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.04] dark:bg-white/[0.04] dark:ring-white/[0.06]">
              <Link
                href={planningHref(subWeeks(debutSemaine, 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground max-md:h-11 max-md:w-11 hover:bg-[#2B1F33]/10 hover:text-[#2B1F33] dark:hover:bg-white/10 dark:hover:text-[#C0AECB]"
                aria-label="Semaine précédente"
                title="Semaine précédente"
              >
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <p className="min-w-40 px-1.5 text-center text-sm font-medium capitalize md:min-w-48">
                {format(debutSemaine, "d MMM", { locale: fr })} → {format(finSemaine, "d MMM yyyy", { locale: fr })}
              </p>
              <Link
                href={planningHref(addWeeks(debutSemaine, 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground max-md:h-11 max-md:w-11 hover:bg-[#2B1F33]/10 hover:text-[#2B1F33] dark:hover:bg-white/10 dark:hover:text-[#C0AECB]"
                aria-label="Semaine suivante"
                title="Semaine suivante"
              >
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
            {!isSameDay(debutSemaine, startOfWeek(now, { weekStartsOn: 1 })) ? (
              <Link href="/personnel?onglet=planning" className="inline-flex min-h-11 items-center text-sm font-medium text-[#2B1F33] underline-offset-4 hover:underline md:min-h-0 dark:text-[#C0AECB]">
                Cette semaine
              </Link>
            ) : null}
          </div>

          <PersonnelPlanningGrid jours={joursSemaine.map((date) => ({ date, entries: planningPourJour(date) }))} now={now} />

          <TourneesSemaine equipiers={equipiersTournees} debutSemaine={debutSemaine} now={now} />
        </TabsContent>

        {/* Plein écran (par-dessus sidebar/header/nav du bas) : Kamel, 2026-08-13 — "qu'on
            voit plus rien de l'app", sur mobile comme sur PC. z-[70] pour passer au-dessus du
            BottomNav (z-50) et de AppHeader (z-40, sticky) — voir (app)/layout.tsx. TabsContent
            n'est monté que pour l'onglet actif (comportement par défaut de Radix Tabs), donc cet
            overlay disparaît complètement dès qu'on quitte l'onglet Carte. */}
        <TabsContent value="carte" className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-background pb-safe">
          <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b bg-background px-4 py-2.5 max-md:pt-safe-plus-2">
            <p className="text-sm font-medium">Carte du personnel</p>
            <CloseCarteButton />
          </div>
          {/* Sans marge : la carte va jusqu'aux bords de l'écran, la liste gère ses propres marges. */}
          <div className="min-h-0 flex-1">
            {domainesAvecCoords.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Aucun domaine n&apos;a de coordonnées pour l&apos;instant.</p>
            ) : (
              <PersonnelCarteLoader staff={staffCarte} domaines={domainesAvecCoords} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="statistiques" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-lg border bg-card p-0.5">
                <Link
                  href={statsPeriodeHref(vueStats === "annee" ? subYears(moisAncre, 1) : subMonths(moisAncre, 1), vueStats)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground max-md:p-3"
                  aria-label={vueStats === "annee" ? "Année précédente" : "Mois précédent"}
                  title={vueStats === "annee" ? "Année précédente" : "Mois précédent"}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Link>
                <p className="min-w-28 px-1.5 text-center text-sm font-medium capitalize md:min-w-32">
                  {vueStats === "annee" ? moisAncre.getFullYear() : format(moisAncre, "MMMM yyyy", { locale: fr })}
                </p>
                <Link
                  href={statsPeriodeHref(vueStats === "annee" ? addYears(moisAncre, 1) : addMonths(moisAncre, 1), vueStats)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground max-md:p-3"
                  aria-label={vueStats === "annee" ? "Année suivante" : "Mois suivant"}
                  title={vueStats === "annee" ? "Année suivante" : "Mois suivant"}
                >
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="inline-flex items-center rounded-lg border bg-card p-0.5 text-sm">
                <Link
                  href={statsPeriodeHref(moisAncre, "mois")}
                  className={cn(
                    "rounded-md px-2.5 py-1 max-md:px-4 max-md:py-3",
                    vueStats === "mois" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Mois
                </Link>
                <Link
                  href={statsPeriodeHref(moisAncre, "annee")}
                  className={cn(
                    "rounded-md px-2.5 py-1 max-md:px-4 max-md:py-3",
                    vueStats === "annee" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Année
                </Link>
              </div>
              {(vueStats === "mois" && format(moisAncre, "yyyy-MM") !== format(now, "yyyy-MM")) ||
              (vueStats === "annee" && moisAncre.getFullYear() !== now.getFullYear()) ? (
                <Link href="/personnel?onglet=statistiques" className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline md:min-h-0">
                  Aujourd&apos;hui
                </Link>
              ) : null}
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-1.5 text-sm">
              Total reçu en direct {vueStats === "annee" ? "cette année" : "ce mois-ci"} :{" "}
              <span className="font-semibold text-foreground">{totalPayeMois} MAD</span>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Leaderboard title="Classement ménage" rows={statsMenage} unit="ménage" unitPlural="ménages" />
            <Leaderboard title="Classement cuisine" rows={statsCuisine} unit="jour" unitPlural="jours" />
          </div>

          <StatsSection title="Femmes de ménage" rows={statsMenage} unit="ménage affecté" unitPlural="ménages affectés" />
          <StatsSection title="Cuisinières" rows={statsCuisine} unit="jour de cuisine" unitPlural="jours de cuisine" />
        </TabsContent>

        <TabsContent value="historique" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Semaine par semaine (lundi à dimanche) — ménage confirmé fait, cuisine due au check-out.
          </p>
          {semaines.map((semaine, i) => (
            <WeekHistoryCard key={i} semaine={semaine} />
          ))}
        </TabsContent>

        <TabsContent value="paiements" className="space-y-6">
          <PaiementsMensuels releve={releve} estMoisCourant={estMoisCourantReleve} />
          <p className="text-sm text-muted-foreground">
            Ménage : 200 MAD par personne une fois le ménage confirmé fait. Cuisine : 100 MAD par jour (petit-déjeuner
            seul) ou 200 MAD par jour (petit-déjeuner + déjeuner), dû au check-out du client. Total à prévoir en
            liquide : <span className="font-semibold text-foreground">{totalDu} MAD</span>.
          </p>
          <PaymentsSection title="Femmes de ménage" role="menage" rows={dusMenage} />
          <PaymentsSection title="Cuisinières" role="cuisine" rows={dusCuisine} />

          <div>
            <h2 className="mb-3 text-lg font-semibold tracking-tight">Antécédents de paiement</h2>
            <div className="space-y-6">
              <PaidHistorySection title="Femmes de ménage — déjà payé" rows={paidHistoryMenage} />
              <PaidHistorySection title="Cuisinières — déjà payé" rows={paidHistoryCuisine} />
            </div>
          </div>
        </TabsContent>
      </PersonnelTabs>
    </div>
  );
}

function AffectationSection<
  T extends {
    id: string;
    guestName: string;
    villaNom: string | null;
    villaNumero: string | null;
    domaineNom: string | null;
    personnelPayeParProprietaireNoms: string[] | null;
  },
>({
  title,
  description,
  icon: Icon,
  list,
  dateLabel,
  getDate,
  role,
  label,
  optionsFor,
  assignedFor,
  emptyLabel,
  now,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  list: T[];
  dateLabel: string;
  getDate: (item: T) => Date;
  role: "menage" | "cuisine";
  label: string;
  optionsFor: (item: T) => PersonnelOption[];
  assignedFor: (reservationId: string, role: "menage" | "cuisine") => PersonnelAssigne[];
  emptyLabel: string;
  now: Date;
}) {
  const today = startOfDay(now);
  // Priorité à aujourd'hui : c'est ce qu'il faut faire maintenant. Le reste à venir suit en
  // dessous ; le passé (déjà dû, pas encore traité) est gardé mais replié — toujours compté
  // dans les statistiques, juste plus en travers du quotidien.
  const enRetard = list.filter((item) => isBefore(startOfDay(getDate(item)), today));
  const aujourdhui = list.filter((item) => isSameDay(getDate(item), today));
  const aVenir = list.filter((item) => isAfter(startOfDay(getDate(item)), today));

  function renderItem(item: T) {
    return (
      <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
        <div>
          <p className="font-medium">{item.villaNom ? `${item.villaNom} (n°${item.villaNumero})` : "Villa non renseignée"}</p>
          <p className="text-sm text-muted-foreground">
            {item.guestName} · {dateLabel} le {format(getDate(item), "d MMM yyyy", { locale: fr })}
          </p>
        </div>
        <PersonnelAffectationEditor
          reservationId={item.id}
          role={role}
          moment={role === "menage" ? "depart" : "unique"}
          label={label}
          assigned={assignedFor(item.id, role)}
          options={optionsFor(item)}
          payeParProprietaireNoms={item.personnelPayeParProprietaireNoms ?? []}
        />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-4 w-4" />
          {title}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {list.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Aujourd&apos;hui · {format(today, "d MMMM", { locale: fr })}
              </p>
              {aujourdhui.length === 0 ? (
                <p className="text-sm text-muted-foreground">Rien pour aujourd&apos;hui.</p>
              ) : (
                <div className="space-y-2">{aujourdhui.map(renderItem)}</div>
              )}
            </div>

            {aVenir.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">À venir</p>
                <div className="space-y-2">{aVenir.map(renderItem)}</div>
              </div>
            ) : null}

            {enRetard.length > 0 ? (
              <details className="group rounded-md border">
                <summary className="cursor-pointer list-none p-3 text-sm font-medium text-muted-foreground marker:content-none">
                  En retard ({enRetard.length}) — pas encore traité
                </summary>
                <div className="space-y-2 border-t p-3">{enRetard.map(renderItem)}</div>
              </details>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RosterSection({
  title,
  role,
  people,
  moyenneQualite,
}: {
  title: string;
  role: "menage" | "cuisine";
  people: (typeof personnel.$inferSelect)[];
  moyenneQualite: (personnelId: string) => { moyenne: number; total: number } | null;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <AddPersonnelDialog defaultRole={role} />
      </CardHeader>
      <CardContent>
        {people.length === 0 ? (
          <p className="text-sm text-muted-foreground">Personne enregistrée pour l&apos;instant.</p>
        ) : (
          // 2026-12-04 : une liste à filets (une ligne par personne) au lieu d'une pile de cartes
          // encadrées — même dessin que les extras et l'équipe de la carte de réservation.
          <div className="divide-y divide-border">
            {people.map((p) => {
              const qualite = moyenneQualite(p.id);
              return (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link href={`/personnel/${p.id}`} className="inline-block font-medium hover:underline max-md:py-2">
                      {p.nom}
                    </Link>
                    {!p.actif ? <Badge variant="outline">Inactif</Badge> : null}
                    <PersonnelEnqueteBadge personnelId={p.id} enquete={p.enquete} />
                    {qualite ? (
                      <Badge
                        variant="outline"
                        className="gap-1"
                        title={`Moyenne des notes qualité sur ${qualite.total} ${qualite.total > 1 ? (role === "menage" ? "ménages notés" : "missions notées") : role === "menage" ? "ménage noté" : "mission notée"}`}
                      >
                        <Star className="h-3 w-3" />
                        {qualite.moyenne.toFixed(1)}/5
                      </Badge>
                    ) : null}
                  </div>
                  {p.telephone ? <PhoneLink phone={p.telephone} /> : null}
                  {p.notes ? <p className="mt-0.5 text-sm text-muted-foreground">{p.notes}</p> : null}
                </div>
                {/* 2026-12-15 (Kamel : « plus minimaliste et épuré ») : plus de corbeille sur la ligne,
                    collée à l'interrupteur ; « Supprimer » est dans la fenêtre du crayon. */}
                <div className="flex flex-wrap items-center gap-2">
                  <EditPersonnelDialog personnelId={p.id} nom={p.nom} telephone={p.telephone} notes={p.notes} />
                  <PersonnelActifToggle personnelId={p.id} actif={p.actif} />
                </div>
              </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const RANK_STYLES = [
  { badge: "bg-amber-500 text-white", row: "border-amber-500/40 bg-amber-500/5" },
  { badge: "bg-zinc-400 text-white", row: "border-zinc-400/40 bg-zinc-400/5" },
  { badge: "bg-orange-700 text-white", row: "border-orange-700/30 bg-orange-700/5" },
];

function Leaderboard({
  title,
  rows,
  unit,
  unitPlural,
}: {
  title: string;
  rows: { id: string; nom: string; actif: boolean; total: number; montantPaye: number }[];
  unit: string;
  unitPlural: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Personne enregistrée pour l&apos;instant.</p>
        ) : (
          <div className="space-y-1.5">
            {rows.map((r, i) => {
              const style = RANK_STYLES[i];
              return (
                <div
                  key={r.id}
                  className={cn(
                    "flex items-center gap-3 rounded-md border p-2.5",
                    style ? style.row : "border-border"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                      style ? style.badge : "bg-muted text-muted-foreground"
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words font-medium md:truncate">
                    {r.nom}
                    {!r.actif ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(inactif)</span> : null}
                  </span>
                  <span className="shrink-0 text-right text-sm font-semibold">
                    <span className="block">
                      {r.total} <span className="font-normal text-muted-foreground">{r.total > 1 ? unitPlural : unit}</span>
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">{r.montantPaye} MAD reçus</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StatsSection({
  title,
  rows,
  unit,
  unitPlural,
}: {
  title: string;
  rows: { id: string; nom: string; actif: boolean; total: number; villasDistinctes: number; montantPaye: number }[];
  unit: string;
  unitPlural: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Personne enregistrée pour l&apos;instant.</p>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                <div className="flex items-center gap-1.5">
                  <p className="font-medium">{r.nom}</p>
                  {!r.actif ? <Badge variant="outline">Inactif</Badge> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Badge variant="secondary">
                    {r.total} {r.total > 1 ? unitPlural : unit}
                  </Badge>
                  <span>
                    {r.villasDistinctes} villa{r.villasDistinctes > 1 ? "s" : ""} différente
                    {r.villasDistinctes > 1 ? "s" : ""}
                  </span>
                  <Badge variant="outline">{r.montantPaye} MAD reçus</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type HistoryEventForGroup = {
  nom: string;
  montant: number;
  jours: number | null;
  villaNom: string | null;
  villaNumero: string | null;
  guestName: string;
};

function groupHistoryByPerson(events: HistoryEventForGroup[]) {
  const parPersonne = new Map<string, { nom: string; count: number; jours: number; montant: number }>();
  for (const e of events) {
    const cur = parPersonne.get(e.nom) ?? { nom: e.nom, count: 0, jours: 0, montant: 0 };
    cur.count += 1;
    cur.jours += e.jours ?? 0;
    cur.montant += e.montant;
    parPersonne.set(e.nom, cur);
  }
  return Array.from(parPersonne.values()).sort((a, b) => b.montant - a.montant);
}

function WeekHistoryCard({
  semaine,
}: {
  semaine: {
    debut: Date;
    fin: Date;
    estCetteSemaine: boolean;
    menageCount: number;
    menageMontant: number;
    menageEvents: HistoryEventForGroup[];
    cuisineJours: number;
    cuisineMontant: number;
    cuisineEvents: HistoryEventForGroup[];
  };
}) {
  const menageParPersonne = groupHistoryByPerson(semaine.menageEvents);
  const cuisineParPersonne = groupHistoryByPerson(semaine.cuisineEvents);
  const total = semaine.menageMontant + semaine.cuisineMontant;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base font-medium">
          Semaine du {format(semaine.debut, "d MMM", { locale: fr })} au{" "}
          {format(semaine.fin, "d MMM yyyy", { locale: fr })}
          {semaine.estCetteSemaine ? <Badge variant="outline">Cette semaine</Badge> : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune activité cette semaine.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm font-medium">
                Ménage · {semaine.menageCount} {semaine.menageCount > 1 ? "ménages" : "ménage"} ·{" "}
                {semaine.menageMontant} MAD
              </p>
              {menageParPersonne.length > 0 ? (
                <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                  {menageParPersonne.map((p) => (
                    <li key={p.nom}>
                      {p.nom} — {p.jours} {p.jours > 1 ? "jours" : "jour"} = {p.montant} MAD
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Aucun.</p>
              )}
            </div>
            <div>
              <p className="text-sm font-medium">
                Cuisine · {semaine.cuisineJours} {semaine.cuisineJours > 1 ? "jours" : "jour"} · {semaine.cuisineMontant}{" "}
                MAD
              </p>
              {cuisineParPersonne.length > 0 ? (
                <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                  {cuisineParPersonne.map((p) => (
                    <li key={p.nom}>
                      {p.nom} — {p.jours} {p.jours > 1 ? "jours" : "jour"} = {p.montant} MAD
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Aucune.</p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PaymentsSection({
  title,
  role,
  rows,
}: {
  title: string;
  role: "menage" | "cuisine";
  rows: {
    id: string;
    nom: string;
    actif: boolean;
    montant: number;
    affectationIds: string[];
    details: {
      villaId: string | null;
      villaNom: string | null;
      villaNumero: string | null;
      guestName: string;
      montant: number;
    }[];
  }[];
}) {
  const withDue = rows.filter((r) => r.montant > 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {withDue.length === 0 ? (
          <p className="text-sm text-muted-foreground">Rien à payer pour l&apos;instant.</p>
        ) : (
          <div className="space-y-2">
            {withDue.map((r) => (
              <div key={r.id} className="space-y-2 rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <p className="font-medium">{r.nom}</p>
                    {!r.actif ? <Badge variant="outline">Inactif</Badge> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-amber-600 hover:bg-amber-600">{r.montant} MAD dus</Badge>
                    <MarkPaidButton affectationIds={r.affectationIds} personnelNom={r.nom} role={role} details={r.details} />
                  </div>
                </div>
                {/* Le détail (quelle villa, quel client, combien) évite d'avoir à demander
                    "c'est pour quoi ?" à chaque fois qu'un montant apparaît ici. */}
                <div className="space-y-1 border-t pt-2 text-sm text-muted-foreground">
                  {r.details.map((d, i) => (
                    <div key={i} className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        {d.villaNom ? `${d.villaNom} (n°${d.villaNumero})` : "Villa non renseignée"} · {d.guestName}
                      </span>
                      <span className="shrink-0">{d.montant} MAD</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Antécédents : ce qui a déjà été payé (le plus récent d'abord), demandé en plus des dus pour
// se souvenir de qui a été payé quand sans avoir à rouvrir la caisse.
function PaidHistorySection({
  title,
  rows,
}: {
  title: string;
  rows: {
    nom: string;
    total: number;
    items: { villaNom: string | null; villaNumero: string | null; guestName: string; montant: number; payeAt: Date }[];
  }[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun paiement enregistré pour l&apos;instant.</p>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.nom} className="space-y-2 rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium">{r.nom}</p>
                  <Badge variant="secondary">{r.total} MAD payés</Badge>
                </div>
                <div className="space-y-1 border-t pt-2 text-sm text-muted-foreground">
                  {r.items.map((d, i) => (
                    <div key={i} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {d.villaNom ? `${d.villaNom} (n°${d.villaNumero})` : "Villa non renseignée"} · {d.guestName} ·{" "}
                        {format(d.payeAt, "d MMM yyyy", { locale: fr })}
                      </span>
                      <span>{d.montant} MAD</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
