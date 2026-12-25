import { repasDesReservations, semerRepasDepuisAffectations } from "@/lib/cuisine-repas";
import { semerServicesDepuisAffectations, servicesDesReservations } from "@/lib/menage-jours";
import { synchroniserMenageWimiliim, VILLA_WIMILIIM_ID } from "@/lib/equipe-villa-wimiliim";
import { nouveautesVoyageur } from "@/lib/activite-voyageur";
import { etatEspaceVoyageur, preuvesOuverture } from "@/lib/consultations-lien";
import { NouveautesVoyageur } from "@/components/app/nouveautes-voyageur";
import { extrasRecusParDevise } from "@/lib/compta-reservation-format";
import { menageInclusDansOffre, synchroniserEquipeSofya, VILLA_SOFYA_ID } from "@/lib/equipe-villa-sofya";
import Link from "@/components/app/link";
import { and, gte, lte, or, eq, ne, asc, desc, isNotNull, isNull, inArray } from "drizzle-orm";
import {
  format,
  isSameDay,
  isPast,
  isToday,
  isTomorrow,
  startOfDay,
  endOfDay,
  addDays,
  differenceInCalendarDays,
} from "date-fns";
import { fr } from "date-fns/locale";
import { getDb } from "@/db";
import {
  reservations,
  villas,
  domaines,
  maintenanceRecords,
  superhoteSyncLog,
  gendarmerieForms,
  contratsLocation,
  personnel,
  personnelAffectations,
  clients,
} from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import { SyncIcalButton } from "@/components/app/sync-ical-button";
import { SyncBeds24Button } from "@/components/app/sync-beds24-button";
import { LinkBeds24Button } from "@/components/app/link-beds24-button";
import { ImportSuperhoteCsvDialog } from "@/components/app/import-superhote-csv-dialog";
import { type PlanVilla } from "@/components/app/domaine-plan-moderna-ii";
import { JourneeCompteurs, JourneeTitre } from "@/components/app/dashboard-overview";
import { chargerArriveesDocuments, progressionFiche } from "@/lib/arrivees-documents";
import { etatsProlongation, liensProlongation, transfererMenageDepart, type EtatProlongation } from "@/lib/prolongations";
import { EcheancesArrivees } from "@/components/app/echeances-arrivees";
import { type ReservationRow } from "@/components/app/reservation-row-card";
import { ReservationAgendaCard } from "@/components/app/reservation-agenda-card";
import { volsParReservation } from "@/lib/vols";
import { RowIcon, RowTitle, compteurSectionClass, panneauUniClass, panneauUniIconeClass } from "@/components/app/dashboard-ui";
import { IconeAppartement, IconeVilla } from "@/components/app/icones-logement";
import { cn } from "@/lib/utils";
import { type PersonnelAssigne } from "@/components/app/personnel-affectation-editor";
import { BedDouble, Wrench, ChevronLeft, ChevronRight, CircleCheck, MoreVertical, Home } from "lucide-react";
import { nowInMorocco } from "@/lib/now";
import { normaliseCanal } from "@/lib/canal";
import { lienPlateforme } from "@/lib/lien-plateforme";
import { lignesDesReservations, reservationsSoldees } from "@/lib/compta-reservation";
import { resteAEncaisserTexte, ventiler } from "@/lib/compta-reservation-format";
import { paiementsExtrasDesReservations } from "@/lib/encaissements-db";
import { estCanalPlateforme } from "@/lib/revenus-plateforme";
import { villaEstGeree } from "@/lib/domaines-actifs";
import {
  montantMenageDu,
  montantCuisineDu,
  estPayeParProprietaire,
  tarifMenageJournalier,
  nbRepasCuisine,
  TARIF_REPAS,
} from "@/lib/personnel-tarifs";
import { phonesMatch } from "@/lib/phone";
import { buildPersonnelOptions, getQualiteMoyenneById } from "@/lib/personnel-options";
import { reservationRecaps } from "@/db/schema-recaps";
import { filtreTypeLogement, perimetreDuCompte } from "@/lib/vue-villas";

const DAYS_AHEAD = 7;

