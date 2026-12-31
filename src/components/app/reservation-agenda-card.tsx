import { petitDejOffert } from "@/lib/petit-dej-offert";
import { VILLA_SOFYA_ID } from "@/lib/equipe-villa-sofya";
import Link from "@/components/app/link";
import { format, differenceInCalendarDays } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Baby,
  BedDouble,
  BrushCleaning,
  ChefHat,
  ChevronRight,
  CircleCheck,
  DoorClosedLocked,
  Hourglass,
  Home,
  Info,
  KeyRound,
  Mail,
  Phone,
  MessageCircle,
  MessageCircleWarning,
  Moon,
  PlaneLanding,
  PlaneTakeoff,
  Repeat,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Countdown } from "@/components/app/countdown";
import { PisteVol } from "@/components/app/piste-vol";
import { ArrivalMessageButton } from "@/components/app/arrival-message-button";
import { CautionMessageButton } from "@/components/app/caution-message-button";
import { cautionMessageApplicable, estProlongationSansCaution } from "@/lib/message-templates";
import { SecurityMessageButton } from "@/components/app/security-message-button";
import { CuisineCoursesMessageButton } from "@/components/app/cuisine-courses-message-button";
import { CheckoutMessageButton } from "@/components/app/checkout-message-button";
import { DepartureMessageButton } from "@/components/app/departure-message-button";
import { StayRatingButton } from "@/components/app/stay-rating-button";
import { EditReservationTimeDialog } from "@/components/app/edit-reservation-time-dialog";
import { ProlongerSejourDialog } from "@/components/app/prolonger-sejour-dialog";
import { ProlongationButton } from "@/components/app/prolongation-button";
import { ValidateCheckinCheckoutButton } from "@/components/app/validate-checkin-checkout-button";
import { BoutonMaintenance } from "@/components/app/bouton-maintenance";
import { FichePoliceStatusChip } from "@/components/app/fiche-police-status-chip";
import { EcheanceDocuments } from "@/components/app/echeance-documents";
import { ContratStatusChip } from "@/components/app/contrat-status-chip";
import { DeclarationSyndicChip } from "@/components/app/declaration-syndic-chip";
import { EspaceVoyageurStatusChip } from "@/components/app/espace-voyageur-status-chip";
import { PaymentSummary } from "@/components/app/payment-info";
import { DemandesFiche } from "@/components/app/demandes-fiche";
import { OptionsFactureesServeur } from "@/components/app/options-facturees-serveur";
import { PersonnelAffectationEditor } from "@/components/app/personnel-affectation-editor";
import { GuestWhatsAppButton } from "@/components/app/guest-whatsapp-button";
import { EditGuestPhoneButton } from "@/components/app/edit-guest-phone-button";
import { EditNotesButton } from "@/components/app/edit-notes-button";
import { CopierLienServices } from "@/components/app/copier-lien-services";
import { SejourProprietaireButton } from "@/components/app/sejour-proprietaire-button";
import { AEncaisserChip } from "@/components/app/a-encaisser-chip";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { CanalDot, CanalVoyageur } from "@/components/app/canal-badge";
import { FicheSejour } from "@/components/app/fiche-sejour";
import { CuisinePlanning } from "@/components/app/cuisine-planning";
import { MenagePlanning } from "@/components/app/menage-planning";
import { GrosMenage } from "@/components/app/gros-menage";
import { DecomptePersonnel } from "@/components/app/decompte-personnel";
import { SectionLabel, numeroLogementClass, actionRapideClass, actionRapideIconeClass } from "@/components/app/dashboard-ui";
import {
  InlineAlert,
  LienPlateforme,
  RecapInline,
  VillaVignette,
  descriptionSuppression,
  type ReservationRow,
} from "@/components/app/reservation-row-card";
import { deleteReservation } from "@/lib/actions/reservations";
import { nowInMorocco, formatUtcTime } from "@/lib/now";
import { normaliseCanal } from "@/lib/canal";
import { apercuNote } from "@/lib/notes-apercu";
import { toWhatsAppUrl } from "@/lib/phone";
import { estProprietaireDuLogement } from "@/lib/sejour-proprietaire";
import { cn } from "@/lib/utils";

