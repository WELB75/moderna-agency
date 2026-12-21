import { cache } from "react";
import { and, asc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { addDays, endOfDay, format, startOfDay } from "date-fns";
import { getDb } from "@/db";
import { contratsLocation, domaines, gendarmerieForms, gendarmerieOccupants, reservations, villas } from "@/db/schema";
import { villaEstGeree } from "@/lib/domaines-actifs";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { nomCourt, voyageursDistincts } from "@/lib/fiche-police-progression";
import { estProprietaireDuLogement } from "@/lib/sejour-proprietaire";
import { liensProlongation } from "@/lib/prolongations";

// Arrivées à venir et état de leurs documents (fiche police, contrat, caution) — source commune
// des tuiles « Prochaines échéances » de l'accueil et du bloc « Fiche police, contrat et caution »
// (Fouad, 2026-10-31 : « un vrai compteur qu'on voit tout le temps »).
//
// 2026-10-31 : la fiche police n'est plus tout ou rien. Avec l'enregistrement voyageur par
// voyageur (lib/actions/gendarmerie.ts, enregistrerOccupantPublic), une fiche « en_attente » peut
// déjà contenir une partie des passeports : on renvoie donc aussi `occupantsRecus` / `occupantsAttendus`
// pour afficher « 2/4 » au staff.

// Pas de voyageur à suivre : blocages (assistant "Blocage · ...", dates fermées iCal, résas Beds24
// nommées "Blocage Airbnb" ou "Travaux ...") et séjours du propriétaire. Les séjours « Famille »
// sont suivis, eux (Kamel, 2026-11-01 : « travaux et propriétaire on n'a pas besoin, mais famille
// tu mets ») : la fiche police est demandée, pas le contrat (voir `contratRequis`).
export function estSejourFamille(canal: string | null): boolean {
  return canal === "Famille";
}
export function arriveeASuivre(r: { canal: string | null; guestName: string }): boolean {
  return !sejourSansVoyageur({ canal: estSejourFamille(r.canal) ? null : r.canal, guestName: r.guestName });
}

export type FicheArrivee = {
  id: string;
  statut: "complete" | "en_attente";
  occupantsRecus: number;
  occupantsAttendus: number | null;
  // Qui a déjà scanné, pour savoir qui relancer (Kamel, 2026-12-08).
  noms: string[];
  // Passeports d'enfants (photos, pas de fiche) : reçus / annoncés. Kamel, 2026-11-01 : « il faut
  // qu'on ait les passeports de tout le monde » — la fiche n'est verte que quand ils sont là.
  enfantsRecus: number;
  enfantsAttendus: number;
};

export type ArriveeDocuments = {
  id: string;
  guestName: string;
  checkIn: Date;
  canal: string | null;
  caution: string | null;
  // Devise du loyer et de la caution (EUR, MAD...) : une réservation saisie en dirhams a sa caution en dirhams.
  devisePaiement: string;
  cautionPayee: boolean;
  nbAdultes: number | null;
  // Le bouton « Message de bienvenue » (lien de l'espace voyageur, fiche police comprise) a été utilisé.
  ficheEnvoyee: boolean;
  // Pas de numéro WhatsApp sur la réservation : à récupérer pour envoyer le premier message.
  numeroManquant: boolean;
  // Numéro WhatsApp du voyageur (null s'il manque) : pour le relancer d'un toucher quand ses documents sont en retard.
  guestPhone: string | null;
  // La réservation porte le nom ou le numéro du propriétaire du logement : ni documents ni numéro à réclamer.
  sejourProprietaire: boolean;
  villaId: string | null;
  villaNom: string | null;
  villaType: "villa" | "appartement" | null;
  domaineNom: string | null;
  fiche: FicheArrivee | null;
  contrat: { id: string; statut: "signe" | "en_attente" } | null;
  // Faux pour un séjour Famille : pas de conditions de séjour à signer, donc `contratStatut` y est
  // traité comme réglé (« signe ») pour que l'échéance ne dépende que de la fiche police.
  contratRequis: boolean;
  ficheStatut: "complete" | "en_attente" | null;
  contratStatut: "signe" | "en_attente" | null;
};

// cache() : l'accueil la lit deux fois dans le même rendu (échéances + cartes de l'agenda), avec le
// même `now` et le même nombre de jours — une seule série de requêtes.
export const chargerArriveesDocuments = cache(async function chargerArriveesDocuments(now: Date, nbJours: number): Promise<ArriveeDocuments[]> {
  const db = getDb();
  const debut = startOfDay(now);
  const fin = endOfDay(addDays(now, nbJours - 1));

  const arriveesBrutes = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        checkIn: reservations.checkIn,
        canal: reservations.canal,
        caution: reservations.caution,
        devisePaiement: reservations.devisePaiement,
        cautionPayee: reservations.cautionPayee,
        nbAdultes: reservations.nbAdultes,
        nbEnfants: reservations.nbEnfants,
        messageArriveeEnvoyeAt: reservations.messageArriveeEnvoyeAt,
        guestPhone: reservations.guestPhone,
        proprietaireNom: villas.proprietaireNom,
        proprietaireTelephone: villas.proprietaireTelephone,
        villaId: villas.id,
        villaNom: villas.nom,
        villaType: villas.type,
        domaineNom: domaines.nom,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkIn, debut), lte(reservations.checkIn, fin)))
      .orderBy(asc(reservations.checkIn))
  ).filter((r) => villaEstGeree(r.villaNom) && arriveeASuivre(r));

  // Prolongation d'un séjour (Fouad, 2026-12-21 : « faut pas remettre fiche police, tout ça ») : le
  // voyageur est déjà sur place, ses documents ont été faits au premier séjour. Retirée ici, elle
  // disparaît de « Avant l'arrivée », des rappels et du suivi de la sécurité d'un coup.
  const prolongees = new Set((await liensProlongation(arriveesBrutes.map((r) => r.id))).map((l) => l.prolongationId));
  const arrivees = arriveesBrutes.filter((r) => !prolongees.has(r.id));

  const ids = arrivees.map((r) => r.id);
  const villaIds = Array.from(new Set(arrivees.map((r) => r.villaId).filter((id): id is string => Boolean(id))));
  const [fiches, contrats] = await Promise.all([
    ids.length > 0
      ? db
          .select({
            id: gendarmerieForms.id,
            reservationId: gendarmerieForms.reservationId,
            statut: gendarmerieForms.statut,
            nbAdultesPrevu: gendarmerieForms.nbAdultesPrevu,
            nbEnfantsPrevu: gendarmerieForms.nbEnfantsPrevu,
            enfantsRecus: sql<number>`jsonb_array_length(coalesce(${gendarmerieForms.enfantsPassportUrls}, '[]'::jsonb))`.mapWith(Number),
          })
          .from(gendarmerieForms)
          .where(inArray(gendarmerieForms.reservationId, ids))
      : [],
    // Le contrat n'est pas lié à la réservation en base : rapproché par villa + date d'arrivée,
    // comme sur les cartes de l'agenda (dashboard/page.tsx).
    villaIds.length > 0
      ? db
          .select({ id: contratsLocation.id, villaId: contratsLocation.villaId, dateArrivee: contratsLocation.dateArrivee, statut: contratsLocation.statut })
          .from(contratsLocation)
          .where(inArray(contratsLocation.villaId, villaIds))
      : [],
  ]);

  // Passeports reçus : lus à part (et non en sous-requête, qui renvoyait toujours 0) puis dédoublonnés.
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

  const contratParVillaEtDate = new Map<string, { id: string; statut: "signe" | "en_attente" }>();
  for (const c of contrats) {
    if (!c.villaId || !c.dateArrivee) continue;
    const cle = `${c.villaId}|${c.dateArrivee}`;
    const actuel = contratParVillaEtDate.get(cle);
    if (c.statut === "signe" || actuel?.statut !== "signe") {
      contratParVillaEtDate.set(cle, { id: c.id, statut: c.statut === "signe" ? "signe" : "en_attente" });
    }
  }

  // Une fiche "complete" l'emporte sur une fiche en attente créée en double pour le même séjour ;
  // entre deux fiches en attente, celle qui a déjà reçu le plus de passeports.
  const ficheParResa = new Map<string, FicheArrivee & { nbAdultesPrevu: number | null; nbEnfantsPrevu: number | null }>();
  for (const f of fiches) {
    if (!f.reservationId) continue;
    const personnes = voyageursDistincts(occupants.filter((o) => o.formId === f.id));
    const candidate = {
      id: f.id,
      statut: (f.statut === "complete" ? "complete" : "en_attente") as "complete" | "en_attente",
      occupantsRecus: personnes.length,
      noms: personnes.map(nomCourt),
      occupantsAttendus: null,
      enfantsRecus: f.enfantsRecus ?? 0,
      enfantsAttendus: 0,
      nbAdultesPrevu: f.nbAdultesPrevu,
      nbEnfantsPrevu: f.nbEnfantsPrevu,
    };
    const actuelle = ficheParResa.get(f.reservationId);
    if (
      !actuelle ||
      (candidate.statut === "complete" && actuelle.statut !== "complete") ||
      (candidate.statut === actuelle.statut && candidate.occupantsRecus + candidate.enfantsRecus > actuelle.occupantsRecus + actuelle.enfantsRecus)
    ) {
      ficheParResa.set(f.reservationId, candidate);
    }
  }

  return arrivees.map((r) => {
    const f = ficheParResa.get(r.id) ?? null;
    const fiche: FicheArrivee | null = f
      ? {
          id: f.id,
          statut: f.statut,
          occupantsRecus: f.occupantsRecus,
          noms: f.noms,
          occupantsAttendus: nombreAdultesAttendus({ nbAdultesPrevu: f.nbAdultesPrevu, nbAdultes: r.nbAdultes }),
          enfantsRecus: f.enfantsRecus,
          enfantsAttendus: Math.max(0, f.nbEnfantsPrevu ?? r.nbEnfants ?? 0),
        }
      : null;
    const cle = r.villaId ? `${r.villaId}|${format(r.checkIn, "yyyy-MM-dd")}` : null;
    const contrat = cle ? (contratParVillaEtDate.get(cle) ?? null) : null;
    const { messageArriveeEnvoyeAt, guestPhone, proprietaireNom, proprietaireTelephone, ...resa } = r;
    return {
      ...resa,
      sejourProprietaire: estProprietaireDuLogement({ guestName: r.guestName, guestPhone, proprietaireNom, proprietaireTelephone }),
      ficheEnvoyee: Boolean(messageArriveeEnvoyeAt),
      numeroManquant: !guestPhone?.trim(),
      guestPhone: guestPhone?.trim() || null,
      fiche,
      contrat,
      // Statut d'affichage : « complete » en base dès que les adultes sont là (la sécurité est
      // prévenue à ce moment), mais pas « faite » pour le staff tant qu'il manque un passeport d'enfant.
      ficheStatut: fiche ? (ficheToutRecue(fiche) ? "complete" : "en_attente") : null,
      contratRequis: !estSejourFamille(r.canal),
      contratStatut: estSejourFamille(r.canal) ? "signe" : (contrat?.statut ?? null),
    };
  });
});