// Domaines affichés en onglets sur l'accueil, dans cet ordre — Moderna II en premier (onglet par
// défaut, géré par Kamel au quotidien), puis Zaraba et Noria réintégrés depuis leur mise de côté
// du 2026-07-24 (voir domaines-actifs.ts, qui reste inchangé et ne s'applique qu'aux autres pages
// comme /caisse). "Bureau Moderna Agency" n'est pas un domaine loué (0 villa) donc pas d'onglet.
// Prestigia retiré de l'accueil le 2026-10-13 (Kamel : "retire prestigia").
const DASHBOARD_DOMAINES = ["Domaine Moderna II", "Domaine Zaraba", "Noria"];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string }>;
}) {
  const { semaine } = await searchParams;
  // Décalage en nombre de semaines de 7 jours par rapport à aujourd'hui : permet de naviguer
  // vers les semaines passées (ou futures) avec des flèches, sans jamais toucher au "maintenant"
  // réel utilisé pour l'occupation en cours ou les stats "aujourd'hui".
  const offsetSemaines = Number.isFinite(Number(semaine)) ? Math.trunc(Number(semaine)) : 0;
  const db = getDb();
  const now = nowInMorocco();
  const viewAnchor = addDays(now, offsetSemaines * DAYS_AHEAD);
  const rangeStart = startOfDay(viewAnchor);
  const rangeEnd = endOfDay(addDays(viewAnchor, DAYS_AHEAD - 1));

  // Périmètre du compte (lib/perimetre-logements.ts) : Imane = appartements, Mohamed = villas.
  const perimetre = await perimetreDuCompte();
  const filtreType = filtreTypeLogement(perimetre);

  // Toutes les lectures indépendantes partent en même temps (une seule attente réseau vers Neon au
  // lieu d'une dizaine à la file) : la page s'affichait en ~750 ms côté serveur, surtout du temps
  // d'aller-retour base, pas du calcul.
  const [upcoming, activePersonnel, domainesCoords, qualiteById, allClients, upcomingMaintenance, allVillas, activeNow, [lastSync]] = await Promise.all([
    db
    .select({
      id: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      source: reservations.source,
      canal: reservations.canal,
      notes: reservations.notes,
      nbAdultes: reservations.nbAdultes,
      nbEnfants: reservations.nbEnfants,
      guestPhone: reservations.guestPhone,
      villaNom: villas.nom,
      villaNumero: villas.numero,
      villaId: villas.id,
      villaType: villas.type,
      villaPhotoUrl: villas.photoUrl,
      villaNbChambres: villas.nbChambres,
      codeBoitier: villas.codeBoitier,
      codePorteEntree: villas.codePorteEntree,
      codeChambreMaster: villas.codeChambreMaster,
      repasInclusDansLoyer: villas.repasInclusDansLoyer,
      guideBienvenueUrl: villas.guideBienvenueUrl,
      personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
      numeroImmeuble: villas.numeroImmeuble,
      proprietaireTelephone: villas.proprietaireTelephone,
      proprietaireNom: villas.proprietaireNom,
      domaineNom: domaines.nom,
      domaineMapsUrl: domaines.mapsUrl,
      domaineWazeUrl: domaines.wazeUrl,
      domaineSecuritePhone: domaines.securitePhone,
      loyerTotal: reservations.loyerTotal,
      montantPaye: reservations.montantPaye,
      caution: reservations.caution,
      cautionPayee: reservations.cautionPayee,
      devisePaiement: reservations.devisePaiement,
      moyenPaiement: reservations.moyenPaiement,
      beds24BookingId: reservations.beds24BookingId,
      checkinValideAt: reservations.checkinValideAt,
      checkinValidePar: reservations.checkinValidePar,
      checkoutValideAt: reservations.checkoutValideAt,
      checkoutValidePar: reservations.checkoutValidePar,
      brahimPrevenuAt: reservations.brahimPrevenuAt,
      aRelancer: reservations.aRelancer,
      messageArriveeEnvoyeAt: reservations.messageArriveeEnvoyeAt,
      messageBienvenueEnvoyeAt: reservations.messageBienvenueEnvoyeAt,
      messageLocalisationEnvoyeAt: reservations.messageLocalisationEnvoyeAt,
      messageSecuriteEnvoyeAt: reservations.messageSecuriteEnvoyeAt,
      messageCuisineEnvoyeAt: reservations.messageCuisineEnvoyeAt,
      messageCheckoutEnvoyeAt: reservations.messageCheckoutEnvoyeAt,
      messageDepartEnvoyeAt: reservations.messageDepartEnvoyeAt,
      rawData: reservations.rawData,
      beds24RoomId: villas.beds24RoomId,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .leftJoin(domaines, eq(villas.domaineId, domaines.id))
    .where(
      and(
        filtreType,
        ne(reservations.status, "annulee"),
        or(
          and(gte(reservations.checkIn, rangeStart), lte(reservations.checkIn, rangeEnd)),
          and(gte(reservations.checkOut, rangeStart), lte(reservations.checkOut, rangeEnd)),
          // Séjours en cours (arrivés, départ pas encore validé) : toujours chargés, même hors de
          // la semaine affichée, pour la section épinglée "Sur place maintenant".
          and(
            lte(reservations.checkIn, now),
            gte(reservations.checkOut, startOfDay(now)),
            isNull(reservations.checkoutValideAt)
          )
        )
      )
    )
    .orderBy(asc(reservations.checkIn)),
    db.select().from(personnel).where(eq(personnel.actif, true)).orderBy(asc(personnel.nom)),
    db.select({ nom: domaines.nom, latitude: domaines.latitude, longitude: domaines.longitude }).from(domaines),
    getQualiteMoyenneById(db),
    db.select({ nom: clients.nom, telephone: clients.telephone, notes: clients.notes }).from(clients),
    db
      .select({
        id: maintenanceRecords.id,
        equipement: maintenanceRecords.equipement,
        prochaineDatePrevue: maintenanceRecords.prochaineDatePrevue,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        villaId: villas.id,
        villaType: villas.type,
        domaineNom: domaines.nom,
      })
      .from(maintenanceRecords)
      .leftJoin(villas, eq(maintenanceRecords.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(
        and(filtreType, isNotNull(maintenanceRecords.prochaineDatePrevue), lte(maintenanceRecords.prochaineDatePrevue, endOfDay(addDays(now, 30))))
      )
      .orderBy(asc(maintenanceRecords.prochaineDatePrevue)),
    db
      .select({
        id: villas.id,
        nom: villas.nom,
        numero: villas.numero,
        type: villas.type,
        domaineNom: domaines.nom,
      })
      .from(villas)
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(filtreType)
      .orderBy(asc(villas.nom)),
    db
      .select({
        villaId: reservations.villaId,
        guestName: reservations.guestName,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
      })
      .from(reservations)
      .where(
        and(
          ne(reservations.status, "annulee"),
          isNotNull(reservations.checkinValideAt),
          isNull(reservations.checkoutValideAt),
          // Un départ jamais validé ne doit pas garder la villa "occupée" indéfiniment : au-delà
          // du jour de départ prévu, la réservation n'occupe plus le plan.
          gte(reservations.checkOut, startOfDay(now))
        )
      )
      // Si deux réservations restent actives sur la même villa, la plus récente l'emporte.
      .orderBy(asc(reservations.checkIn)),
    db
      .select({ finishedAt: superhoteSyncLog.finishedAt, success: superhoteSyncLog.success })
      .from(superhoteSyncLog)
      .orderBy(desc(superhoteSyncLog.startedAt))
      .limit(1),
  ]);

  // Fiche police / contrat : indicateurs affichés sur chaque carte de réservation. La fiche
  // police est liée directement à la réservation (reservationId) ; le contrat n'a pas ce lien
  // en base, on le rapproche par villa + date d'arrivée identique.
  const reservationIds = upcoming.map((r) => r.id);
  // Villa Sofya : équipe ménage/cuisine fixe (voir equipe-villa-sofya.ts), posée avant la lecture des affectations.
  await synchroniserEquipeSofya(db, upcoming.filter((r) => r.villaId === VILLA_SOFYA_ID).map((r) => r.id));
  // Cuisine repas par repas : les anciennes lignes reçoivent leurs repas équivalents (idempotent).
  await semerRepasDepuisAffectations(db, upcoming.map((r) => ({ id: r.id, checkIn: new Date(r.checkIn), checkOut: new Date(r.checkOut) })));
  const repasParReservation = await repasDesReservations(reservationIds);
  await semerServicesDepuisAffectations(db, upcoming.filter((r) => r.villaId !== VILLA_SOFYA_ID).map((r) => ({ id: r.id, checkIn: new Date(r.checkIn), checkOut: new Date(r.checkOut) })));
  const servicesParReservation = await servicesDesReservations(reservationIds);
  // Séjours prolongés (lib/prolongations.ts) : un seul ménage de fin de séjour, au vrai départ. Celui
  // encore prévu au premier départ passe à la prolongation (ou disparaît si elle a déjà le sien) —
  // rattrape aussi les prolongations faites avant cette règle (Fouad, 2026-12-21, Villa Sofya :
  // Khaoula comptée au départ du séjour Airbnb ET à celui de la prolongation). Idempotent.
  const liensProl = await liensProlongation(reservationIds);
  const originesProlongees = new Set(liensProl.map((l) => l.origineId).filter((id): id is string => Boolean(id)));
  for (const l of liensProl) {
    if (!l.origineId) continue;
    await transfererMenageDepart(l.origineId, l.prolongationId).catch((err) => console.error("Accueil : ménage du séjour prolongé non déplacé", err));
  }
  // Villa Wimiliim : Aicha, femme de ménage fixe (voir equipe-villa-wimiliim.ts) — jamais sur le
  // premier départ d'un séjour prolongé (son ménage est celui de la prolongation).
  await synchroniserMenageWimiliim(db, upcoming.filter((r) => r.villaId === VILLA_WIMILIIM_ID && !originesProlongees.has(r.id)).map((r) => r.id));
  const villaIdsForContrats = Array.from(new Set(upcoming.map((r) => r.villaId).filter((id): id is string => Boolean(id))));
  const [relatedFiches, relatedContrats, relatedAffectations, recapRows] = await Promise.all([
    reservationIds.length > 0
      ? db
          .select({ id: gendarmerieForms.id, reservationId: gendarmerieForms.reservationId, statut: gendarmerieForms.statut })
          .from(gendarmerieForms)
          .where(inArray(gendarmerieForms.reservationId, reservationIds))
      : [],
    villaIdsForContrats.length > 0
      ? db
          .select({
            id: contratsLocation.id,
            villaId: contratsLocation.villaId,
            dateArrivee: contratsLocation.dateArrivee,
            statut: contratsLocation.statut,
          })
          .from(contratsLocation)
          .where(inArray(contratsLocation.villaId, villaIdsForContrats))
      : [],
    reservationIds.length > 0
      ? db
          .select({
            id: personnelAffectations.id,
            reservationId: personnelAffectations.reservationId,
            personnelId: personnelAffectations.personnelId,
            nom: personnel.nom,
            telephone: personnel.telephone,
            role: personnel.role,
            faitAt: personnelAffectations.faitAt,
            nbJours: personnelAffectations.nbJours,
            avecDejeuner: personnelAffectations.avecDejeuner,
            nbRepas: personnelAffectations.nbRepas,
            montantMenage: personnelAffectations.montantMenage,
            payeAt: personnelAffectations.payeAt,
            moment: personnelAffectations.moment,
            commentaire: personnelAffectations.commentaire,
            qualiteNote: personnelAffectations.qualiteNote,
          })
          .from(personnelAffectations)
          .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
          .where(inArray(personnelAffectations.reservationId, reservationIds))
      : [],
    reservationIds.length > 0
      ? db
          .select({
            reservationId: reservationRecaps.reservationId,
            token: reservationRecaps.token,
            devise: reservationRecaps.devise,
            avanceVersee: reservationRecaps.avanceVersee,
            totalFinal: reservationRecaps.totalFinal,
            modeReglement: reservationRecaps.modeReglement,
            remarqueInterne: reservationRecaps.remarqueInterne,
          })
          .from(reservationRecaps)
          .where(inArray(reservationRecaps.reservationId, reservationIds))
      : [],
  ]);
  const ficheStatutByReservation = new Map<string, "complete" | "en_attente">();
  const ficheIdByReservation = new Map<string, string>();
  for (const f of relatedFiches) {
    if (!f.reservationId) continue;
    const current = ficheStatutByReservation.get(f.reservationId);
    if (f.statut === "complete" || current !== "complete") {
      ficheStatutByReservation.set(f.reservationId, f.statut === "complete" ? "complete" : "en_attente");
      ficheIdByReservation.set(f.reservationId, f.id);
    }
  }

  const contratByVillaAndDate = new Map<string, { id: string; statut: "signe" | "en_attente" }>();
  for (const c of relatedContrats) {
    if (!c.villaId || !c.dateArrivee) continue;
    const key = `${c.villaId}|${c.dateArrivee}`;
    const current = contratByVillaAndDate.get(key);
    if (c.statut === "signe" || current?.statut !== "signe") {
      contratByVillaAndDate.set(key, { id: c.id, statut: c.statut === "signe" ? "signe" : "en_attente" });
    }
  }

  // Ménage/cuisine : qui est affecté à ce séjour, pour le voir directement sur la carte et
  // pouvoir confirmer le ménage fait (ou en ajouter/retirer) sans devoir aller sur la page
  // Personnel.
  // Ménage "sejour" (pendant le séjour, à la demande du client) et "depart" (fin de séjour, pour
  // préparer l'arrivée suivante) sont deux équipes potentiellement différentes — voir
  // personnelAffectationMomentEnum dans schema.ts.
  const menageSejourAssignesByReservation = new Map<string, PersonnelAssigne[]>();
  const menageDepartAssignesByReservation = new Map<string, PersonnelAssigne[]>();
  const cuisineAssignesByReservation = new Map<string, PersonnelAssigne[]>();
  const affectationsByReservationForCash = new Map<string, typeof relatedAffectations>();
  for (const a of relatedAffectations) {
    const map =
      a.role === "menage" ? (a.moment === "sejour" ? menageSejourAssignesByReservation : menageDepartAssignesByReservation) : cuisineAssignesByReservation;
    const list = map.get(a.reservationId) ?? [];
    list.push({
      affectationId: a.id,
      personnelId: a.personnelId,
      nom: a.nom,
      telephone: a.telephone,
      faitAt: a.faitAt,
      nbJours: a.nbJours,
      avecDejeuner: a.avecDejeuner,
      nbRepas: a.nbRepas,
      montantMenage: a.montantMenage,
      payeAt: a.payeAt,
      commentaire: a.commentaire,
      qualiteNote: a.qualiteNote,
    });
    map.set(a.reservationId, list);
    const all = affectationsByReservationForCash.get(a.reservationId) ?? [];
    all.push(a);
    affectationsByReservationForCash.set(a.reservationId, all);
  }

  // Récapitulatifs des réservations directes (avance, reste à encaisser, remarque interne, lien).
  const recapByReservation = new Map(
    recapRows.map((x) => {
      const total = x.totalFinal ? Number(x.totalFinal) : null;
      const avance = x.avanceVersee ? Number(x.avanceVersee) : null;
      return [
        x.reservationId,
        {
          token: x.token,
          devise: x.devise,
          avanceVersee: avance,
          reste: total != null ? Math.max(0, Math.round((total - (avance ?? 0)) * 100) / 100) : null,
          modeReglement: x.modeReglement,
          remarqueInterne: x.remarqueInterne,
        },
      ] as const;
    })
  );


  // Coordonnées de chaque domaine (pour trier les options ménage/cuisine par proximité, voir
  // buildPersonnelOptions), précalculées pour chaque domaine avant le rendu — plusieurs séjours
  // partagent le même domaine, pas de cache paresseux pendant le rendu.
  const menageOptionsByDomaine = new Map(domainesCoords.map((d) => [d.nom, buildPersonnelOptions(activePersonnel, "menage", d, qualiteById)]));
  const cuisineOptionsByDomaine = new Map(domainesCoords.map((d) => [d.nom, buildPersonnelOptions(activePersonnel, "cuisine", d, qualiteById)]));
  const menageOptionsSansDomaine = buildPersonnelOptions(activePersonnel, "menage", null, qualiteById);
  const cuisineOptionsSansDomaine = buildPersonnelOptions(activePersonnel, "cuisine", null, qualiteById);
  function menageOptionsFor(domaineNom: string | null) {
    return (domaineNom && menageOptionsByDomaine.get(domaineNom)) || menageOptionsSansDomaine;
  }
  function cuisineOptionsFor(domaineNom: string | null) {
    return (domaineNom && cuisineOptionsByDomaine.get(domaineNom)) || cuisineOptionsSansDomaine;
  }

  // Client connu : rapproché par téléphone (pas par nom, trop instable) — pour retrouver ses
  // habitudes s'il revient sans avoir à ouvrir la page Clients.
  function findClient(guestPhone: string | null) {
    if (!guestPhone) return null;
    return allClients.find((c) => phonesMatch(c.telephone, guestPhone)) ?? null;
  }

  // Reste à encaisser par réservation, pour la pastille du résumé des cartes : lignes facturées et
  // « soldé » lus en deux requêtes pour toute la page. Une erreur de lecture n'empêche jamais
  // l'accueil de s'afficher (pas de pastille, c'est tout).
  const idsResas = upcoming.map((r) => r.id);
  const [lignesParResa, resasSoldees, paiementsExtras] = await Promise.all([lignesDesReservations(idsResas), reservationsSoldees(idsResas), paiementsExtrasDesReservations(idsResas)]).catch((err) => {
    console.error("Accueil : reste à encaisser illisible", err);
    return [null, null, null] as const;
  });
  const aEncaisserDe = (r: (typeof upcoming)[number]): string | null => {
    if (!lignesParResa || !resasSoldees) return null;
    return resteAEncaisserTexte(
      ventiler({
        devise: r.devisePaiement || "EUR",
        loyerTotal: r.loyerTotal != null ? Number(r.loyerTotal) : null,
        montantPaye: r.montantPaye != null ? Number(r.montantPaye) : null,
        lignes: lignesParResa.get(r.id) ?? [],
        couts: [],
        soldeManuel: resasSoldees.has(r.id),
        plateforme: estCanalPlateforme(r.canal),
        extrasRecus: extrasRecusParDevise(lignesParResa.get(r.id) ?? [], paiementsExtras?.get(r.id) ?? [], r.devisePaiement || "EUR", estCanalPlateforme(r.canal)),
      })
    );
  };

  // Avancement des passeports (« 5/6 passeports »), le même que dans « Avant l'arrivée » :
  // même lecture (mise en cache pour la requête, voir chargerArriveesDocuments), donc aucune
  // requête de plus. Une erreur de lecture n'empêche pas l'accueil de s'afficher.
  const progressionParResa = new Map<string, string | null>();
  if (offsetSemaines === 0) {
    const docs = await chargerArriveesDocuments(now, 30).catch((err) => {
      console.error("Accueil : avancement des fiches police illisible", err);
      return [];
    });
    for (const a of docs) progressionParResa.set(a.id, progressionFiche(a.fiche));
  }

  // Espace voyageur ouvert ou non par le client, pour la fiche de chaque séjour (une requête pour
  // toutes les réservations affichées ; une erreur de lecture rend simplement « jamais ouvert »).
  const ouverturesEspace = await preuvesOuverture(idsResas);

  // Prolongations (Fouad, 2026-12-21) : la suite d'un séjour n'a ni documents ni compte à rebours,
  // et le séjour qu'elle prolonge n'a pas de vrai départ. Une erreur de lecture n'empêche jamais
  // l'accueil de s'afficher (rien n'est alors considéré comme prolongé).
  const etatsProl = await etatsProlongation(
    upcoming.map((r) => ({ id: r.id, villaId: r.villaId, checkIn: new Date(r.checkIn), checkOut: new Date(r.checkOut), guestName: r.guestName, guestPhone: r.guestPhone }))
  ).catch((err) => {
    console.error("Accueil : prolongations illisibles", err);
    return new Map<string, EtatProlongation>();
  });

  const upcomingWithDocs = upcoming.map((r) => {
    const ficheStatut = ficheStatutByReservation.get(r.id) ?? null;
    const ficheId = ficheIdByReservation.get(r.id) ?? null;
    const dateKey = r.villaId ? `${r.villaId}|${format(new Date(r.checkIn), "yyyy-MM-dd")}` : null;
    const contrat = dateKey ? (contratByVillaAndDate.get(dateKey) ?? null) : null;
    const contratStatut = contrat?.statut ?? null;
    const contratId = contrat?.id ?? null;
    const menageSejourAssignes = menageSejourAssignesByReservation.get(r.id) ?? [];
    const menageDepartAssignes = menageDepartAssignesByReservation.get(r.id) ?? [];
    const cuisineAssignes = cuisineAssignesByReservation.get(r.id) ?? [];
    // Cash à prévoir pour ce séjour : ménage (200 MAD une fois confirmé fait) + cuisine
    // (100 ou 200 MAD/jour selon petit-déjeuner seul ou avec déjeuner, due au check-out), pas
    // encore payés — pour savoir combien apporter en liquide avant de partir sur place. Jamais
    // pour les villas dont le propriétaire paie directement le personnel.
    const cashAPrevoir = (affectationsByReservationForCash.get(r.id) ?? []).reduce((sum, a) => {
      if (a.payeAt || estPayeParProprietaire(r.personnelPayeParProprietaireNoms, a.nom)) return sum;
      if (menageInclusDansOffre({ villaId: r.villaId, role: a.role, moment: a.moment })) return sum;
      const montant =
        a.role === "menage"
          ? montantMenageDu(a.faitAt, a.nbJours, { domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }, a.montantMenage)
          : montantCuisineDu(a.nbJours, new Date(r.checkIn), new Date(r.checkOut), r.checkoutValideAt, a.avecDejeuner, null, undefined, a.nbRepas);
      return sum + montant;
    }, 0);
    const clientConnu = findClient(r.guestPhone);
    return {
      ...r,
      ...{ rawData: undefined }, // jamais envoyé au navigateur : seul le lien en sort
      lienPlateforme: lienPlateforme(r),
      aEncaisser: aEncaisserDe(r),
      personnelPayeParProprietaireNoms: r.personnelPayeParProprietaireNoms ?? [],
      repasInclusDansLoyer: r.repasInclusDansLoyer ?? false,
      ficheStatut,
      ficheProgression: progressionParResa.get(r.id) ?? null,
      ficheId,
      espaceVoyageur: etatEspaceVoyageur(ouverturesEspace.get(r.id)),
      contratStatut,
      contratId,
      menageSejourAssignes,
      menageDepartAssignes,
      cuisineAssignes,
      cuisineRepas: repasParReservation.get(r.id) ?? [],
      menageServices: servicesParReservation.get(r.id) ?? [],
      menageOptions: menageOptionsFor(r.domaineNom),
      cuisineOptions: cuisineOptionsFor(r.domaineNom),
      cashAPrevoir,
      clientConnu,
      recap: recapByReservation.get(r.id) ?? null,
      prolongation: etatsProl.get(r.id)?.prolongation ?? false,
      prolongationProbable: etatsProl.get(r.id)?.prolongationProbable ?? false,
      prolongeeJusquAu: etatsProl.get(r.id)?.prolongeePar?.checkOut ?? null,
    };
  });

  const upcomingByDomaine = new Map(
    DASHBOARD_DOMAINES.map((d) => [d, upcomingWithDocs.filter((r) => r.domaineNom === d)])
  );

  // Clients encore dans les villas (arrivés, check-out pas validé), épinglés en haut de l'accueil
  // pour pouvoir modifier/ajouter des choses pendant le séjour (Kamel, 2026-11-15). Les blocages
  // (dates fermées) n'ont pas de voyageur, donc exclus.
  const suiteCommencee = (id: string) => {
    const suiteId = etatsProl.get(id)?.prolongeePar?.id;
    const suite = suiteId ? upcomingWithDocs.find((s) => s.id === suiteId) : undefined;
    return Boolean(suite && new Date(suite.checkIn) <= now);
  };
  const surPlaceByDomaine = new Map(
    DASHBOARD_DOMAINES.map((d) => [
      d,
      upcomingWithDocs
        .filter(
          (r) =>
            r.domaineNom === d &&
            new Date(r.checkIn) <= now &&
            !r.checkoutValideAt &&
            new Date(r.checkOut) >= startOfDay(now) &&
            !(r.canal && normaliseCanal(r.canal) === "bloque") &&
            // Séjour prolongé dont la suite a commencé : le voyageur n'apparaît qu'une fois, sur la suite.
            !suiteCommencee(r.id)
        )
        .sort((a, b) => new Date(a.checkOut).getTime() - new Date(b.checkOut).getTime()),
    ])
  );

  const allVillasGerees = allVillas.filter((v) => villaEstGeree(v.nom));

  // Occupation réelle = check-in validé sur place mais check-out pas encore validé (pas juste
  // la période de la réservation) : reflète qui a vraiment les clés en ce moment, pas le calendrier.
  const occupiedVillaIds = new Set(activeNow.map((r) => r.villaId));
  const occupantByVillaId = new Map(activeNow.filter((r) => r.villaId).map((r) => [r.villaId as string, r]));
  const villasLibres = allVillasGerees.filter((v) => !occupiedVillaIds.has(v.id));
  const maintenanceByDomaine = new Map(
    DASHBOARD_DOMAINES.map((d) => [d, upcomingMaintenance.filter((m) => m.domaineNom === d)])
  );

  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(viewAnchor, i));

  // Plus d'onglets par domaine (Kamel, 2026-12-15 : « tout en une seule info ») : tous les domaines
  // sont regroupés dans une même vue, triée par date comme avant.
  const toutesResas = DASHBOARD_DOMAINES.flatMap((d) => upcomingByDomaine.get(d)!);
  // Vols FlightAware déjà connus (lecture seule d'une petite table) : les cartes d'arrivée en tirent la vraie position de l'avion.
  const volsConnus = await volsParReservation(toutesResas.map((r) => r.id)).catch(() => new Map());
  for (const r of toutesResas) Object.assign(r, { vol: volsConnus.get(r.id) ?? null });
  const toutesSurPlace = DASHBOARD_DOMAINES.flatMap((d) => surPlaceByDomaine.get(d)!).sort(
    (a, b) => new Date(a.checkOut).getTime() - new Date(b.checkOut).getTime()
  );
  const toutesMaintenances = DASHBOARD_DOMAINES.flatMap((d) => maintenanceByDomaine.get(d)!);

  const nouveautesVoyageurs = await nouveautesVoyageur();

  // « Tâches du jour » retiré de l'accueil (Kamel, 2026-12-09 : « on l'utilise pas, supprime-la ») :
  // le bloc et sa lecture des séjours voisins ne sont plus calculés.

  return (
    // Les onglets englobent aussi l'en-tête (2026-12-09) : les compteurs Arrivées / Départs / Sur
    // place suivent l'onglet ouvert, comme la liste dessous.
    <div className="flex w-full max-w-full flex-col gap-4">
      {/* Bloc "aujourd'hui" (date, compteurs du jour, échéances) — seulement
          sur la semaine en cours : il parle d'aujourd'hui, pas de la semaine affichée. */}
      {/* 2026-12-10 (Kamel : « la navigation de semaine en dessous du grand titre ») : le titre et
          les flèches « semaine précédente / suivante » sont toujours là, même en dehors de la
          semaine en cours ; compteurs et échéances restent propres à aujourd'hui. */}
      <section className="cascade space-y-3" aria-label="Aujourd'hui">
          {/* relative z-20 : l'animation « cascade » donne à chaque bloc son propre calque ; sans ça,
              « Avant l'arrivée » recouvre le menu Options (synchro Beds24) quand on l'ouvre. */}
          <div className="relative z-20 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            <div className="min-w-0 space-y-2">
              {/* 2026-12-15 (Kamel : « plus minimaliste et épuré ») : le bouton d'options (synchro,
                  import) monte à droite de la date. Il occupait seul une rangée entière, d'où une
                  bande vide au-dessus de « Sur place maintenant ». Marges négatives : la rangée garde
                  la hauteur du titre. */}
              <div className="flex items-center justify-between gap-1">
                {/* 2026-12-21 (Kamel) : la date et « Cette semaine » sur la même ligne. Si la date
                    est trop longue pour l'écran (ou le texte agrandi), la navigation passe dessous. */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-2">
                  <JourneeTitre now={now} />
                  <SemaineNav offsetSemaines={offsetSemaines} rangeStart={rangeStart} rangeEnd={rangeEnd} />
                </div>
                {/* Synchro/import : rarement utilisés au quotidien, repliés derrière un seul bouton. */}
                <details className="group relative -my-2 -mr-2 shrink-0">
                  <summary
                    className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg text-muted-foreground marker:content-none hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden"
                    aria-label="Options"
                    title="Options"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </summary>
                  <div className="absolute right-0 top-full z-30 mt-1.5 w-[min(18rem,calc(100vw-2rem))] space-y-2 rounded-xl border border-border bg-popover p-3 shadow-lg">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Synchronisation</p>
                    <div className="flex flex-col gap-1.5">
                      <SyncIcalButton className="w-full" />
                      <SyncBeds24Button className="w-full" />
                      <LinkBeds24Button className="w-full" />
                      <ImportSuperhoteCsvDialog />
                    </div>
                    {/* Seulement si elle est récente : une « dernière synchro (échec) » vieille de plusieurs
                        semaines (ancienne synchro Superhote) n'apprend rien et inquiète pour rien. */}
                    {lastSync?.finishedAt && differenceInCalendarDays(now, lastSync.finishedAt) <= 7 ? (
                      <p className="text-xs text-muted-foreground">
                        Dernière synchro {lastSync.success === false ? "(échec)" : ""} : {format(lastSync.finishedAt, "d MMM HH:mm", { locale: fr })}
                      </p>
                    ) : null}
                  </div>
                </details>
              </div>
            </div>
            {offsetSemaines === 0 ? (
              <div aria-label="Votre journée" className="min-w-0 lg:max-w-[28rem]">
                <JourneeCompteurs
                  arrivees={toutesResas.filter((r) => isSameDay(new Date(r.checkIn), now)).length}
                  departs={toutesResas.filter((r) => isSameDay(new Date(r.checkOut), now)).length}
                  surPlace={toutesSurPlace.length}
                />
              </div>
            ) : null}
          </div>
          {/* Compteurs permanents fiche police + contrat (Fouad, 2026-10-31). */}
          {offsetSemaines === 0 ? <EcheancesArrivees now={now} /> : null}
        </section>

      {/* 2026-12-17 (Kamel : « on perd trop d'espace », après le calendrier) : tout l'accueil
          resserré — moins de vide entre les blocs, lignes et cartes plus basses. */}
      <div className="flex flex-col gap-4">
        {/* Arrivée en cascade (globals.css) : la date et « Avant l'arrivée » d'abord, puis ces blocs
            l'un après l'autre, puis les jours de l'agenda. */}
        <div className="cascade space-y-4" style={{ "--cascade-debut": 2 } as React.CSSProperties}>
          <NouveautesVoyageur nouveautes={nouveautesVoyageurs} />

          <SurPlaceMaintenant reservations={toutesSurPlace} />

          <div className="space-y-3">
            <Agenda reservations={toutesResas} days={days} now={now} semaineCourante={offsetSemaines === 0} surPlaceIds={new Set(toutesSurPlace.map((r) => r.id))} />
          </div>

          <MaintenanceCard maintenance={toutesMaintenances} />
        </div>
      </div>
    </div>
  );
}

// Section épinglée : les clients actuellement dans les villas. Cartes repliées (même carte que
// l'agenda, donc équipe, notes, prolongation, paiement... restent modifiables), triées par départ.
function SurPlaceMaintenant({ reservations: resas }: { reservations: ReservationRow[] }) {
  if (resas.length === 0) return null;
  return (
    // 2026-12-09 (Kamel : « sobre et ludique, avec de jolies icônes, que ça crée une cassure avec
    // le reste ») : un panneau à part des cartes de l'agenda. Une ligne par séjour avec l'essentiel
    // seulement (logement + numéro, voyageur, WhatsApp, départ, reste à encaisser) ; le détail
    // complet reste à un clic.
    // 2026-12-20 au soir (Kamel : « même le Sur place maintenant faut le changer, le background
    // c'est pas top du tout », puis « mets des fonds unis ») : plus de dégradé bordeaux, un panneau
    // uni (panneauUniClass), comme « Avant l'arrivée ».
    <section id="sur-place" className={cn("scroll-mt-20", panneauUniClass)} aria-label="Clients sur place">
      <div className="flex items-center gap-2 px-4 pb-1 pt-3">
        <span className={panneauUniIconeClass}>
          <BedDouble className="h-3.5 w-3.5" />
        </span>
        <h2 className="text-[0.9375rem] font-semibold">Sur place maintenant</h2>
        <span className={compteurSectionClass}>{resas.length}</span>
      </div>
      {/* 2026-12-21, Fouad : « entre les appartements et les villas, je m'y perds ». Deux groupes,
          Villas puis Appartements, chacun avec son icône (celles de l'accueil) et son nombre ; un
          logement sans type connu va dans « Autres ». Dans chaque groupe, toujours trié par départ. */}
      {GROUPES_SUR_PLACE.map((g) => {
        const lignes = resas.filter((r) => (r.villaType ?? null) === g.type);
        if (lignes.length === 0) return null;
        return (
          <div key={g.cle} role="group" aria-label={g.nom}>
            <div className="flex items-center gap-2 border-t bg-muted/60 px-4 py-1.5">
              {g.Icone ? <g.Icone className="h-[1.125rem] w-[1.125rem] text-foreground" aria-hidden /> : null}
              <h3 className="text-[0.8125rem] font-semibold">{g.nom}</h3>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">{lignes.length}</span>
            </div>
            <div className="divide-y border-t">
              {lignes.map((r) => (
                <ReservationAgendaCard key={`surplace-${r.id}`} r={r} kind="in" surPlace />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

const GROUPES_SUR_PLACE = [
  { cle: "villa", type: "villa", nom: "Villas", Icone: IconeVilla },
  { cle: "appartement", type: "appartement", nom: "Appartements", Icone: IconeAppartement },
  { cle: "autre", type: null, nom: "Autres", Icone: null },
] as const;

// Navigation de semaine, à la suite de la date. Les flèches gardent l'onglet actif (même URL,
// paramètre semaine). 2026-12-21 (Kamel : « 8 arrivées et 9 départs, retire-le, laisse que les
// arrivées, départs et sur place ») : plus de bilan de la semaine à droite, les trois compteurs du
// jour suffisent.
function SemaineNav({ offsetSemaines, rangeStart, rangeEnd }: { offsetSemaines: number; rangeStart: Date; rangeEnd: Date }) {
  const hrefSemaine = (n: number) => (n === 0 ? "/dashboard" : `/dashboard?semaine=${n}`);
  return (
    <>
      <div className="inline-flex h-8 shrink-0 items-center rounded-full border border-border bg-card p-0.5">
        <Link
          href={hrefSemaine(offsetSemaines - 1)}
          className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Semaine précédente"
          title="Semaine précédente"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <h2 className="px-0.5 text-[0.8125rem] font-semibold tracking-tight sm:text-sm">
          {offsetSemaines === 0
            ? "Cette semaine"
            : `${format(rangeStart, "d MMM", { locale: fr })} – ${format(rangeEnd, "d MMM yyyy", { locale: fr })}`}
        </h2>
        <Link
          href={hrefSemaine(offsetSemaines + 1)}
          className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Semaine suivante"
          title="Semaine suivante"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
      {offsetSemaines !== 0 ? (
        <Link href="/dashboard" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Revenir à aujourd&apos;hui
        </Link>
      ) : null}
    </>
  );
}

// Agenda de la semaine : un en-tête par jour (collant sous la barre du haut pendant le
// défilement), puis une carte repliable par check-in / check-out, triées par heure réelle
// (les check-out le matin, les check-in l'après-midi). Les jours sans rien sont regroupés en une
// seule ligne discrète plutôt qu'une carte vide chacun.
function Agenda({
  reservations: toutesLesLignes,
  days,
  now,
  semaineCourante,
  surPlaceIds,
}: {
  reservations: ReservationRow[];
  days: Date[];
  now: Date;
  semaineCourante: boolean;
  // Séjours épinglés dans « Sur place maintenant », juste au-dessus.
  surPlaceIds: Set<string>;
}) {
  type Item = { r: ReservationRow; kind: "in" | "out"; at: Date };
  // Les blocages (travaux, vérifications internes…) ne sont pas des voyageurs : pas de carte
  // Arrivée/Départ chacun (Gaspard apparaissait deux fois le même jour, 2026-12-15). Ils sont
  // résumés en une seule ligne discrète par jour, sous les vraies arrivées/départs.
  const estBloque = (r: ReservationRow) => Boolean(r.canal && normaliseCanal(r.canal) === "bloque");
  const resas = toutesLesLignes.filter((r) => !estBloque(r));
  const blocages = toutesLesLignes.filter(estBloque);
  const villasBloqueesLe = (day: Date) =>
    Array.from(
      new Set(
        blocages
          .filter((r) => isSameDay(new Date(r.checkIn), day) || isSameDay(new Date(r.checkOut), day))
          .map((r) => r.villaNom ?? "Logement"),
      ),
    );
  const parJour = days.map((day) => {
    const items: Item[] = [
      ...resas.filter((r) => isSameDay(new Date(r.checkIn), day)).map((r) => ({ r, kind: "in" as const, at: new Date(r.checkIn) })),
      ...resas.filter((r) => isSameDay(new Date(r.checkOut), day)).map((r) => ({ r, kind: "out" as const, at: new Date(r.checkOut) })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    return { day, items, bloquees: villasBloqueesLe(day) };
  });

  // Regroupe les jours vides consécutifs.
  const blocs: ({ type: "jour"; day: Date; items: Item[]; bloquees: string[] } | { type: "vides"; days: Date[] })[] = [];
  for (const { day, items, bloquees } of parJour) {
    if (items.length > 0) {
      blocs.push({ type: "jour", day, items, bloquees });
    } else {
      const dernier = blocs[blocs.length - 1];
      if (dernier && dernier.type === "vides") dernier.days.push(day);
      else blocs.push({ type: "vides", days: [day] });
    }
  }

  const total = parJour.reduce((n, j) => n + j.items.length, 0);

  return (
    <section className="cascade space-y-2.5" style={{ "--cascade-debut": 4 } as React.CSSProperties} aria-label="Agenda de la semaine">
      {total === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Aucun check-in ni check-out sur cette semaine.
        </p>
      ) : null}
      {blocs.map((bloc) => {
        if (bloc.type === "vides") {
          // En minuscules dans la phrase (« Aujourd'hui, demain et dimanche 6 »), majuscule remise au début.
          const libelles = bloc.days.map((d) => libelleJour(d, semaineCourante, true).toLowerCase());
          const texte = libelles.length === 1 ? libelles[0] : `${libelles.slice(0, -1).join(", ")} et ${libelles[libelles.length - 1]}`;
          return (
            <p key={format(bloc.days[0], "yyyy-MM-dd")} className="py-1 text-sm text-muted-foreground">
{texte.charAt(0).toUpperCase() + texte.slice(1)} : rien de prévu.
            </p>
          );
        }
        const cash = estimerCashJour(bloc.items.filter((i) => i.kind === "out").map((i) => i.r));
        const nbIn = bloc.items.filter((i) => i.kind === "in").length;
        const nbOut = bloc.items.length - nbIn;
        return (
          // Clé = le JOUR, pas l'instant. `bloc.day` vient de « maintenant + i jours » et porte donc
          // l'heure à la milliseconde : avec toISOString(), la clé changeait à chaque rendu serveur.
          // Chaque clic qui enregistre (cuisinière, femme de ménage, petit-déjeuner…) rafraîchit
          // l'accueil ; React croyait alors à un nouveau bloc, le reconstruisait, et toutes les
          // cartes dépliées se refermaient — Kamel, 2026-12-04 : « ça enregistre, mais il faut
          // revenir, recommencer, recliquer ».
          <div key={format(bloc.day, "yyyy-MM-dd")} className="space-y-1.5">
            {/* 2026-12-17 (Kamel : « quand je scrolle, la date freeze ») : la date du jour ne reste plus
                collée en haut sur téléphone, seulement sur ordinateur. */}
            <div className="-mx-4 bg-background md:sticky md:top-safe-header md:z-10 md:-mx-6">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 bg-muted/40 px-4 py-1.5 md:px-6">
                {/* « Lundi · 7 décembre », ou « Aujourd'hui · vendredi 4 décembre » : le jour de la
                    semaine n'est plus écrit deux fois (« Lundi lundi 7 décembre »). */}
                <h3 className="text-[0.9375rem] font-semibold first-letter:uppercase">{libelleJour(bloc.day, semaineCourante, false)}</h3>
                <span className="text-sm text-muted-foreground">
                  {format(bloc.day, semaineCourante && (isToday(bloc.day) || isTomorrow(bloc.day)) ? "EEEE d MMMM" : "d MMMM", { locale: fr })}
                </span>
                {/* Bilan de la semaine : à droite sur ordinateur ; sur téléphone la ligne est prise par la
          date et la navigation, et l'agenda dessous le détaille jour par jour. */}
      <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
                  {nbIn > 0 ? `${nbIn} arrivée${nbIn > 1 ? "s" : ""}` : null}
                  {nbIn > 0 && nbOut > 0 ? " · " : null}
                  {nbOut > 0 ? `${nbOut} départ${nbOut > 1 ? "s" : ""}` : null}
                </span>
                {cash.total > 0 ? (
                  <span
                    className="basis-full truncate text-xs text-amber-700 md:whitespace-normal dark:text-amber-400"
                    title={cash.detail}
                  >
                    Prévoir {cash.total} MAD en liquide pour le ménage/la cuisine · {cash.detail}
                  </span>
                ) : null}
              </div>
            </div>
            {/* 2026-12-20 (Kamel : « au lieu d'avoir une seule ligne, on peut avoir deux arrivées sur
                la même ligne ») : les arrivées et départs du jour sont des tuiles dans une grille —
                deux par rangée sur téléphone, trois puis quatre quand la colonne s'élargit. La
                grille se règle sur la largeur de la colonne elle-même (@container), pas de l'écran :
                menu latéral ouvert ou fermé, les tuiles gardent une largeur lisible. Très petit
                écran ou très gros texte : une par rangée. À deux par rangée, la dernière tuile d'un
                nombre impair prend toute la rangée (variante :last-child:nth-child(odd)) : pas de case
                vide à côté d'elle (« rien ne dépasse », et pas de trou non plus). */}
            <div className="@container space-y-1.5">
              <div className="grid grid-cols-1 gap-2 @min-[19rem]:grid-cols-2 @min-[19rem]:@max-[44rem]:[&>*:last-child:nth-child(odd)]:col-span-full @min-[44rem]:grid-cols-3 @min-[62rem]:grid-cols-4">
              {bloc.items.map(({ r, kind }) => {
                // Arrivée déjà validée d'un client sur place : sa fiche complète est épinglée dans
                // « Sur place maintenant » (même détail, plus le check-out). Ici, une tuile légère
                // qui y renvoie, au lieu de la même fiche une deuxième fois (2026-12-09).
                if (kind === "in" && r.checkinValideAt && surPlaceIds.has(r.id)) {
                  return (
                    <a
                      key={`${kind}-${r.id}`}
                      href="#sur-place"
                      className="flex min-w-0 flex-col gap-2 rounded-2xl border border-dashed border-border p-3 text-muted-foreground transition-colors hover:bg-muted/40"
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-[1.25rem] font-semibold leading-none tracking-tight tabular-nums">{format(new Date(r.checkIn), "HH:mm")}</span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-emerald-700 dark:text-emerald-400">
                          <CircleCheck className="h-3.5 w-3.5" />
                          Arrivé
                        </span>
                      </span>
                      <span className="min-w-0 space-y-0.5">
                        <span className="block truncate text-[0.9375rem] font-semibold leading-tight text-foreground">{r.villaNom ?? "Logement"}</span>
                        <span className="block truncate text-[0.8125rem] leading-tight">{r.guestName}</span>
                      </span>
                      <span className="mt-auto text-xs">Voir « Sur place » ↑</span>
                    </a>
                  );
                }
                // Une tuile par arrivée ou départ ; un toucher ouvre la fiche du séjour.
                return <ReservationAgendaCard key={`${kind}-${r.id}`} r={r} kind={kind} />;
              })}
              </div>
              {bloc.bloquees.length > 0 ? (
                <p className="px-1 text-xs text-muted-foreground">Blocages (travaux, interne) : {bloc.bloquees.join(", ")}</p>
              ) : null}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function libelleJour(day: Date, semaineCourante: boolean, avecDate: boolean): string {
  if (semaineCourante && isToday(day)) return "Aujourd'hui";
  if (semaineCourante && isTomorrow(day)) return "Demain";
  return avecDate ? format(day, "EEEE d", { locale: fr }) : format(day, "EEEE", { locale: fr });
}

function MaintenanceCard({ maintenance }: { maintenance: MaintenanceRow[] }) {
  if (maintenance.length === 0) return null;
  return (
    <section className="rounded-xl border border-border bg-card" aria-label="Entretiens à prévoir">
      <div className="flex min-h-11 items-center gap-3 px-4 py-2">
        <RowIcon icon={Wrench} tone="attente" />
        <RowTitle sub="Sur les 30 prochains jours">
          Entretiens à prévoir
          <span className="ml-1.5 font-normal text-muted-foreground">· {maintenance.length}</span>
        </RowTitle>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {maintenance.map((m) => {
          const overdue = isPast(new Date(m.prochaineDatePrevue!));
          return (
            <li key={m.id}>
              <Link href="/maintenance" className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-muted/50">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{m.equipement}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {m.villaNom ? `${m.villaNom} (n°${m.villaNumero})` : "Villa non renseignée"}
                  </span>
                </span>
                <Badge variant={overdue ? "destructive" : "outline"} className="shrink-0">
                  {overdue ? "En retard" : "Prévu"} · {format(new Date(m.prochaineDatePrevue!), "d MMM", { locale: fr })}
                </Badge>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type MaintenanceRow = {
  id: string;
  equipement: string;
  prochaineDatePrevue: Date | null;
  villaNom: string | null;
  villaNumero: string | null;
  villaId: string | null;
  villaType: "villa" | "appartement" | null;
  domaineNom: string | null;
};

// Estimation de ce qu'il faudra prévoir en liquide pour le ménage/la cuisine d'un départ,
// même si rien n'est encore confirmé fait (contrairement à cashAPrevoir, qui ne compte que ce
// qui est déjà dû) — sert à savoir combien apporter avant même d'être sur place. Un ménage
// affecté est supposé se faire (200 MAD/personne) ; une cuisine affectée est comptée sur toute
// la durée du séjour si aucun nombre de jours n'a encore été précisé. Le détail par personne est
// gardé (pas juste le total) pour l'afficher directement dans le résumé du jour.
function estimateCashDetailPourDepart(r: ReservationRow): { nom: string; montant: number }[] {
  const detail: { nom: string; montant: number }[] = [];
  for (const a of r.menageDepartAssignes) {
    if (a.payeAt || estPayeParProprietaire(r.personnelPayeParProprietaireNoms, a.nom)) continue;
    detail.push({ nom: a.nom, montant: (a.nbJours ?? 1) * tarifMenageJournalier({ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }) });
  }
  for (const a of r.cuisineAssignes) {
    if (a.payeAt || estPayeParProprietaire(r.personnelPayeParProprietaireNoms, a.nom)) continue;
    const nuits = Math.max(1, differenceInCalendarDays(new Date(r.checkOut), new Date(r.checkIn)));
    detail.push({ nom: a.nom, montant: nbRepasCuisine(a, nuits) * TARIF_REPAS });
  }
  return detail;
}

// Total et détail du liquide à prévoir pour les départs d'un jour (ex. "Villa Nessya : Khadija
// MASLIK 800 MAD ; Villa Tania : Fatiha 200 MAD").
function estimerCashJour(departs: ReservationRow[]): { total: number; detail: string } {
  const parVilla = departs
    .map((r) => {
      const detail = estimateCashDetailPourDepart(r);
      if (detail.length === 0) return null;
      return {
        villaNom: r.villaNom ?? "Villa",
        total: detail.reduce((sum, d) => sum + d.montant, 0),
        noms: detail.map((d) => `${d.nom} ${d.montant} MAD`).join(", "),
      };
    })
    .filter((v): v is { villaNom: string; total: number; noms: string } => v !== null);
  return {
    total: parVilla.reduce((sum, v) => sum + v.total, 0),
    detail: parVilla.map((v) => `${v.villaNom} : ${v.noms}`).join(" ; "),
  };
}
