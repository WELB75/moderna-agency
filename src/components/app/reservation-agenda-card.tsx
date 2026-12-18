import { VILLA_SOFYA_ID } from "@/lib/equipe-villa-sofya";
import Link from "@/components/app/link";
import { format, differenceInCalendarDays } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Baby,
  BedDouble,
  BrushCleaning,
  ChefHat,
  ChevronDown,
  CircleCheck,
  DoorClosedLocked,
  Hourglass,
  Home,
  Info,
  KeyRound,
  MessageCircleWarning,
  PlaneLanding,
  PlaneTakeoff,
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
import { CopierLienSejourButton } from "@/components/app/espace-voyageur-button";
import { cautionMessageApplicable, estProlongationSansCaution } from "@/lib/message-templates";
import { SecurityMessageButton } from "@/components/app/security-message-button";
import { CuisineCoursesMessageButton } from "@/components/app/cuisine-courses-message-button";
import { CheckoutMessageButton } from "@/components/app/checkout-message-button";
import { DepartureMessageButton } from "@/components/app/departure-message-button";
import { StayRatingButton } from "@/components/app/stay-rating-button";
import { EditReservationTimeDialog } from "@/components/app/edit-reservation-time-dialog";
import { ProlongerSejourDialog } from "@/components/app/prolonger-sejour-dialog";
import { ValidateCheckinCheckoutButton } from "@/components/app/validate-checkin-checkout-button";
import { BoutonMaintenance } from "@/components/app/bouton-maintenance";
import { FichePoliceStatusChip } from "@/components/app/fiche-police-status-chip";
import { EcheanceDocuments } from "@/components/app/echeance-documents";
import { ContratStatusChip } from "@/components/app/contrat-status-chip";
import { DeclarationSyndicChip } from "@/components/app/declaration-syndic-chip";
import { PaymentSummary } from "@/components/app/payment-info";
import { OptionsFactureesServeur } from "@/components/app/options-facturees-serveur";
import { PersonnelAffectationEditor } from "@/components/app/personnel-affectation-editor";
import { GuestWhatsAppButton } from "@/components/app/guest-whatsapp-button";
import { EditGuestPhoneButton } from "@/components/app/edit-guest-phone-button";
import { EditNotesButton } from "@/components/app/edit-notes-button";
import { CopierLienServices } from "@/components/app/copier-lien-services";
import { SejourProprietaireButton } from "@/components/app/sejour-proprietaire-button";
import { AEncaisserChip } from "@/components/app/a-encaisser-chip";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { CanalDot } from "@/components/app/canal-badge";
import { CarteRepliable } from "@/components/app/carte-repliable";
import { SectionLabel, pastilleOutilClass } from "@/components/app/dashboard-ui";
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
import { estProprietaireDuLogement } from "@/lib/sejour-proprietaire";
import { cn } from "@/lib/utils";