// Nombre d'adultes attendus sur la fiche : le nombre que le voyageur a confirmé sur la fiche
// (nbAdultesPrevu, modifiable par lui), sinon celui de la réservation.
export function nombreAdultesAttendus(x: { nbAdultesPrevu: number | null; nbAdultes: number | null }): number | null {
  const n = x.nbAdultesPrevu ?? x.nbAdultes;
  return n && n > 0 ? n : null;
}

// Passeports d'enfants encore manquants (0 si tout est reçu ou si aucun enfant n'est annoncé).
export function enfantsManquants(fiche: FicheArrivee): number {
  return Math.max(0, fiche.enfantsAttendus - fiche.enfantsRecus);
}

// Fiche terminée pour le staff : adultes enregistrés (statut « complete » en base) ET passeports
// des enfants annoncés tous reçus.
export function ficheToutRecue(fiche: FicheArrivee): boolean {
  return fiche.statut === "complete" && enfantsManquants(fiche) === 0;
}

// Texte « 2/4 passeports » pour le staff (adultes + enfants) ; null si rien à dire (fiche terminée
// ou aucun reçu sans nombre attendu connu).
export function progressionFiche(fiche: FicheArrivee | null): string | null {
  if (!fiche || ficheToutRecue(fiche)) return null;
  const enfantsRecus = Math.min(fiche.enfantsRecus, fiche.enfantsAttendus);
  const recus = fiche.occupantsRecus + enfantsRecus;
  if (fiche.occupantsAttendus) return `${recus}/${fiche.occupantsAttendus + fiche.enfantsAttendus} passeports`;
  if (recus > 0) return `${recus} passeport${recus > 1 ? "s" : ""} reçu${recus > 1 ? "s" : ""}`;
  return null;
}
