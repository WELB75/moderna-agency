import { petitDejOffert } from "@/lib/petit-dej-offert";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { contratsLocation, domaines, gendarmerieForms, gendarmerieOccupants, reservations, villas } from "@/db/schema";
import { SERVICES_BAGAGES_DEPART } from "@/lib/services-catalogue";
import { nomCourt, voyageursDistincts } from "@/lib/fiche-police-progression";
import { demandesServices } from "@/db/schema-services";
import { EspaceVoyageur, type DonneesEspaceVoyageur, type Onglet } from "@/components/app/espace-voyageur";
import { confirmerRetourPaiementExtras } from "@/lib/actions/services-voyageur";
import { tracerOuvertureLien } from "@/lib/consultations-lien";
import { nombreAdultesAttendus } from "@/lib/arrivees-documents";
import { formatEuros } from "@/lib/caution/regles";
import { etatPageCaution } from "@/lib/caution/service";
import { verrouAcces } from "@/lib/caution/acces";
import { stripeConfigure } from "@/lib/caution/stripe";
import { assurerColonnesExtras } from "@/lib/extras-paiement";
import { extrasPourVoyageur } from "@/lib/extras-voyageur";
import { nowInMorocco } from "@/lib/now";
import { demandeVerrouillee } from "@/lib/annulation-services";
import { typeVillaCuisine } from "@/lib/services-catalogue";
import { lireCoordonnees, lirePropositions } from "@/lib/activite-voyageur";
import { marquerPropositionsVues } from "@/lib/actions/espace-voyageur";
import { reinitialiserReservationTest } from "@/lib/test-voyageur";
import { temperaturePiscine } from "@/lib/piscine-temperature";
import { codePromoDeLaReservation } from "@/lib/fidelisation";
import { PROPOSITIONS } from "@/lib/propositions-voyageur";