// Carte d'agenda du tableau de bord (2026-10-21, refonte épurée) : une ligne de résumé toujours
// visible — heure, sens (arrivée/départ), logement, client, état des points clés — et, en
// dessous, le détail complet replié dans un <details> : équipe ménage/cuisine, validation,
// documents, paiement, messages, correction d'heure, suppression. Exactement les mêmes
// fonctionnalités que l'ancienne vue horizontale (Kamel, 2026-10-13 : "une vue horizontale mais
// avec toutes ces fonctionnalités"), mais rien n'est déplié d'office sauf ce qui reste à traiter
// aujourd'hui : on voit la semaine d'un coup d'œil et on ouvre la carte sur laquelle on
// travaille.
//
// Comme sur la carte verticale, les boutons interactifs sont hors de tout <Link> ; dans la ligne
// de résumé (qui est le <summary>), les seuls éléments cliquables sont le lien vers la fiche
// logement et l'icône WhatsApp, qui bloquent eux-mêmes la propagation pour ne pas replier la
// carte.
export function ReservationAgendaCard({
  r,
  kind,
  defaultOpen = false,
  surPlace = false,
}: {
  r: ReservationRow;
  kind: "in" | "out";
  defaultOpen?: boolean;
  // Client actuellement dans la villa (section épinglée « Sur place maintenant ») : le détail est
  // celui d'un check-in (cuisine, ménage pendant le séjour, documents, messages), mais l'en-tête
  // montre le départ (heure + compte à rebours) et le check-out reste validable.
  surPlace?: boolean;
}) {
  const isIn = kind === "in";
  const enteteDepart = !isIn || surPlace;
  const target = enteteDepart ? new Date(r.checkOut) : new Date(r.checkIn);
  const isProprietaire = estProprietaireDuLogement(r);
  const valideAt = isIn ? r.checkinValideAt : r.checkoutValideAt;
  const validePar = isIn ? r.checkinValidePar : r.checkoutValidePar;
  const isDone = surPlace ? Boolean(r.checkoutValideAt) : Boolean(valideAt);
  const isBloque = Boolean(r.canal && normaliseCanal(r.canal) === "bloque");
  const nuits = Math.max(0, differenceInCalendarDays(new Date(r.checkOut), new Date(r.checkIn)));

  const statuts = resumeStatuts(r, kind);
  // Blocage (dates fermées, séjour propriétaire importé...) : pas de voyageur, donc ni fiche
  // police ni contrat à suivre.
  const suivreDocuments = isIn && !surPlace && !isProprietaire && !isBloque;
  // Somme à récupérer auprès du client, dès le résumé (pas pour un blocage ni un séjour propriétaire).
  // Reste affichée après la validation du check-in / check-out : une somme due ne doit pas
  // disparaître parce que le client est parti, seulement quand elle est encaissée.
  const montrerAEncaisser = !isBloque && !isProprietaire;
  // Rappel « numéro WhatsApp » (Kamel, 2026-12-09 : « il faut toujours récupérer le numéro WhatsApp
  // afin d'envoyer le premier message via WhatsApp ») : affiché tant qu'il manque, sur l'arrivée
  // et pendant le séjour ; pas répété sur la carte de départ, ni pour un blocage.
  const numeroManquant = !r.guestPhone?.trim() && !isBloque && !isProprietaire && (isIn || surPlace);
  // Résumé : seulement ce qui se prépare (note de l'équipe, services choisis), pas les coordonnées
  // recopiées de l'espace voyageur (lib/notes-apercu.ts). La note complète reste dans le détail.
  const noteResume = apercuNote(r.notes);
  const faitAt = isDone ? (surPlace ? r.checkoutValideAt : valideAt) : null;

  return (
    <CarteRepliable
      defaultOpen={defaultOpen}
      className={cn(
        "group transition-opacity",
        // Sur place : ligne nue dans le panneau teinté (dashboard/page.tsx) ; agenda : carte grise.
        surPlace ? "open:bg-card/60" : "rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(15,26,23,0.04)]",
        isDone && "opacity-70 open:opacity-100"
      )}
      summary={
        surPlace ? (
          // L'essentiel seulement (Kamel, 2026-12-09) : « Wimiliim 16 », le voyageur, son WhatsApp,
          // quand il part, dans combien de temps, ce qu'il reste à encaisser.
          // 2026-12-15 (Kamel : « plus minimaliste et épuré ») : la rangée unique dépend de la largeur
          // de la ligne elle-même (le <summary> est le conteneur, variantes @min-[50rem]: = 800 px) et plus de
          // l'écran (sm:) — avec le menu latéral ouvert, la colonne du nom tombait à « M… ». En
          // dessous, disposition empilée du téléphone. La grille passe sur un <div> intérieur : un
          // conteneur ne peut pas se mesurer lui-même.
          <summary className="@container block cursor-pointer list-none marker:content-none select-none [&::-webkit-details-marker]:hidden">
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2 @min-[50rem]:gap-y-1.5 @min-[50rem]:px-4 @min-[50rem]:py-1.5 @min-[50rem]:grid-cols-[auto_minmax(0,1fr)_auto_13.5rem_auto] @min-[50rem]:gap-x-4">
              <span className="col-start-1 row-start-1 row-end-4 flex h-8 min-w-8 items-center justify-center self-center rounded-lg bg-primary px-1.5 text-sm font-semibold @min-[50rem]:row-end-2 @min-[50rem]:h-7 @min-[50rem]:min-w-7 tabular-nums text-primary-foreground shadow-sm">
                {r.villaNumero?.trim() && r.villaNumero.trim() !== "?" ? r.villaNumero.trim() : <BedDouble className="h-5 w-5" />}
              </span>
              {/* 2026-12-17 : logement et voyageur côte à côte, sur téléphone aussi (une ligne au lieu de deux). */}
              <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-2 @min-[50rem]:gap-3">
                <p className="max-w-[50%] shrink-0 truncate text-[0.9375rem] font-semibold leading-tight @min-[50rem]:max-w-[45%]">{(r.villaNom ?? "Logement").replace(/^Villa\s+/i, "")}</p>
                <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                  <span className="truncate">{r.guestName}</span>
                  {r.guestPhone ? (
                    <GuestWhatsAppButton phone={r.guestPhone} guestName={r.guestName} />
                  ) : numeroManquant ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                      <MessageCircleWarning className="h-3.5 w-3.5" />
                      Numéro à ajouter
                    </span>
                  ) : null}
                </p>
              </div>
              {/* Départ : jour et heure, puis le temps qu'il reste. */}
              <div className="col-start-2 col-end-4 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs @min-[50rem]:gap-x-4 @min-[50rem]:text-sm @min-[50rem]:col-start-3 @min-[50rem]:col-end-4 @min-[50rem]:row-start-1">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <PlaneTakeoff className="h-3.5 w-3.5 text-primary dark:text-pink-300" />
                  <span className="font-medium first-letter:uppercase">{format(target, "EEE d MMM", { locale: fr })}</span>
                  <span className="tabular-nums text-muted-foreground">{format(target, "HH:mm")}</span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-muted-foreground">
                  <Hourglass className="h-3.5 w-3.5" />
                  <Countdown target={target} className="h-auto border-0 bg-transparent p-0 text-xs font-normal text-muted-foreground @min-[50rem]:text-sm" />
                </span>
              </div>
              {/* Colonne de largeur fixe, toujours là sur une ligne large (vide s'il n'y a rien à encaisser) : le
                  départ tombe au même endroit sur toutes les lignes. En disposition empilée, vide = masquée. */}
              <div className="col-start-2 col-end-4 row-start-3 flex pt-0.5 empty:hidden @min-[50rem]:pt-0 @min-[50rem]:col-start-4 @min-[50rem]:col-end-5 @min-[50rem]:row-start-1 @min-[50rem]:justify-end @min-[50rem]:empty:flex">
                {montrerAEncaisser ? <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} className="max-w-full flex-wrap whitespace-normal @min-[50rem]:whitespace-nowrap" /> : null}
              </div>
              <ChevronDown className="col-start-3 row-start-1 h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180 @min-[50rem]:col-start-5" aria-hidden />
            </div>
          </summary>
        ) : (
        <>
      {/* Grille, pas flex (2026-12-04, Kamel : « parfait sur ordi et smartphone ») : sur téléphone
          le compte à rebours et les états descendent sur une deuxième ligne pleine largeur, au
          lieu de se serrer à droite du nom et de le réduire à « V… ». Sur PC, une seule rangée :
          heure, photo, texte (états dessous), compte à rebours, chevron. Placement en
          col-start / col-end et row-start / row-end uniquement : col-span et row-span écrivent le
          raccourci grid-column / grid-row et écrasent le col-start voisin selon l'écran. */}
      <summary className="grid cursor-pointer list-none grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 px-3 py-2 sm:gap-x-3 marker:content-none select-none sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] sm:gap-y-0.5 sm:px-4 [&::-webkit-details-marker]:hidden">
        {/* Heure + sens */}
        <div className="col-start-1 row-start-1 flex w-12 flex-col items-center gap-0.5 sm:row-end-3">
          <span className="text-[0.9375rem] font-semibold tabular-nums leading-none">{format(target, "HH:mm")}</span>
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[0.625rem] font-semibold",
              isBloque
                ? "bg-yellow-400/15 text-yellow-700 dark:text-yellow-400"
                : isIn && !surPlace
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : // Un départ n'est pas une alerte : gris. Le rouge reste réservé à ce qui
                    // demande une action (ménage non assigné, retard, numéro manquant).
                    "bg-muted text-foreground/80"
            )}
          >
            {/* Kamel, 2026-12-10 : l'avion qui atterrit pour les arrivées (celui qui décolle sert aux départs). */}
            {isIn && !surPlace ? <PlaneLanding className="h-3.5 w-3.5" /> : <PlaneTakeoff className="h-3.5 w-3.5" />}
            {isIn && !surPlace ? "Arrivée" : "Départ"}
          </span>
        </div>

        {/* Logement (la fiche s'ouvre depuis le détail, pas depuis le résumé : sur téléphone, on
            tape naturellement sur la photo pour déplier la carte, pas pour changer de page) */}
        <span className="col-start-2 row-start-1 sm:row-end-3">
          <VillaVignette photoUrl={r.villaPhotoUrl} numero={r.villaNumero} nom={r.villaNom} type={r.villaType} size="sm" />
        </span>

        {/* Texte principal */}
        <div className="col-start-3 row-start-1 min-w-0 space-y-0.5">
          <p className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{r.villaNom ?? "Logement non renseigné"}</span>
            {r.villaType === "appartement" && r.numeroImmeuble ? (
              <span className="shrink-0 text-xs text-muted-foreground">· imm. {r.numeroImmeuble}</span>
            ) : null}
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
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            {r.canal ? <CanalDot canal={r.canal} size="xs" /> : null}
            <span className="truncate text-foreground">{r.guestName}</span>
            {r.guestPhone ? <GuestWhatsAppButton phone={r.guestPhone} guestName={r.guestName} /> : null}
            {r.nbAdultes !== null || r.nbEnfants !== null ? (
              <span className="hidden shrink-0 items-center gap-2 text-xs sm:inline-flex">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {r.nbAdultes ?? 0}
                </span>
                {r.nbEnfants ? (
                  <span className="inline-flex items-center gap-1">
                    <Baby className="h-3 w-3" />
                    {r.nbEnfants}
                  </span>
                ) : null}
              </span>
            ) : null}
            {isIn && nuits > 0 ? <span className="hidden shrink-0 text-xs sm:inline">· {nuits} nuit{nuits > 1 ? "s" : ""}</span> : null}
          </p>
        </div>
          {/* 2026-12-18 (Kamel, devant la carte sur téléphone : « c'est le bazar, j'aime quand c'est
              droit ») : sur téléphone tout ce qui suit le nom tombe sur UN seul axe, celui du texte —
              la somme à encaisser sur sa ligne, puis les états et le délai, puis la note. Avant, la
              pastille du délai flottait à gauche sous l'heure et la photo, à mi-hauteur de trois
              lignes d'états. Sur PC rien ne change : délai et somme restent à droite. */}
          <div className="col-start-3 col-end-5 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:col-end-4 sm:gap-y-0.5">
            {montrerAEncaisser ? (
              <span className="flex basis-full empty:hidden sm:hidden">
                <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} className="max-w-full flex-wrap whitespace-normal" />
              </span>
            ) : null}
            {/* Fiche police + contrat : un seul compte à rebours jusqu'à la limite J-1 (24 h
                avant l'arrivée), au lieu de deux mentions "Fiche police" / "Contrat" sans
                notion d'urgence. */}
            {numeroManquant ? <StatutMini icon={MessageCircleWarning} label="Numéro WhatsApp à ajouter" tone="urgent" /> : null}
            {suivreDocuments ? (
              <EcheanceDocuments checkIn={new Date(r.checkIn)} ficheStatut={r.ficheStatut} contratStatut={r.contratStatut} progression={r.ficheProgression} />
            ) : null}
            {statuts.map((s) => (
              <StatutMini key={s.label} {...s} />
            ))}
            {/* Téléphone : le délai (ou « Fait ») en texte, dans la même ligne que les états. */}
            {faitAt ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-emerald-700 sm:hidden dark:text-emerald-400">
                <CircleCheck className="h-3 w-3 shrink-0" />
                Fait · {formatUtcTime(faitAt)}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 whitespace-nowrap sm:hidden">
                <Hourglass className="h-3 w-3 shrink-0" />
                <Countdown target={target} className="h-auto border-0 bg-transparent p-0 text-xs font-normal text-muted-foreground" />
              </span>
            )}
            {noteResume ? (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-amber-700 max-sm:basis-full dark:text-amber-400">
                <Info className="h-3 w-3 shrink-0" />
                <span className="truncate">{noteResume}</span>
              </span>
            ) : null}
          </div>

        {/* État / compte à rebours, à droite sur PC (sur téléphone : dans la ligne d'états ci-dessus). */}
        <div className="hidden items-center gap-2 sm:col-start-4 sm:col-end-5 sm:row-start-1 sm:row-end-3 sm:flex sm:justify-self-end">
          {montrerAEncaisser ? <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} /> : null}
          {faitAt ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CircleCheck className="h-3.5 w-3.5" />
              Fait · {formatUtcTime(faitAt)}
            </span>
          ) : (
            <Countdown target={target} className="rounded-full" />
          )}
        </div>
        <ChevronDown className="col-start-4 row-start-1 h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180 sm:col-start-5 sm:row-end-3" aria-hidden />
        {/* Piste de vol : l'avion s'approche de Marrakech à mesure que l'arrivée approche. */}
        {isIn && !surPlace ? <PisteVol arrivee={new Date(r.checkIn)} reservationId={r.id} volInitial={r.vol ?? null} jaune={isBloque || isProprietaire} className="col-span-full row-start-3" /> : null}
      </summary>
        </>
        )
      }
    >

      {/* ---- Détail ---- */}
      {/* 2026-12-18 (Kamel : « j'aime quand c'est droit, que ça se chevauche pas, et surtout que ce
          soit aéré ») : un même pas entre les blocs (16 px sur téléphone), et dans l'ordre —
          les dates, les repères en texte simple (voyageurs, codes), puis les actions. */}
      <div className="space-y-4 border-t border-border px-3 pb-3 pt-3 sm:space-y-3 sm:px-4">
        <div className="space-y-3">
          {/* 2026-12-04 (Kamel : « minimaliste, économiser le plus d'espace possible ») : le nom du
              logement et du voyageur ne sont plus répétés ici (déjà dans le résumé). */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
            <p className="text-sm text-muted-foreground">
              {isIn ? (
                <>
                  Du {format(new Date(r.checkIn), "d MMM 'à' HH:mm", { locale: fr })} au {format(new Date(r.checkOut), "d MMM 'à' HH:mm", { locale: fr })}
                  {nuits > 0 ? ` · ${nuits} nuit${nuits > 1 ? "s" : ""}` : ""}
                </>
              ) : (
                <>Arrivé le {format(new Date(r.checkIn), "d MMM", { locale: fr })} · départ le {format(target, "d MMM 'à' HH:mm", { locale: fr })}</>
              )}
            </p>
            {/* Repères à lire, pas à toucher : en texte, sans cadre. Avant, c'étaient des pastilles
                mêlées aux boutons, de trois hauteurs différentes. */}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm empty:hidden sm:justify-end">
              {r.nbAdultes !== null || r.nbEnfants !== null ? (
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                  {r.nbAdultes ?? 0} adulte{(r.nbAdultes ?? 0) > 1 ? "s" : ""}
                  {r.nbEnfants ? ` · ${r.nbEnfants} enfant${r.nbEnfants > 1 ? "s" : ""}` : ""}
                </span>
              ) : null}
              {r.codeBoitier ? <CodeRepere icon={KeyRound} title="Code du boîtier à clés" value={r.codeBoitier} /> : null}
              {r.codePorteEntree ? <CodeRepere icon={DoorClosedLocked} title="Code de la poignée tactile de la porte d'entrée" value={r.codePorteEntree} /> : null}
              {r.codeChambreMaster ? <CodeRepere icon={BedDouble} title="Code de la porte de la chambre master" value={r.codeChambreMaster} /> : null}
            </p>
          </div>

          {/* Actions : une seule forme. Sur téléphone, deux colonnes de même largeur et de même
              hauteur (36 px, faciles au doigt) — les boutons tombent droit les uns sous les autres ;
              sur PC, les petites pastilles à la suite. 2026-12-09 (Kamel) : toujours avec leur libellé. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5 max-sm:[&>*]:h-9 max-sm:[&>*]:w-full max-sm:[&>*]:min-w-0 max-sm:[&>*]:justify-center max-sm:[&>*]:text-[0.8125rem] max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
            {/* La note existante s'affiche (et se modifie) juste dessous : ici seulement pour en créer une. */}
            {r.notes ? null : <EditNotesButton reservationId={r.id} notes={r.notes} variant="pastille" />}
            {/* Numéro manquant : libellé long, donc toute la largeur sur téléphone. */}
            <EditGuestPhoneButton reservationId={r.id} guestPhone={r.guestPhone} variant="pastille" className={r.guestPhone ? undefined : "max-sm:col-span-2"} />
            {r.villaId ? (
              <Link href={`/villas/${r.villaId}`} className={pastilleOutilClass}>
                <Home className="h-3 w-3" />
                Fiche du logement
              </Link>
            ) : null}
            {!isBloque && !isProprietaire ? <CopierLienServices reservationId={r.id} /> : null}
            {/* Changer le type après coup : seulement sur une réservation en direct, ou pour annuler. */}
            {r.canal === "Blocage · Propriétaire" ? (
              <SejourProprietaireButton reservationId={r.id} estProprietaire />
            ) : !isBloque && !isProprietaire && normaliseCanal(r.canal) === "direct" ? (
              <SejourProprietaireButton reservationId={r.id} estProprietaire={false} />
            ) : null}
            {r.lienPlateforme ? <LienPlateforme lien={r.lienPlateforme} /> : null}
          </div>

          {(isIn && r.clientConnu) || (!isIn && r.cashAPrevoir > 0) || r.notes || r.recap ? (
            <div className="space-y-1.5">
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
            </div>
          ) : null}
        </div>

        {/* 2026-12-07 (Kamel : « tout cet espace vide ! ») : deux colonnes de même largeur,
            alignées en haut (items-start) et non étirées, et les messages remontés sous la
            validation au lieu d'une barre à part en bas de carte — c'est ce vide-là, sous
            « Valider le check-in », que la colonne de droite (documents, paiement, extras)
            creusait. Une seule colonne quand il n'y a pas de bloc paiement (séjour
            propriétaire), sinon la moitié droite reste vide. */}
        <div className={cn("grid items-start gap-x-6 gap-y-5 sm:gap-y-3", !isProprietaire && "lg:grid-cols-2")}>
          {/* Équipe + validation */}
          <div className="space-y-3">
            <SectionLabel>Équipe</SectionLabel>
            {!isIn ? (
              // Uniquement le ménage de départ sur un départ : la femme de ménage "pendant le
              // séjour" n'a plus sa place une fois le client parti (Kamel, 2026-08-16).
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
            ) : (
              <>
                <PersonnelAffectationEditor
                  reservationId={r.id}
                  role="cuisine"
                  label="Cuisine"
                  assigned={r.cuisineAssignes}
                  options={r.cuisineOptions}
                  payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                />
                {/* Le message "courses" n'a de sens qu'une fois une cuisinière affectée. */}
                {r.cuisineAssignes.length > 0 && r.guestPhone ? (
                  <CuisineCoursesMessageButton
                    reservationId={r.id}
                    phone={r.guestPhone}
                    guestName={r.guestName}
                    envoyeAt={r.messageCuisineEnvoyeAt}
                  />
                ) : null}
                {/* Distinct du ménage de départ : une femme de ménage sollicitée PENDANT le
                    séjour à la demande du client (Kamel, 2026-08-06). */}
                <PersonnelAffectationEditor
                  reservationId={r.id}
                  role="menage"
                  moment="sejour"
                  label="Ménage pendant le séjour"
                  assigned={r.menageSejourAssignes}
                  options={r.menageOptions}
                  payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                  villaTarifContext={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
                  inclusDansOffre={r.villaId === VILLA_SOFYA_ID}
                />
              </>
            )}
            {/* Sur place : arrivée et départ côte à côte, pas deux barres pleine largeur empilées. */}
            {/* Deux boutons à valider : côte à côte. Check-in déjà validé : sa pastille sur une ligne,
                le bouton du check-out dessous en pleine largeur (côte à côte, ils se chevauchaient). */}
            <div className={cn("grid gap-2 pt-1", surPlace && !r.checkinValideAt && "sm:grid-cols-2")}>
              <ValidateCheckinCheckoutButton reservationId={r.id} kind={kind} valideAt={valideAt} validePar={validePar} />
              {surPlace ? <ValidateCheckinCheckoutButton reservationId={r.id} kind="out" valideAt={r.checkoutValideAt} validePar={r.checkoutValidePar} /> : null}
            </div>

            {/* Messages : juste sous la validation, dans la même colonne, parce qu'ils se
                suivent dans le travail (on valide l'arrivée, on envoie le mot de bienvenue) et
                parce qu'un bouton seul sur une barre pleine largeur en bas de carte « ce n'est
                pas top » (Kamel, 2026-12-07). Un départ propriétaire n'a aucun message à
                envoyer : pas de titre dans ce cas. */}
            {isIn || !isProprietaire ? (
              <div className="space-y-2 pt-3 sm:pt-2">
                <SectionLabel>Messages</SectionLabel>
                <div className="flex flex-wrap items-center gap-2 sm:gap-1.5">
                  {isIn ? (
                    <>
                      {r.villaId ? (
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
                      <CopierLienSejourButton reservationId={r.id} label="Copier le lien du séjour" iconOnly />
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
                      {r.villaId && r.domaineSecuritePhone ? (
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
              </div>
            ) : null}
          </div>

          {/* Documents + paiement (un départ n'a ni fiche police ni contrat à montrer) */}
          {isProprietaire ? null : (
            <div className="space-y-3">
              <SectionLabel>{isIn ? "Documents et paiement" : "Paiement"}</SectionLabel>
              {isIn ? (
                <div className="flex flex-wrap gap-1.5">
                  <FichePoliceStatusChip reservationId={r.id} villaId={r.villaId} ficheId={r.ficheId} ficheStatut={r.ficheStatut} progression={r.ficheProgression} />
                  <ContratStatusChip contratId={r.contratId} contratStatut={r.contratStatut} reservationId={r.id} ficheId={r.ficheId} />
                  {/* Appartements en résidence : déclaration sur l'honneur pour le syndic. */}
                  {r.villaType === "appartement" ? <DeclarationSyndicChip reservationId={r.id} ficheStatut={r.ficheStatut} /> : null}
                </div>
              ) : null}
              <div className="[&>div]:mt-0 [&>div]:rounded-xl [&>div]:px-3 [&>div]:py-2">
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
              {r.loyerTotal === null ? <p className="text-sm text-muted-foreground">Aucun montant renseigné.</p> : null}
            </div>
          )}
        </div>

        {/* Les extras passent sous les deux colonnes, sur toute la largeur : c'est le bloc le
            plus haut de la carte, et le garder dans une demi-colonne creusait tout le vide en
            face. Pleine largeur, chaque extra tient sur une seule ligne sur ordinateur
            (nom + total, puis « 4 j × 300 MAD » et l'encaissement à la suite). */}
        {isProprietaire ? null : <OptionsFactureesServeur reservationId={r.id} />}

        {/* Outils d'exception (maintenance, prolonger, corriger l'heure, supprimer) : un pied de
            carte fin, aligné à droite, et non une barre pleine largeur comme avant — ce sont des
            actions rares, elles n'ont pas à occuper la même place que le travail du jour. */}
        {/* Téléphone : rangée répartie sur la largeur (plus de boutons qui retombent en escalier à droite). */}
        <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 border-t border-border pt-2.5 sm:justify-end sm:pt-2 max-sm:[&>*]:px-1.5">
          {r.villaId ? <BoutonMaintenance villaId={r.villaId} /> : null}
          <ProlongerSejourDialog reservationId={r.id} checkOut={new Date(r.checkOut)} />
          <EditReservationTimeDialog reservationId={r.id} checkIn={new Date(r.checkIn)} checkOut={new Date(r.checkOut)} />
          <ConfirmDeleteButton
            action={deleteReservation.bind(null, r.id)}
            title="Supprimer cette réservation ?"
            description={descriptionSuppression(r)}
          />
        </div>
      </div>
    </CarteRepliable>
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
        "inline-flex items-center gap-1 whitespace-nowrap",
        tone === "ok" && "text-emerald-700 dark:text-emerald-400",
        tone === "attente" && "text-amber-700 dark:text-amber-400",
        tone === "urgent" && "font-medium text-red-600 dark:text-red-400"
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}

// Code d'accès dans les repères du détail : icône + valeur en gras, sans cadre.
function CodeRepere({ icon: Icon, title, value }: { icon: LucideIcon; title: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums tracking-wide" title={title}>
      <Icon className="h-3.5 w-3.5 font-normal text-muted-foreground" aria-hidden />
      {value}
      <span className="sr-only"> ({title})</span>
    </span>
  );
}