// Carte d'agenda du tableau de bord.
//
// 2026-10-21 (refonte épurée) : une ligne de résumé toujours visible et, dessous, le détail complet
// replié dans un <details>. 2026-12-20, Kamel, captures du téléphone à l'appui : « au lieu d'avoir
// une seule ligne, on peut avoir deux arrivées sur la même ligne », et pour la carte ouverte :
// « je veux que tout soit beaucoup plus clair, change complètement le design […] de la cohérence et
// du dynamisme ». D'où :
//
// - le résumé devient une TUILE verticale (heure et sens, logement, voyageur, états, piste de vol),
//   posée dans une grille : deux par rangée sur téléphone, trois ou quatre sur ordinateur
//   (dashboard/page.tsx). « Sur place maintenant » garde sa ligne (Kamel, 2026-12-09) ;
// - le détail ne se déplie plus dans la page : il s'ouvre dans la FICHE du séjour (fiche-sejour.tsx),
//   une feuille qui monte du bas sur téléphone, un volet à droite sur ordinateur ;
// - dans la fiche, une seule grammaire : un en-tête (logement, voyageur, WhatsApp), le séjour en
//   « billet » (arrivée → départ), une rangée d'actions rapides toutes de la même forme, puis des
//   blocs titrés de la même façon — Documents, Équipe, Messages, Paiement, extras — et les outils
//   rares en bas. L'action principale du moment (« Valider le check-in ») reste collée au pied.
//
// Exactement les mêmes fonctionnalités qu'avant (Kamel, 2026-10-13 : « toutes ces
// fonctionnalités ») : seuls l'ordre, la forme et l'endroit changent.
export function ReservationAgendaCard({
  r,
  kind,
  surPlace = false,
}: {
  r: ReservationRow;
  kind: "in" | "out";
  // Client actuellement dans la villa (section épinglée « Sur place maintenant ») : le détail est
  // celui d'un check-in (cuisine, ménage pendant le séjour, documents, messages), mais l'en-tête
  // montre le départ (heure + compte à rebours) et le check-out reste validable.
  surPlace?: boolean;
}) {
  const isIn = kind === "in";
  const enteteDepart = !isIn || surPlace;
  // Prolongation (Fouad, 2026-12-21) : la suite d'un séjour n'est pas une vraie arrivée (ni
  // documents, ni compte à rebours, ni message de bienvenue), et le séjour prolongé n'a pas de vrai
  // départ (ni ménage, ni message de départ : le voyageur reste jusqu'à `prolongee`).
  const estProlongation = Boolean(r.prolongation);
  const prolongee = r.prolongeeJusquAu ? new Date(r.prolongeeJusquAu) : null;
  // Sur place, un séjour prolongé affiche son vrai départ (celui de la prolongation).
  const target = enteteDepart ? (surPlace && prolongee ? prolongee : new Date(r.checkOut)) : new Date(r.checkIn);
  const isProprietaire = estProprietaireDuLogement(r);
  const valideAt = isIn ? r.checkinValideAt : r.checkoutValideAt;
  const validePar = isIn ? r.checkinValidePar : r.checkoutValidePar;
  const isDone = surPlace ? Boolean(r.checkoutValideAt) : Boolean(valideAt);
  const isBloque = Boolean(r.canal && normaliseCanal(r.canal) === "bloque");
  const nuits = Math.max(0, differenceInCalendarDays(new Date(r.checkOut), new Date(r.checkIn)));

  const statuts = resumeStatuts(r, kind);
  // Blocage (dates fermées, séjour propriétaire importé...) : pas de voyageur, donc ni fiche
  // police ni contrat à suivre.
  const suivreDocuments = isIn && !surPlace && !isProprietaire && !isBloque && !estProlongation;
  // Arrivée qui ressemble à une prolongation pas encore marquée : le bouton sort tout seul.
  const proposerProlongation = isIn && !surPlace && !isProprietaire && !isBloque && !estProlongation && Boolean(r.prolongationProbable);
  // Départ qui n'en est pas un : le séjour continue dans sa prolongation.
  const departProlonge = !isIn && prolongee !== null;
  // Somme à récupérer auprès du client, dès le résumé (pas pour un blocage ni un séjour propriétaire).
  // Reste affichée après la validation du check-in / check-out : une somme due ne doit pas
  // disparaître parce que le client est parti, seulement quand elle est encaissée.
  const montrerAEncaisser = !isBloque && !isProprietaire;
  // Rappel « numéro WhatsApp » (Kamel, 2026-12-09 : « il faut toujours récupérer le numéro WhatsApp
  // afin d'envoyer le premier message via WhatsApp ») : affiché tant qu'il manque, sur l'arrivée
  // et pendant le séjour ; pas répété sur la carte de départ, ni pour un blocage.
  const numeroManquant = !r.guestPhone?.trim() && !isBloque && !isProprietaire && (isIn || surPlace);
  // Résumé : seulement ce qui se prépare (note de l'équipe, services choisis), pas les coordonnées
  // recopiées de l'espace voyageur (lib/notes-apercu.ts). La note complète reste dans la fiche.
  const noteResume = apercuNote(r.notes);
  const faitAt = isDone ? (surPlace ? r.checkoutValideAt : valideAt) : null;
  const arrivee = isIn && !surPlace;

  // Validations encore à faire : elles vont au pied de la fiche (l'action principale du moment) ;
  // celles déjà faites sont rappelées dans le billet du séjour, avec leur bouton « annuler ».
  const validations: { kind: "in" | "out"; valideAt: Date | null; validePar: string | null }[] = surPlace
    ? [
        { kind: "in", valideAt: r.checkinValideAt, validePar: r.checkinValidePar },
        { kind: "out", valideAt: r.checkoutValideAt, validePar: r.checkoutValidePar },
      ]
    : // La suite d'un séjour n'a pas de check-in à valider : le voyageur est déjà là.
      estProlongation && isIn
      ? []
      : [{ kind, valideAt, validePar }];
  // Codes d'accès du logement, dans un ordre fixe.
  const codes = [
    r.codeBoitier ? { nom: "Boîtier", titre: "Code du boîtier à clés", icone: KeyRound, valeur: r.codeBoitier } : null,
    r.codePorteEntree ? { nom: "Porte", titre: "Code de la poignée tactile de la porte d'entrée", icone: DoorClosedLocked, valeur: r.codePorteEntree } : null,
    r.codeChambreMaster ? { nom: "Chambre", titre: "Code de la porte de la chambre master", icone: BedDouble, valeur: r.codeChambreMaster } : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);
  const aValider = validations.filter((v) => !v.valideAt);
  const validees = validations.filter((v) => v.valideAt);

  // ---- Tuile de la page ----
  const tuile = surPlace ? (
    // Sur place : l'essentiel seulement (Kamel, 2026-12-09) — « Wimiliim 16 », le voyageur, son
    // WhatsApp, quand il part, dans combien de temps, ce qu'il reste à encaisser.
    // 2026-12-15 (Kamel : « plus minimaliste et épuré ») : la rangée unique dépend de la largeur
    // de la ligne elle-même (variantes @min-[50rem]: = 800 px) et plus de l'écran. En dessous,
    // disposition empilée du téléphone. La grille passe sur un <div> intérieur : un conteneur ne
    // peut pas se mesurer lui-même.
    <div className="@container">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2 @min-[50rem]:gap-y-1.5 @min-[50rem]:px-4 @min-[50rem]:py-1.5 @min-[50rem]:grid-cols-[auto_minmax(0,1fr)_auto_13.5rem_auto] @min-[50rem]:gap-x-4 @min-[64rem]:grid-cols-[2rem_minmax(0,1fr)_20rem_13rem_1rem]">
        {/* Le carré du numéro : neutre, le même pour une villa et un appartement (plus de pastel, 2026-12-21). */}
        <span
          className={cn(
            "col-start-1 row-start-1 row-end-4 flex h-8 min-w-8 items-center justify-center self-center rounded-lg px-1.5 text-sm font-semibold tabular-nums @min-[50rem]:row-end-2 @min-[50rem]:h-7 @min-[50rem]:min-w-7 @min-[64rem]:w-8",
            numeroLogementClass
          )}
        >
          {r.villaNumero?.trim() && r.villaNumero.trim() !== "?" ? r.villaNumero.trim() : <BedDouble className="h-5 w-5" />}
        </span>
        {/* 2026-12-17 : logement et voyageur côte à côte, sur téléphone aussi (une ligne au lieu de deux). */}
        <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-2 @min-[50rem]:gap-3">
          <p className="max-w-[50%] shrink-0 truncate text-[0.9375rem] font-semibold leading-tight @min-[50rem]:max-w-[45%] @min-[64rem]:w-28 @min-[64rem]:max-w-none">{(r.villaNom ?? "Logement").replace(/^Villa\s+/i, "")}</p>
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground @min-[64rem]:flex-1">
            <span className="contents @min-[64rem]:flex @min-[64rem]:w-5 @min-[64rem]:shrink-0 @min-[64rem]:justify-center">
              <CanalVoyageur canal={r.canal} proprietaire={isProprietaire} />
            </span>
            <span className="truncate @min-[64rem]:flex-1">{r.guestName}</span>
            {/* WhatsApp ou « Numéro à ajouter » : même colonne sur toutes les lignes. */}
            <span className="contents @min-[64rem]:flex @min-[64rem]:w-36 @min-[64rem]:shrink-0">
            {r.guestPhone ? (
              <GuestWhatsAppButton phone={r.guestPhone} guestName={r.guestName} />
            ) : numeroManquant ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                <MessageCircleWarning className="h-3.5 w-3.5" />
                Numéro à ajouter
              </span>
            ) : null}
            </span>
          </p>
        </div>
        {/* Départ : jour et heure, puis le temps qu'il reste. */}
        <div className="col-start-2 col-end-4 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs @min-[50rem]:gap-x-4 @min-[50rem]:text-sm @min-[50rem]:col-start-3 @min-[50rem]:col-end-4 @min-[50rem]:row-start-1">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap @min-[64rem]:w-[12rem] @min-[64rem]:shrink-0">
            <PlaneTakeoff className="h-3.5 w-3.5 text-orange-500 dark:text-orange-400" />
            <span className="font-medium first-letter:uppercase @min-[64rem]:w-[7.25rem]">{format(target, "EEE d MMM", { locale: fr })}</span>
            <span className="tabular-nums text-muted-foreground">{format(target, "HH:mm")}</span>
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-muted-foreground">
            <Hourglass className="h-3.5 w-3.5" />
            <Countdown target={target} className="h-auto border-0 bg-transparent p-0 text-xs font-normal text-muted-foreground @min-[50rem]:text-sm" />
          </span>
        </div>
        {/* Colonne de largeur fixe, toujours là sur une ligne large (vide s'il n'y a rien à encaisser) : le
            départ tombe au même endroit sur toutes les lignes. En disposition empilée, vide = masquée. */}
        <div className="col-start-2 col-end-4 row-start-3 flex pt-0.5 empty:hidden @min-[50rem]:pt-0 @min-[50rem]:col-start-4 @min-[50rem]:col-end-5 @min-[50rem]:row-start-1 @min-[50rem]:justify-end @min-[50rem]:empty:flex @min-[64rem]:justify-start">
          {montrerAEncaisser ? <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} className="max-w-full flex-wrap whitespace-normal @min-[50rem]:whitespace-nowrap @min-[64rem]:w-full @min-[64rem]:justify-start" /> : null}
        </div>
        <ChevronRight className="col-start-3 row-start-1 h-4 w-4 text-muted-foreground/70 @min-[50rem]:col-start-5" aria-hidden />
      </div>
    </div>
  ) : (
    // Agenda : tuile verticale, un seul axe (2026-12-18, Kamel : « j'aime quand c'est droit »).
    // De haut en bas : l'heure et le sens face à la photo, le logement, le voyageur, les états l'un
    // sous l'autre (chacun sur sa ligne, coupé proprement s'il est trop long), puis la piste de vol.
    // Sur ordinateur (colonne large), la même tuile se couche : une ligne par arrivée ou départ
    // (Kamel, 2026-12-27) ; sur téléphone rien ne change.
    <div className="flex h-full min-w-0 flex-col gap-2 p-3 @min-[44rem]:flex-row @min-[44rem]:items-center @min-[44rem]:gap-4 @min-[44rem]:py-2">
      <div className="flex items-start justify-between gap-2 @min-[44rem]:w-40 @min-[44rem]:shrink-0 @min-[44rem]:items-center">
        <div className="min-w-0">
          <p className="text-[1.25rem] font-semibold leading-none tracking-tight tabular-nums">{format(target, "HH:mm")}</p>
          <p
            className={cn(
              "mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none",
              isBloque
                ? "bg-yellow-400/15 text-yellow-700 dark:text-yellow-400"
                : arrivee
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : // Départ : orange, comme son avion (2026-12-21) ; arrivée : vert. Le rouge reste
                    // réservé à ce qui demande une action (ménage non assigné, retard, numéro manquant).
                    "bg-orange-500/10 text-orange-700 dark:text-orange-400"
            )}
          >
            {/* Kamel, 2026-12-10 : l'avion qui atterrit pour les arrivées (celui qui décolle sert aux départs). */}
            {(arrivee && estProlongation) || departProlonge ? (
              <Repeat className="h-3.5 w-3.5" />
            ) : arrivee ? (
              <PlaneLanding className="h-3.5 w-3.5" />
            ) : (
              <PlaneTakeoff className="h-3.5 w-3.5" />
            )}
            {arrivee ? (estProlongation ? "Prolongation" : "Arrivée") : departProlonge ? "Prolongé" : "Départ"}
          </p>
        </div>
        <VillaVignette photoUrl={r.villaPhotoUrl} numero={r.villaNumero} nom={r.villaNom} type={r.villaType} size="sm" />
      </div>

      <div className="min-w-0 space-y-0.5 @min-[44rem]:w-52 @min-[44rem]:shrink-0">
        <p className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-[0.9375rem] font-semibold leading-tight">{r.villaNom ?? "Logement non renseigné"}</span>
          {r.villaType === "appartement" && r.numeroImmeuble ? <span className="shrink-0 text-xs text-muted-foreground">imm. {r.numeroImmeuble}</span> : null}
        </p>
        <p className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] leading-tight text-muted-foreground">
          {isProprietaire ? <CanalVoyageur canal={r.canal} proprietaire /> : r.canal ? <CanalDot canal={r.canal} size="xs" /> : null}
          <span className="truncate text-foreground/90">{r.guestName}</span>
          {r.guestPhone ? <GuestWhatsAppButton phone={r.guestPhone} guestName={r.guestName} /> : null}
        </p>
        {isProprietaire || r.aRelancer ? (
          <p className="flex flex-wrap gap-1 pt-0.5">
            {isProprietaire ? (
              <Badge variant="outline" className="h-4 shrink-0 px-1.5 text-[0.6875rem]">
                Propriétaire
              </Badge>
            ) : null}
            {r.aRelancer ? (
              <Badge variant="destructive" className="h-4 shrink-0 px-1.5 text-[0.6875rem]">
                À relancer
              </Badge>
            ) : null}
          </p>
        ) : null}
      </div>

      {/* États : un par ligne, dans l'ordre d'urgence. */}
      <div className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground [&:not(:has(>*:not(:empty)))]:hidden @min-[44rem]:flex-1 @min-[44rem]:flex-row @min-[44rem]:flex-wrap @min-[44rem]:items-center @min-[44rem]:gap-x-4">
        {montrerAEncaisser ? (
          <span className="flex empty:hidden">
            {/* Dans une tuile étroite, le billet et le montant suffisent (« À encaisser » reste en infobulle). */}
            <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} className="max-w-full [&>span]:sr-only" />
          </span>
        ) : null}
        {numeroManquant ? <StatutMini icon={MessageCircleWarning} label="Numéro à ajouter" tone="urgent" /> : null}
        {proposerProlongation ? <ProlongationButton reservationId={r.id} estProlongation={false} variant="tuile" /> : null}
        {/* Fiche police + contrat : un seul compte à rebours jusqu'à la limite J-1 (24 h avant l'arrivée). */}
        {suivreDocuments ? (
          <EcheanceDocuments variant="tuile" checkIn={new Date(r.checkIn)} ficheStatut={r.ficheStatut} contratStatut={r.contratStatut} progression={r.ficheProgression} />
        ) : null}
        {statuts.map((s) => (
          <StatutMini key={s.label} {...s} />
        ))}
        {noteResume ? (
          <span className="flex min-w-0 max-w-full items-start gap-1 text-amber-700 dark:text-amber-400">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-2 leading-tight">{noteResume}</span>
          </span>
        ) : null}
      </div>

      {/* Pied de la tuile, calé en bas : le temps qu'il reste (ou « Fait »), puis la piste de vol
          d'une arrivée. Deux tuiles voisines n'ont pas le même nombre d'états : leur pied, lui,
          tombe toujours à la même hauteur, et le vide éventuel se range au-dessus du filet. */}
      <div className="mt-auto space-y-1.5 border-t border-border/70 pt-2 text-xs text-muted-foreground @min-[44rem]:ml-auto @min-[44rem]:mt-0 @min-[44rem]:w-52 @min-[44rem]:shrink-0 @min-[44rem]:border-l @min-[44rem]:border-t-0 @min-[44rem]:pl-4 @min-[44rem]:pt-0">
        {faitAt ? (
          <span className="flex items-center gap-1 whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-400">
            <CircleCheck className="h-3.5 w-3.5 shrink-0" />
            Fait · {formatUtcTime(faitAt)}
          </span>
        ) : arrivee && estProlongation ? (
          // Pas de compte à rebours pour une prolongation : le voyageur est déjà là.
          <span className="flex items-center gap-1 whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-400">
            <Repeat className="h-3.5 w-3.5 shrink-0" />
            Déjà sur place
          </span>
        ) : prolongee && departProlonge ? (
          <span className="flex min-w-0 items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
            <Repeat className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate first-letter:uppercase">Reste jusqu&apos;au {format(prolongee, "EEE d MMM", { locale: fr })}</span>
          </span>
        ) : (
          <span className="flex items-center gap-1 whitespace-nowrap">
            <Hourglass className="h-3.5 w-3.5 shrink-0" />
            <Countdown target={target} className="h-auto border-0 bg-transparent p-0 text-xs font-normal text-muted-foreground" />
          </span>
        )}
        {/* Toujours une piste, pour que deux tuiles voisines aient le même pied (Kamel, 2026-12-21) :
            l'avion vert descend sur Marrakech à mesure que l'arrivée approche ; pour un départ, en
            miroir, la voiture orange roule vers l'aéroport où l'attend son avion. */}
        {arrivee ? (
          <PisteVol quand={new Date(r.checkIn)} reservationId={r.id} volInitial={r.vol ?? null} jaune={isBloque || isProprietaire} />
        ) : (
          <PisteVol sens="depart" quand={target} jaune={isBloque || isProprietaire} />
        )}
      </div>
    </div>
  );

  // ---- En-tête de la fiche ----
  const entete = (
    <div className="flex items-center gap-3">
      <VillaVignette photoUrl={r.villaPhotoUrl} numero={r.villaNumero} nom={r.villaNom} type={r.villaType} size="md" />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[1.0625rem] font-semibold leading-tight tracking-tight">{r.villaNom ?? "Logement non renseigné"}</span>
          {r.villaType === "appartement" && r.numeroImmeuble ? <span className="shrink-0 text-xs text-muted-foreground">imm. {r.numeroImmeuble}</span> : null}
          {isProprietaire ? (
            <Badge variant="outline" className="h-4 shrink-0 px-1.5 text-[0.6875rem]">
              Propriétaire
            </Badge>
          ) : null}
          {r.aRelancer ? (
            <Badge variant="destructive" className="h-4 shrink-0 px-1.5 text-[0.6875rem]">
              À relancer
            </Badge>
          ) : null}
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
          {isProprietaire ? <CanalVoyageur canal={r.canal} proprietaire /> : r.canal ? <CanalDot canal={r.canal} size="xs" /> : null}
          <span className="truncate">{r.guestName}</span>
        </p>
      </div>
      {r.guestPhone ? (
        <a
          href={toWhatsAppUrl(r.guestPhone)}
          target="_blank"
          rel="noopener noreferrer"
          title={r.guestPhone}
          aria-label={`Contacter ${r.guestName} sur WhatsApp`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 transition-colors hover:bg-emerald-500/20 active:scale-95 dark:text-emerald-400"
        >
          <MessageCircle className="h-4 w-4" />
        </a>
      ) : null}
    </div>
  );

  // ---- Pied de la fiche : ce qu'il reste à valider ----
  const pied =
    aValider.length > 0 ? (
      <div className={cn("grid gap-2", aValider.length > 1 && "grid-cols-2")}>
        {aValider.map((v) => (
          <ValidateCheckinCheckoutButton key={v.kind} reservationId={r.id} kind={v.kind} valideAt={v.valideAt} validePar={v.validePar} grand />
        ))}
      </div>
    ) : null;

  return (
    <FicheSejour
      titre={`${r.villaNom ?? "Logement"}, ${r.guestName}`}
      tuile={tuile}
      tuileClassName={cn(
        "transition-[transform,box-shadow,border-color,opacity] duration-200",
        // Sur place : ligne nue dans le panneau teinté (dashboard/page.tsx) ; agenda : tuile.
        surPlace
          ? "hover:bg-card/50"
          : "h-full rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,26,23,0.04)] hover:border-foreground/15 hover:shadow-[0_6px_18px_-8px_rgba(15,26,23,0.18)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
        isDone && "opacity-70 hover:opacity-100"
      )}
      entete={entete}
      pied={pied}
    >
      {/* ---- Corps de la fiche : des blocs, tous au même pas ---- */}
      <div className="space-y-5 px-4 pb-8 pt-4 md:px-5">
        {proposerProlongation ? <ProlongationButton reservationId={r.id} estProlongation={false} variant="bandeau" /> : null}
        {/* Le séjour, en billet : arrivée → départ, puis les repères à lire (voyageurs, codes). */}
        <section className={carteBloc}>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-3.5">
            <DateBillet sens="Arrivée" date={new Date(r.checkIn)} />
            <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
              <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-medium tabular-nums">
                {nuits} nuit{nuits > 1 ? "s" : ""}
              </span>
              <span className="flex items-center gap-1" aria-hidden>
                <span className="h-px w-4 bg-border" />
                <Moon className="h-3 w-3" />
                <span className="h-px w-4 bg-border" />
              </span>
            </div>
            <DateBillet sens="Départ" date={new Date(r.checkOut)} droite />
          </div>
          {arrivee ? (
            // Suivi en direct seulement s'il y a un vol : sans vol, la piste de la tuile interroge
            // déjà le serveur, celle de la fiche reste un simple dessin.
            <PisteVol quand={new Date(r.checkIn)} reservationId={r.vol ? r.id : undefined} volInitial={r.vol ?? null} jaune={isBloque || isProprietaire} className="border-t border-border px-4 py-2.5" />
          ) : null}
          {/* Repères à lire, pas à toucher : en texte, sans cadre. */}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-4 py-2.5 text-sm">
            {arrivee && estProlongation ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <Repeat className="h-3.5 w-3.5" aria-hidden />
                Prolongation : le voyageur est déjà sur place
              </span>
            ) : departProlonge && prolongee ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <Repeat className="h-3.5 w-3.5" aria-hidden />
                Prolongé : reste jusqu&apos;au {format(prolongee, "EEEE d MMMM", { locale: fr })}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Hourglass className="h-3.5 w-3.5" aria-hidden />
                <Countdown target={target} className="h-auto border-0 bg-transparent p-0 text-sm font-normal text-muted-foreground" />
              </span>
            )}
            {r.nbAdultes !== null || r.nbEnfants !== null ? (
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                {r.nbAdultes ?? 0} adulte{(r.nbAdultes ?? 0) > 1 ? "s" : ""}
                {r.nbEnfants ? (
                  <>
                    <Baby className="ml-1 h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    {r.nbEnfants} enfant{r.nbEnfants > 1 ? "s" : ""}
                  </>
                ) : null}
              </span>
            ) : null}
          </p>
          {/* Codes d'accès : chacun sous son nom, toujours au même endroit (boîtier, porte, chambre). */}
          {codes.length > 0 ? (
            <dl className="grid auto-cols-fr grid-flow-col divide-x divide-border border-t border-border">
              {codes.map((c) => (
                <div key={c.nom} className="min-w-0 px-4 py-2.5" title={c.titre}>
                  <dt className="flex items-center gap-1 text-[0.6875rem] font-medium text-muted-foreground">
                    <c.icone className="h-3 w-3 shrink-0" aria-hidden />
                    <span className="truncate">{c.nom}</span>
                  </dt>
                  <dd className="mt-0.5 truncate text-[0.9375rem] font-semibold tracking-wide tabular-nums">{c.valeur}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {validees.length > 0 ? (
            <div className="space-y-1.5 border-t border-border px-4 py-2.5">
              {validees.map((v) => (
                <ValidateCheckinCheckoutButton key={v.kind} reservationId={r.id} kind={v.kind} valideAt={v.valideAt} validePar={v.validePar} />
              ))}
            </div>
          ) : null}
        </section>

        {/* Actions rapides : une seule forme, une seule rangée. */}
        <section className="grid auto-cols-fr grid-flow-col gap-1" aria-label="Actions rapides">
          <EditNotesButton reservationId={r.id} notes={r.notes} variant="action" />
          <EditGuestPhoneButton reservationId={r.id} guestPhone={r.guestPhone} variant="action" />
          {r.villaId ? (
            <Link href={`/villas/${r.villaId}`} className={actionRapideClass} title="Fiche du logement">
              <span className={actionRapideIconeClass}>
                <Home />
              </span>
              <span className="max-w-full truncate">Logement</span>
            </Link>
          ) : null}
          {/* Lien de l'espace voyageur : pour toute arrivée (Kamel, 2026-12-07), et pour un départ non propriétaire. */}
          {isIn || (!isBloque && !isProprietaire) ? <CopierLienServices reservationId={r.id} variant="action" /> : null}
          {/* Changer le type après coup : seulement sur une réservation en direct, ou pour annuler. */}
          {r.canal === "Blocage · Propriétaire" ? (
            <SejourProprietaireButton reservationId={r.id} estProprietaire variant="action" />
          ) : !isBloque && !isProprietaire && normaliseCanal(r.canal) === "direct" ? (
            <SejourProprietaireButton reservationId={r.id} estProprietaire={false} variant="action" />
          ) : null}
          {r.lienPlateforme ? <LienPlateforme lien={r.lienPlateforme} variant="action" /> : null}
        </section>

        {/* Coordonnées du client, visibles sans rien ouvrir. */}
        {!isBloque && !isProprietaire && (r.guestPhone || r.guestEmail) ? (
          <section className={cn(carteBloc, "divide-y divide-border text-sm")} aria-label="Coordonnées">
            {r.guestPhone ? (
              <a href={`tel:${r.guestPhone.replace(/[^+\d]/g, "")}`} className="flex items-center gap-2 px-4 py-2.5 tabular-nums">
                <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                {r.guestPhone}
              </a>
            ) : null}
            {r.guestEmail ? (
              <a href={`mailto:${r.guestEmail}`} className="flex items-center gap-2 px-4 py-2.5 [overflow-wrap:anywhere]">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                {r.guestEmail}
              </a>
            ) : null}
          </section>
        ) : null}

        {(isIn && r.clientConnu) || (!isIn && r.cashAPrevoir > 0) || r.notes || r.recap ? (
          <section className="space-y-1.5 [&>*]:rounded-xl">
            {isIn && r.clientConnu ? (
              <InlineAlert tone="blue" icon={UserCheck}>
                Client connu ({r.clientConnu.nom}){r.clientConnu.notes ? ` — ${r.clientConnu.notes}` : ""}
              </InlineAlert>
            ) : null}
            {!isIn && r.cashAPrevoir > 0 ? (
              <InlineAlert tone="amber" icon={Wallet}>
                Cash à prévoir : {r.cashAPrevoir} MAD
              </InlineAlert>
            ) : null}
            {/* La note se modifie d'un clic sur elle-même. */}
            {r.notes ? <EditNotesButton reservationId={r.id} notes={r.notes} variant="note" /> : null}
            {r.recap ? <RecapInline recap={r.recap} /> : null}
          </section>
        ) : null}

        {/* Documents (un départ n'a ni fiche police ni contrat à montrer) */}
        {isIn && !isProprietaire && !estProlongation ? (
          <Bloc titre="Documents">
            <div className={cn(carteBloc, "divide-y divide-border")}>
              <FichePoliceStatusChip variant="ligne" reservationId={r.id} villaId={r.villaId} ficheId={r.ficheId} ficheStatut={r.ficheStatut} progression={r.ficheProgression} />
              <ContratStatusChip variant="ligne" contratId={r.contratId} contratStatut={r.contratStatut} reservationId={r.id} ficheId={r.ficheId} />
              {/* Appartements en résidence : déclaration sur l'honneur pour le syndic. */}
              {r.villaType === "appartement" ? <DeclarationSyndicChip variant="ligne" reservationId={r.id} ficheStatut={r.ficheStatut} /> : null}
              {/* Le voyageur a-t-il ouvert son espace séjour (codes, WiFi, guide) ? */}
              {r.espaceVoyageur ? <EspaceVoyageurStatusChip variant="ligne" reservationId={r.id} ouvertLe={r.espaceVoyageur.ouvertLe} /> : null}
            </div>
          </Bloc>
        ) : null}

        {/* Équipe. 2026-12-20 (Kamel, capture de la Villa Tania : « c'est pas propre, on comprend
            rien ; il faut toutes les options de la cuisine et du ménage, petit-déj, déjeuner, dîner,
            l'un, deux ou les trois ») : la fiche reprend les plannings jour par jour de la page de la
            réservation — la cuisine repas par repas, le ménage rafraîchissement ou ménage — à la
            place de l'ancien « jours + petit-déj / petit-déj + déjeuner », puis le décompte (ce
            qu'on remet à chacune, ce que le client paie, ce que Moderna garde). */}
        <Bloc titre="Équipe">
          <div className="space-y-3 [&>section]:rounded-2xl [&>section]:border [&>section]:border-border [&>section]:bg-card [&>section]:shadow-[0_1px_2px_rgba(15,26,23,0.04)]">
            {departProlonge && prolongee ? (
              // Séjour prolongé : un seul ménage de fin de séjour, au vrai départ (Fouad, 2026-12-21).
              <p className={cn(carteBloc, "flex items-start gap-2 px-4 py-3 text-sm text-muted-foreground")}>
                <BrushCleaning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  Pas de ménage ce jour-là : le séjour est prolongé. Le ménage de fin de séjour se fait au départ du{" "}
                  <span className="font-medium text-foreground">{format(prolongee, "EEEE d MMMM", { locale: fr })}</span>.
                </span>
              </p>
            ) : !isIn ? (
              // Uniquement le ménage de départ sur un départ : la femme de ménage "pendant le
              // séjour" n'a plus sa place une fois le client parti (Kamel, 2026-08-16).
              <div className={cn(carteBloc, "p-4")}>
                <PersonnelAffectationEditor
                  reservationId={r.id}
                  role="menage"
                  moment="depart"
                  label="Ménage de départ"
                  assigned={r.menageDepartAssignes}
                  options={r.menageOptions}
                  payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                  villaTarifContext={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
                  brahimPrevenuAt={r.brahimPrevenuAt}
                />
              </div>
            ) : (
              <>
                {!estProlongation ? <GrosMenage reservationId={r.id} assignes={r.grosMenageAssignes} options={r.menageOptions} /> : null}
                {/* Pas de cuisinière dans les appartements (Kamel, 2026-12-24) ; le bloc reste si des repas y sont déjà notés. */}
                {r.villaType !== "appartement" || r.cuisineAssignes.length > 0 || r.cuisineRepas.length > 0 ? (
                  <CuisinePlanning
                    reservationId={r.id}
                    checkIn={r.checkIn}
                    checkOut={r.checkOut}
                    assignes={r.cuisineAssignes}
                    options={r.cuisineOptions}
                    repas={r.cuisineRepas}
                    payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                  />
                ) : null}
                {/* Le message "courses" n'a de sens qu'une fois une cuisinière affectée. */}
                {r.cuisineAssignes.length > 0 && r.guestPhone ? (
                  <div className="max-md:[&_button]:h-10 [&>div]:w-full [&>div>button:first-child]:flex-1 [&>div>button:first-child]:justify-start">
                    <CuisineCoursesMessageButton
                      villaId={r.villaId}
                      reservationId={r.id}
                      phone={r.guestPhone}
                      guestName={r.guestName}
                      envoyeAt={r.messageCuisineEnvoyeAt}
                    />
                  </div>
                ) : null}
                {/* Distinct du ménage de départ : une femme de ménage sollicitée PENDANT le
                    séjour à la demande du client (Kamel, 2026-08-06). À la Sofya elle est comprise
                    dans l'offre : pas de planning jour par jour, l'ancien bloc suffit. */}
                {r.villaId === VILLA_SOFYA_ID ? (
                  <div className={cn(carteBloc, "p-4")}>
                    <PersonnelAffectationEditor
                      reservationId={r.id}
                      role="menage"
                      moment="sejour"
                      label="Ménage pendant le séjour"
                      assigned={r.menageSejourAssignes}
                      options={r.menageOptions}
                      payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                      villaTarifContext={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
                      inclusDansOffre
                    />
                  </div>
                ) : (
                  <MenagePlanning
                    reservationId={r.id}
                    checkIn={r.checkIn}
                    checkOut={r.checkOut}
                    assignes={r.menageSejourAssignes}
                    options={r.menageOptions}
                    services={r.menageServices}
                    payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                    villa={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
                  />
                )}
              </>
            )}
            <DecomptePersonnel
              checkIn={r.checkIn}
              checkOut={r.checkOut}
              cuisine={isIn ? r.cuisineAssignes : []}
              menageSejour={isIn ? r.menageSejourAssignes : []}
              menageDepart={isIn ? [] : r.menageDepartAssignes}
              grosMenage={isIn ? r.grosMenageAssignes : []}
              payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
              cuisineIncluse={r.repasInclusDansLoyer}
              petitDejOffert={petitDejOffert(r.villaId)}
              villa={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
              repas={isIn ? r.cuisineRepas : []}
            />
          </div>
        </Bloc>

        {/* Messages : un départ propriétaire n'a aucun message à envoyer, pas de bloc dans ce cas.
            Le lien du séjour seul se copie depuis les actions rapides (« Lien séjour »). */}
        {(isIn || !isProprietaire) && !departProlonge ? (
          <Bloc titre="Messages">
            {/* Tous de la même largeur et de la même hauteur : un par ligne sur téléphone (40 px,
                à hauteur de doigt), deux par ligne dans le volet de l'ordinateur. Le libellé est
                calé à gauche, la flèche des langues reste au bout. */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 max-md:[&_button]:h-10 [&>*]:min-w-0 [&>button]:w-full [&>button]:justify-start [&>div]:w-full [&>div>button:first-child]:min-w-0 [&>div>button:first-child]:flex-1 [&>div>button:first-child]:justify-start">
              {isIn ? (
                <>
                  {/* Prolongation : le voyageur a déjà eu son message d'arrivée et la sécurité le connaît. */}
                  {r.villaId && !estProlongation ? (
                    <ArrivalMessageButton
                      reservationId={r.id}
                      villaId={r.villaId}
                      phone={r.guestPhone}
                      guestName={r.guestName}
                      checkIn={new Date(r.checkIn)}
                      now={nowInMorocco()}
                      ficheId={r.ficheId}
                      ficheComplete={r.ficheStatut === "complete"}
                      repasInclus={r.repasInclusDansLoyer}
                      appartement={r.villaType === "appartement"}
                      avecLocalisation={Boolean(r.domaineMapsUrl)}
                      envoyeAt={r.messageArriveeEnvoyeAt}
                    />
                  ) : null}
                  {r.villaNom && (cautionMessageApplicable(r) || estProlongationSansCaution(r)) ? (
                    <CautionMessageButton
                      reservationId={r.id}
                      phone={r.guestPhone}
                      guestName={r.guestName}
                      villaNom={r.villaNom}
                      beds24BookingId={r.beds24BookingId ?? null}
                      chercherOrigine={!r.beds24BookingId}
                      montant={Number(r.caution) || null}
                      devise={r.devisePaiement}
                    />
                  ) : null}
                  {r.villaId && r.domaineSecuritePhone && !estProlongation ? (
                    <SecurityMessageButton
                      securityPhone={r.domaineSecuritePhone}
                      guestName={r.guestName}
                      villaNom={r.villaNom ?? "Villa"}
                      villaNumero={r.villaNumero ?? "?"}
                      reservationId={r.id}
                      checkIn={new Date(r.checkIn)}
                      envoyeAt={r.messageSecuriteEnvoyeAt}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  {r.guestPhone && r.villaNom ? (
                    <CheckoutMessageButton phone={r.guestPhone} guestName={r.guestName} villaNom={r.villaNom} reservationId={r.id} envoyeAt={r.messageCheckoutEnvoyeAt} />
                  ) : null}
                  {r.guestPhone ? <DepartureMessageButton phone={r.guestPhone} guestName={r.guestName} reservationId={r.id} envoyeAt={r.messageDepartEnvoyeAt} avecCodePromo={normaliseCanal(r.canal) === "direct"} /> : null}
                  <StayRatingButton reservationId={r.id} />
                </>
              )}
            </div>
          </Bloc>
        ) : null}

        {/* Paiement, puis les extras (leur bloc porte son propre titre et sa devise). */}
        {isProprietaire ? null : (
          <Bloc titre="Paiement">
            {r.loyerTotal === null ? (
              <p className={cn(carteBloc, "px-4 py-3 text-sm text-muted-foreground")}>Aucun montant renseigné.</p>
            ) : (
              <div className="[&>div]:mt-0 [&>div]:rounded-2xl [&>div]:border-border [&>div]:bg-card [&>div]:px-4 [&>div]:py-3 max-md:[&_button]:h-10">
                <PaymentSummary
                  reservationId={r.id}
                  loyerTotal={r.loyerTotal}
                  montantPaye={r.montantPaye}
                  caution={r.caution}
                  cautionPayee={r.cautionPayee}
                  devisePaiement={r.devisePaiement}
                  moyenPaiement={r.moyenPaiement}
                  canal={r.canal}
                />
              </div>
            )}
          </Bloc>
        )}

        {isProprietaire ? null : <DemandesFiche reservationId={r.id} />}

        {isProprietaire ? null : (
          // Le bloc des extras garde son propre titre : il est calé comme les autres (16 px à
          // l'intérieur du bord des cartes) et sa liste prend le même arrondi.
          <section className="fiche-extras [&>div>div:first-child]:px-4 [&>div>p]:px-4 [&>div>ul]:rounded-2xl [&>div>ul]:bg-card">
            <OptionsFactureesServeur reservationId={r.id} />
          </section>
        )}

        {/* Outils d'exception (maintenance, prolonger, corriger l'heure, supprimer) : en bas, discrets
            — ce sont des actions rares, elles n'ont pas à occuper la même place que le travail du jour. */}
        <section className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 border-t border-border pt-3 max-md:[&>*]:h-10 max-sm:[&>*]:px-1.5">
          {r.villaId ? <BoutonMaintenance villaId={r.villaId} /> : null}
          <ProlongerSejourDialog reservationId={r.id} checkOut={new Date(r.checkOut)} />
          {isIn && !isBloque && !isProprietaire && !proposerProlongation ? <ProlongationButton reservationId={r.id} estProlongation={estProlongation} variant="outil" /> : null}
          <EditReservationTimeDialog reservationId={r.id} checkIn={new Date(r.checkIn)} checkOut={new Date(r.checkOut)} />
          <ConfirmDeleteButton
            action={deleteReservation.bind(null, r.id)}
            title="Supprimer cette réservation ?"
            description={descriptionSuppression(r)}
          />
        </section>
      </div>
    </FicheSejour>
  );
}

// Surface d'un bloc de la fiche : une seule forme pour tous (billet, documents, équipe, paiement).
// En sombre, les ombres noires ne se voient pas : un filet de lumière en haut donne le relief.
const carteBloc = "overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,26,23,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]";

// Bloc titré de la fiche : le titre en petites capitales, calé sur le bord intérieur des cartes.
function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <SectionLabel className="px-4">{titre}</SectionLabel>
      {children}
    </section>
  );
}

// Une moitié du billet : « Arrivée » / « Départ », le jour, puis l'heure en grand.
function DateBillet({ sens, date, droite = false }: { sens: string; date: Date; droite?: boolean }) {
  return (
    <div className={cn("min-w-0", droite && "text-right")}>
      <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{sens}</p>
      <p className="mt-1 truncate text-sm font-medium leading-tight first-letter:uppercase">{format(date, "EEE d MMM", { locale: fr })}</p>
      <p className="text-[1.375rem] font-semibold leading-tight tracking-tight tabular-nums">{format(date, "HH:mm")}</p>
    </div>
  );
}

type StatutMiniProps = { label: string; tone: "ok" | "attente" | "urgent" | "neutre"; icon: LucideIcon };

// Points clés affichés dans la ligne de résumé, sans ouvrir la carte : ce qui conditionne
// l'arrivée (fiche police, contrat, cuisine prévue) ou le départ (ménage, cash à apporter).
function resumeStatuts(r: ReservationRow, kind: "in" | "out"): StatutMiniProps[] {
  const out: StatutMiniProps[] = [];
  if (kind === "in") {
    // Fiche police / contrat : voir EcheanceDocuments dans la ligne de résumé.
    if (r.cuisineAssignes.length > 0) {
      out.push({ icon: ChefHat, label: `Cuisine : ${r.cuisineAssignes.map((a) => a.nom.split(" ")[0]).join(", ")}`, tone: "ok" });
    }
  } else if (r.prolongeeJusquAu) {
    // Séjour prolongé : pas de ménage ce jour-là, il se fait au vrai départ.
    out.push({ icon: BrushCleaning, label: "Pas de ménage (prolongé)", tone: "ok" });
  } else {
    const assignes = r.menageDepartAssignes;
    if (assignes.length === 0) {
      out.push({ icon: BrushCleaning, label: "Ménage non assigné", tone: "urgent" });
    } else if (assignes.every((a) => a.faitAt)) {
      out.push({ icon: BrushCleaning, label: "Ménage fait", tone: "ok" });
    } else {
      out.push({ icon: BrushCleaning, label: `Ménage : ${assignes.map((a) => a.nom.split(" ")[0]).join(", ")}`, tone: "attente" });
    }
    if (r.cashAPrevoir > 0) {
      out.push({ icon: Wallet, label: `${r.cashAPrevoir} MAD à prévoir`, tone: "attente" });
    }
  }
  return out;
}

function StatutMini({ label, tone, icon: Icon }: StatutMiniProps) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1",
        tone === "ok" && "text-emerald-700 dark:text-emerald-400",
        tone === "attente" && "text-amber-700 dark:text-amber-400",
        tone === "urgent" && "font-medium text-red-600 dark:text-red-400"
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}