export const metadata: Metadata = {
  title: "Votre séjour — Superhosts",
  robots: { index: false, follow: false },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ONGLETS = new Set<Onglet>(["sejour", "arrivee", "extras", "documents", "contact"]);

// Contact du voyageur (Kamel, 2026-12-14) : aucun prénom, seulement « Moderna Agency ». Villas : les
// boutons WhatsApp vont au villa manager (+33 7 68 90 79 66) ; appartements : à la ligne de
// l'agence (+212 6 68 73 09 09). La ligne de l'agence est de toute façon affichée partout.
const CONTACT_VILLA = { whatsapp: "+33768907966", telephone: "+33 7 68 90 79 66", nom: "Moderna Agency", role: "" };
const CONTACT_APPARTEMENT = { whatsapp: "+212668730909", telephone: "+212 6 68 73 09 09", nom: "Moderna Agency", role: "" };

// Codes d'accès, WiFi, immeuble et appartement : visibles dans l'espace à partir de minuit (heure
// marocaine) du jour de l'arrivée, jusqu'au départ — jamais envoyés au navigateur avant (filtrés
// ici, côté serveur). Kamel, 2026-12-24 : plutôt « dans la nuit » que la veille à 8h.
const HEURE_AFFICHAGE_CODES = 0;

function numeroUtile(v: string | null | undefined): string | null {
  const t = String(v ?? "").trim();
  return t && t !== "?" ? t : null;
}

function dateIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Espace voyageur unifié (2026-12-05, sur le modèle de la Guest Page SuperHote) : réservation,
// arrivée (adresse, codes différés, guide), extras à commander et payer en ligne, documents (fiche
// police, conditions de séjour, caution), contact — une seule adresse à envoyer au voyageur.
// Sans compte : l'UUID aléatoire de la réservation borne la portée, comme avant (2026-11-18).
export default async function SejourPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const sp = await searchParams;
  const ongletDemande = typeof sp.onglet === "string" && ONGLETS.has(sp.onglet as Onglet) ? (sp.onglet as Onglet) : "sejour";
  const retourPaiement = sp.paiement === "ok" ? "ok" : sp.paiement === "annule" ? "annule" : null;
  if (retourPaiement === "ok" && typeof sp.cs === "string") await confirmerRetourPaiementExtras(sp.cs);

  await assurerColonnesExtras();
  const db = getDb();

  // Lien de test (?reset=1) : remet la réservation de test à zéro avant d'afficher la page.
  const reinitialise = sp.reset === "1" && (await reinitialiserReservationTest(id));

  const [resa] = await db
    .select({
      id: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      status: reservations.status,
      canal: reservations.canal,
      beds24BookingId: reservations.beds24BookingId,
      nbAdultes: reservations.nbAdultes,
      nbEnfants: reservations.nbEnfants,
      guestsCount: reservations.guestsCount,
      villaId: villas.id,
      villaNom: villas.nom,
      villaType: villas.type,
      villaNumero: villas.numero,
      villaImmeuble: villas.numeroImmeuble,
      villaPhotoUrl: villas.photoUrl,
      galleryUrls: villas.galleryUrls,
      codeWifi: villas.codeWifi,
      codeBoitier: villas.codeBoitier,
      codePorteEntree: villas.codePorteEntree,
      codeChambreMaster: villas.codeChambreMaster,
      guideUrl: villas.guideBienvenueUrl,
      repasInclus: villas.repasInclusDansLoyer,
      domaineNom: domaines.nom,
      domaineAdresse: domaines.adresse,
      domaineMapsUrl: domaines.mapsUrl,
      domaineWazeUrl: domaines.wazeUrl,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .leftJoin(domaines, eq(villas.domaineId, domaines.id))
    .where(eq(reservations.id, id))
    .limit(1);
  if (!resa || resa.status === "annulee") notFound();

  // Preuve que le voyageur a bien ouvert le lien : IP, pays, ville et heure, enregistrés après la
  // réponse (voir lib/consultations-lien.ts). Visible côté équipe sur la fiche réservation.
  await tracerOuvertureLien(resa.id, "sejour");

  const arrivee = dateIso(new Date(resa.checkIn));
  const depart = dateIso(new Date(resa.checkOut));
  const nbNuits = Math.max(1, Math.round((Date.parse(`${depart}T00:00:00Z`) - Date.parse(`${arrivee}T00:00:00Z`)) / 86_400_000));

  const verrou = await verrouAcces(resa.id);

  const [demandes, fiches, contratsVilla, caution] = await Promise.all([
    db
      .select({
        id: demandesServices.id,
        serviceKey: demandesServices.serviceKey,
        serviceLabel: demandesServices.serviceLabel,
        jour: demandesServices.jour,
        heure: demandesServices.heure,
        nbPersonnes: demandesServices.nbPersonnes,
        statut: demandesServices.statut,
        montantMad: demandesServices.montantMad,
        paiementStatut: demandesServices.paiementStatut,
        photoUrl: demandesServices.photoUrl,
        bagageEtape: demandesServices.bagageEtape,
      })
      .from(demandesServices)
      .where(eq(demandesServices.reservationId, id))
      .orderBy(asc(demandesServices.jour), asc(demandesServices.heure)),
    db
      .select({
        id: gendarmerieForms.id,
        statut: gendarmerieForms.statut,
        contratId: gendarmerieForms.contratId,
        nbAdultesPrevu: gendarmerieForms.nbAdultesPrevu,
      })
      .from(gendarmerieForms)
      .where(eq(gendarmerieForms.reservationId, id))
      .orderBy(asc(gendarmerieForms.createdAt)),
    // Le contrat n'est pas lié à la réservation en base : rapproché par villa + date d'arrivée,
    // comme dans lib/arrivees-documents.ts.
    resa.villaId
      ? db
          .select({ id: contratsLocation.id, statut: contratsLocation.statut })
          .from(contratsLocation)
          .where(and(eq(contratsLocation.villaId, resa.villaId), eq(contratsLocation.dateArrivee, arrivee)))
      : Promise.resolve([] as { id: string; statut: string }[]),
    verrou.beds24BookingId && stripeConfigure() ? etatPageCaution(verrou.beds24BookingId).catch(() => null) : Promise.resolve(null),
  ]);

  const occupants =
    fiches.length > 0
      ? await db
          .select({
            formId: gendarmerieOccupants.formId,
            nom: gendarmerieOccupants.nom,
            prenom: gendarmerieOccupants.prenom,
            numeroPiece: gendarmerieOccupants.numeroPiece,
            dateNaissance: gendarmerieOccupants.dateNaissance,
          })
          .from(gendarmerieOccupants)
          .where(inArray(gendarmerieOccupants.formId, fiches.map((f) => f.id)))
          .orderBy(asc(gendarmerieOccupants.createdAt))
      : [];
  const fichesComptees = fiches.map((f) => {
    const personnes = voyageursDistincts(occupants.filter((o) => o.formId === f.id));
    // Prénoms seuls côté voyageur, comme sur la fiche publique.
    return { ...f, occupants: personnes.length, prenoms: personnes.map((p) => nomCourt({ prenom: p.prenom || p.nom, nom: null })) };
  });

  // Fiche police : une fiche complète l'emporte, sinon celle qui a reçu le plus de passeports.
  const fiche = fichesComptees.reduce<(typeof fichesComptees)[number] | null>((meilleure, f) => {
    if (!meilleure) return f;
    if (f.statut === "complete" && meilleure.statut !== "complete") return f;
    if (f.statut === meilleure.statut && f.occupants > meilleure.occupants) return f;
    return meilleure;
  }, null);
  const attendus = fiche ? nombreAdultesAttendus({ nbAdultesPrevu: fiche.nbAdultesPrevu, nbAdultes: resa.nbAdultes }) : null;

  const contratLie = fiche?.contratId ? { id: fiche.contratId } : null;
  const contrat = contratsVilla.find((c) => c.statut === "signe") ?? contratsVilla.find((c) => contratLie && c.id === contratLie.id) ?? contratsVilla[0] ?? null;

  const now = nowInMorocco();
  const checkIn = new Date(resa.checkIn);
  const visibleDes = new Date(Date.UTC(checkIn.getUTCFullYear(), checkIn.getUTCMonth(), checkIn.getUTCDate(), HEURE_AFFICHAGE_CODES, 0, 0));
  const finSejourHeure = new Date(resa.checkOut);
  const finSejour = new Date(resa.checkOut);
  finSejour.setUTCHours(23, 59, 59, 0);
  const codesVisibles = !verrou.bloque && now.getTime() >= visibleDes.getTime() && now.getTime() <= finSejour.getTime();
  const aDesCodes = Boolean(resa.codeWifi || resa.codeBoitier || resa.codePorteEntree || resa.codeChambreMaster);

  const coordonnees = await lireCoordonnees(resa.id);
  const codePromo = coordonnees?.veutAvantage && coordonnees.email ? await codePromoDeLaReservation(resa.id).catch(() => null) : null;
  // Propositions montrées au voyageur : seulement celles qui ont un sens pour ce logement, pas déjà
  // demandées dans Extras, et tant que le séjour n'est pas fini. Chaque proposition affichée est
  // enregistrée comme « proposée » (l'équipe sait qu'elle a été vue).
  const reponses = new Map((await lirePropositions(resa.id)).map((p) => [p.cle, p.reponse]));
  const dejaDemande = (cle: string) => {
    const cles: Record<string, (k: string) => boolean> = {
      cuisiniere: (k) => k.startsWith("cuisiniere"),
      "bagages-arrivee": (k) => k === "bagages-aeroport" || k === "bagages-bureau",
    };
    const test = cles[cle] ?? ((k: string) => k === cle);
    return demandes.some((d) => d.statut !== "refusee" && test(d.serviceKey));
  };
  const sejourFini = now.toISOString().slice(0, 10) > depart;
  const propositions = sejourFini
    ? []
    : PROPOSITIONS.filter((p) => !(p.villaSeulement && resa.villaType === "appartement") && !(p.cle === "cuisiniere" && resa.repasInclus) && !dejaDemande(p.cle)).map((p) => ({
        cle: p.cle,
        serviceKey: p.serviceKey,
        reponse: reponses.get(p.cle) ?? null,
      }));
  await marquerPropositionsVues(resa.id, propositions.map((p) => p.cle));

  const voyageurs = (resa.nbAdultes ?? 0) + (resa.nbEnfants ?? 0) || resa.guestsCount || 0;

  const piscineAnimee = resa.villaType === "villa" && ["16", "13", "3"].includes(String(resa.villaNumero ?? "").trim());
  const piscineTemperature = piscineAnimee ? await temperaturePiscine(resa.villaId) : null;

  const lienCaution = caution && (caution.type === "a_faire" || caution.type === "deja_enregistree") ? `/caution/${verrou.beds24BookingId}` : null;
  const montantCaution = caution && "ctx" in caution ? formatEuros(caution.ctx.montantCentimes) : null;
  const cautionFaite = verrou.validee || caution?.type === "deja_enregistree";

  const donnees: DonneesEspaceVoyageur = {
    reservationId: resa.id,
    prenom: resa.guestName.trim().split(/\s+/)[0] ?? "",
    villaNom: resa.villaNom ?? "Superhosts",
    villaType: resa.villaType ?? "villa",
    villaPhotoUrl: resa.villaPhotoUrl ?? resa.galleryUrls?.[0] ?? null,
    arrivee,
    depart,
    nbNuits,
    heureArrivee: `${String(checkIn.getUTCHours()).padStart(2, "0")}:${String(checkIn.getUTCMinutes()).padStart(2, "0")}`,
    heureDepart: `${String(finSejourHeure.getUTCHours()).padStart(2, "0")}:${String(finSejourHeure.getUTCMinutes()).padStart(2, "0")}`,
    nbVoyageurs: voyageurs,
    personnesParDefaut: voyageurs > 0 ? voyageurs : 2,
    cuisiniereIncluse: Boolean(resa.repasInclus),
    petitDejOffert: petitDejOffert(resa.villaId),
    typeVillaCuisine: typeVillaCuisine(resa.villaType, resa.villaNumero),
    domaine: !verrou.bloque && (resa.domaineNom || resa.domaineAdresse) ? { nom: resa.domaineNom, adresse: resa.domaineAdresse, mapsUrl: resa.domaineMapsUrl, wazeUrl: resa.domaineWazeUrl } : null,
    guideUrl: verrou.bloque ? null : resa.guideUrl,
    verrouCaution: verrou.bloque ? { lien: lienCaution, montant: montantCaution } : null,
    acces: {
      visibleDes: visibleDes.toISOString(),
      visible: codesVisibles,
      aDesCodes: aDesCodes && !verrou.bloque,
      wifi: codesVisibles ? resa.codeWifi : null,
      boitier: codesVisibles ? resa.codeBoitier : null,
      porte: codesVisibles ? resa.codePorteEntree : null,
      chambre: codesVisibles ? resa.codeChambreMaster : null,
      // Appartements : numéro d'immeuble et d'appartement, avec les codes (« ? » = pas encore renseigné).
      immeuble: codesVisibles && resa.villaType === "appartement" ? numeroUtile(resa.villaImmeuble) : null,
      appartement: codesVisibles && resa.villaType === "appartement" ? numeroUtile(resa.villaNumero) : null,
    },
    documents: {
      fiche: fiche
        ? {
            lien: fiche.contratId && fiche.statut !== "complete" ? `/dossier/${fiche.contratId}` : `/g/${fiche.id}`,
            statut: fiche.statut === "complete" ? "fait" : fiche.occupants > 0 ? "en_cours" : "a_faire",
            recus: fiche.occupants,
            prenoms: fiche.prenoms,
            attendus,
          }
        : null,
      contrat: contrat ? { lien: fiche?.contratId === contrat.id && fiche.statut !== "complete" ? `/dossier/${contrat.id}` : `/c/${contrat.id}`, statut: contrat.statut === "signe" ? "fait" : "a_faire" } : null,
      caution: lienCaution && montantCaution ? { lien: lienCaution, statut: cautionFaite ? "fait" : "a_faire", montant: montantCaution } : null,
    },
    extras: {
      catalogue: await extrasPourVoyageur().catch(() => []),
      demandes: demandes.map((d) => ({ id: d.id, serviceKey: d.serviceKey, jour: d.jour, heure: d.heure, nbPersonnes: d.nbPersonnes, statut: d.statut, photoUrl: d.photoUrl, bagageEtape: d.bagageEtape, verrouillee: demandeVerrouillee(d.serviceKey, d.jour, nowInMorocco()) })),
      aPayer: demandes
        .filter((d) => d.statut === "confirmee" && d.paiementStatut === "a_payer" && d.montantMad && d.montantMad > 0)
        .map((d) => ({ id: d.id, serviceLabel: d.serviceLabel, jour: d.jour, montantMad: d.montantMad as number })),
      payees: demandes.filter((d) => d.paiementStatut === "payee" && d.montantMad).map((d) => ({ id: d.id, serviceLabel: d.serviceLabel, jour: d.jour, montantMad: d.montantMad as number })),
      retourPaiement,
    },
    // À partir de l'avant-veille du départ, tant qu'aucune consigne départ n'est demandée.
    proposerBagagesDepart:
      now.toISOString().slice(0, 10) >= new Date(Date.parse(`${depart}T00:00:00Z`) - 2 * 86400000).toISOString().slice(0, 10) &&
      now.toISOString().slice(0, 10) <= depart &&
      !demandes.some((d) => SERVICES_BAGAGES_DEPART.has(d.serviceKey) && d.statut !== "refusee"),
    contact: resa.villaType === "appartement" ? CONTACT_APPARTEMENT : CONTACT_VILLA,
    ongletInitial: ongletDemande,
    // Animation « eau chauffée » sur la proposition de piscine chauffée : villas 16, 13 et 3 (Kamel, 2026-12-18).
    reinitialise,
    piscineAnimee,
    piscineTemperature,
    coordonnees,
    codePromo: codePromo ? { code: codePromo.code, pourcentage: codePromo.pourcentage, expireAt: codePromo.expireAt.toISOString() } : null,
    propositions,
  };

  return <EspaceVoyageur donnees={donnees} />;
}
