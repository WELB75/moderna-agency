import { petitDejOffert } from "@/lib/petit-dej-offert";
import { VILLA_SOFYA_ID } from "@/lib/equipe-villa-sofya";
import Link from "@/components/app/link";
import Image from "next/image";
import { format, differenceInCalendarDays } from "date-fns";
import { fr } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { Countdown } from "@/components/app/countdown";
import { GuestCount } from "@/components/app/guest-count";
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
import { ContratStatusChip } from "@/components/app/contrat-status-chip";
import { DeclarationSyndicChip } from "@/components/app/declaration-syndic-chip";
import { EspaceVoyageurStatusChip } from "@/components/app/espace-voyageur-status-chip";
import { PaymentSummary } from "@/components/app/payment-info";
import { nettoyerTexteCollé } from "@/lib/texte-propre";
import type { RepasLigne } from "@/lib/cuisine-repas-format";
import { CuisinePlanning } from "@/components/app/cuisine-planning";
import { MenagePlanning } from "@/components/app/menage-planning";
import type { ServiceLigne } from "@/lib/menage-jours-format";
import { GrosMenage } from "@/components/app/gros-menage";
import { DecomptePersonnel } from "@/components/app/decompte-personnel";
import { PersonnelAffectationEditor, type PersonnelAssigne } from "@/components/app/personnel-affectation-editor";
import type { PersonnelOption } from "@/lib/personnel-options";
import { GuestWhatsAppButton } from "@/components/app/guest-whatsapp-button";
import { EditGuestPhoneButton } from "@/components/app/edit-guest-phone-button";
import { EditNotesButton } from "@/components/app/edit-notes-button";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { CanalBadge } from "@/components/app/canal-badge";
import { deleteReservation } from "@/lib/actions/reservations";
import {
  LogIn,
  LogOut,
  Info,
  KeyRound,
  DoorClosedLocked,
  BedDouble,
  Wallet,
  UserCheck,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import { nowInMorocco } from "@/lib/now";
import { normaliseCanal } from "@/lib/canal";
import { cn } from "@/lib/utils";
import { actionRapideClass, actionRapideIconeClass } from "@/components/app/dashboard-ui";
import { estProprietaireDuLogement } from "@/lib/sejour-proprietaire";
import { SejourProprietaireButton } from "@/components/app/sejour-proprietaire-button";

export type ReservationRow = {
  id: string;
  vol?: import("@/lib/vols").VolReservation | null; // vol suivi par FlightAware (arrivées)
  guestName: string;
  checkIn: Date;
  checkOut: Date;
  source: string;
  canal: string | null;
  notes: string | null;
  nbAdultes: number | null;
  nbEnfants: number | null;
  guestPhone: string | null;
  guestEmail?: string | null;
  villaNom: string | null;
  villaNumero: string | null;
  villaId: string | null;
  villaType: "villa" | "appartement" | null;
  villaPhotoUrl: string | null;
  villaNbChambres: number | null;
  codeBoitier: string | null;
  codePorteEntree: string | null;
  codeChambreMaster: string | null;
  repasInclusDansLoyer: boolean;
  personnelPayeParProprietaireNoms: string[];
  numeroImmeuble: string | null;
  proprietaireTelephone: string | null;
  proprietaireNom?: string | null;
  domaineNom: string | null;
  domaineMapsUrl: string | null;
  domaineWazeUrl: string | null;
  domaineSecuritePhone: string | null;
  guideBienvenueUrl: string | null;
  loyerTotal: string | null;
  montantPaye: string | null;
  caution: string | null;
  cautionPayee: boolean;
  devisePaiement: string;
  moyenPaiement: string | null;
  beds24BookingId?: string | null;
  checkinValideAt: Date | null;
  checkinValidePar: string | null;
  checkoutValideAt: Date | null;
  checkoutValidePar: string | null;
  brahimPrevenuAt: Date | null;
  aRelancer: boolean;
  messageArriveeEnvoyeAt: Date | null;
  messageBienvenueEnvoyeAt: Date | null;
  messageLocalisationEnvoyeAt: Date | null;
  messageSecuriteEnvoyeAt: Date | null;
  messageCuisineEnvoyeAt: Date | null;
  messageCheckoutEnvoyeAt: Date | null;
  messageDepartEnvoyeAt: Date | null;
  ficheStatut: "complete" | "en_attente" | null;
  // « 5/6 passeports » tant que la fiche n'est pas terminée (accueil seulement) ; absent ailleurs.
  ficheProgression?: string | null;
  ficheId: string | null;
  // Espace voyageur ouvert par le client ou non (lib/consultations-lien.ts) ; absent : non chargé.
  espaceVoyageur?: { ouvertLe: string | null } | null;
  contratStatut: "signe" | "en_attente" | null;
  contratId: string | null;
  menageSejourAssignes: PersonnelAssigne[];
  menageDepartAssignes: PersonnelAssigne[];
  grosMenageAssignes: PersonnelAssigne[];
  cuisineAssignes: PersonnelAssigne[];
  // Cuisine repas par repas (planning de la carte, voir lib/cuisine-repas.ts).
  cuisineRepas: RepasLigne[];
  // Ménage pendant le séjour jour par jour (rafraîchissement 100 MAD / ménage 200 MAD).
  menageServices: ServiceLigne[];
  menageOptions: PersonnelOption[];
  cuisineOptions: PersonnelOption[];
  cashAPrevoir: number;
  clientConnu: { nom: string; telephone: string | null; notes: string | null } | null;
  // Reste à encaisser auprès du client, déjà formaté (« 7 950 MAD ») ; null ou absent : rien.
  // Airbnb / Booking : les extras seulement (voir ventiler). Calculé sur l'accueil.
  aEncaisser?: string | null;
  // Lien direct vers la réservation sur Airbnb / Booking.com (voir lib/lien-plateforme.ts).
  lienPlateforme?: { url: string; libelle: string } | null;
  // Récapitulatif d'une réservation directe créée dans l'app (promo, avance, remarque interne,
  // lien de partage /s/[token]) — absent pour les réservations importées.
  recap?: {
    token: string;
    devise: string;
    avanceVersee: number | null;
    reste: number | null;
    modeReglement: string | null;
    remarqueInterne: string | null;
  } | null;
  // Prolongations (accueil seulement, voir lib/prolongations.ts) : la suite d'un séjour n'a ni
  // documents ni compte à rebours ; « probable » propose le bouton « C'est une prolongation » ; un
  // séjour prolongé n'a pas de vrai départ (le voyageur reste jusqu'à `prolongeeJusquAu`).
  prolongation?: boolean;
  prolongationProbable?: boolean;
  prolongeeJusquAu?: Date | null;
};

// Vignette ronde d'un logement : sa photo si elle existe, sinon son numéro seul, avec dans les
// deux cas le numéro en pastille pour rester le repère principal (c'est lui qu'on cherche sur le
// terrain, pas le nom). Sans photo, le cercle porte directement le numéro en grand plutôt qu'une
// icône générique, qui n'apprendrait rien.
//
// 64px et non 40 — Kamel, 2026-08-28 : "augmente la taille de ces cercles avec image je veux que
// ça se voit". Le fichier demandé fait le double (128px) pour rester net sur écran Retina.
export function VillaVignette({
  photoUrl,
  numero,
  nom,
  type,
  size = "lg",
}: {
  photoUrl: string | null;
  numero: string | null;
  nom: string | null;
  type: "villa" | "appartement" | null;
  // "lg" : 64px (fiche réservation) ; "md" : 44px ; "sm" : 36px (ligne d'agenda du tableau de bord).
  size?: "lg" | "md" | "sm";
}) {
  const box = size === "lg" ? "h-16 w-16 text-xl" : size === "md" ? "h-11 w-11 text-base" : "h-9 w-9 text-sm";
  const label = nom ? `${nom}${numero ? ` (n°${numero})` : ""}` : "Logement non renseigné";
  return (
    <span className="relative inline-flex shrink-0" title={label}>
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt={label}
          width={128}
          height={128}
          className={cn("rounded-full border border-border object-cover shadow-sm", box)}
        />
      ) : (
        <span className={cn("flex items-center justify-center rounded-full border border-border bg-muted font-semibold", box)}>
          {numero ?? (type === "appartement" ? "A" : "V")}
        </span>
      )}
      {photoUrl && numero ? (
        <span className={cn("absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full border-2 border-background bg-foreground font-semibold text-background", size === "lg" ? "h-6 min-w-6 px-1.5 text-xs" : size === "md" ? "h-5 min-w-5 px-1 text-xs" : "h-4 min-w-4 px-1 text-[0.625rem]")}>
          {numero}
        </span>
      ) : null}
    </span>
  );
}

// Réservations créées par une synchro automatique de calendrier (voir ical/sync.ts et
// beds24/sync.ts) — par opposition à celles créées à la main dans l'app ("manuel", "carte",
// "whatsapp-ia"). Seules les premières peuvent réapparaître après suppression.
const SOURCES_SYNCHRONISEES = new Set(["superhote", "airbnb", "booking", "beds24"]);
export function estSynchronisee(source: string): boolean {
  return SOURCES_SYNCHRONISEES.has(source);
}

// Réservation directe ou blocage présent dans Beds24 : la supprimer l'annule là-bas aussi et
// rouvre les dates sur Airbnb/Booking.com (voir deleteReservation).
// Hors du <Link> de la carte (sinon le clic ouvre la fiche villa au lieu de la plateforme) et bien
// visible : Sanaa, 2026-10-21 : "ça ouvre pas sur airbnb quand je clique, et rends-le plus visible".
export function LienPlateforme({ lien, variant = "pastille" }: { lien: { url: string; libelle: string }; variant?: "pastille" | "action" }) {
  const booking = lien.libelle.includes("Booking");
  // Action rapide de la fiche d'un séjour : même rond que les autres, l'icône seule porte la
  // couleur de la plateforme, le nom dessous (« Airbnb », « Booking »).
  if (variant === "action") {
    return (
      <a href={lien.url} target="_blank" rel="noopener noreferrer" title={`${lien.libelle} (nouvel onglet)`} className={actionRapideClass}>
        <span className={cn(actionRapideIconeClass, booking ? "text-[#003580] dark:text-[#8db4ff]" : "text-[#e0304f] dark:text-[#ff5c7a]")}>
          <ExternalLink />
        </span>
        <span className="max-w-full truncate">{lien.libelle.replace(/^Ouvrir sur\s+/i, "").replace(/\.com$/i, "")}</span>
      </a>
    );
  }
  return (
    <a
      href={lien.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${lien.libelle} (nouvel onglet)`}
      // Contour aux couleurs de la plateforme plutôt qu'un aplat rouge / bleu : le lien reste
      // reconnaissable d'un coup d'œil sans se battre avec l'action principale de la carte
      // (« Valider le check-in ») — Kamel, 2026-12-04.
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full border bg-transparent px-2 text-xs font-semibold transition-colors",
        booking
          ? "border-[#003580]/40 text-[#003580] hover:bg-[#003580]/10 dark:border-[#6b9bff]/40 dark:text-[#8db4ff] dark:hover:bg-[#6b9bff]/10"
          : "border-[#ff385c]/40 text-[#e0304f] hover:bg-[#ff385c]/10 dark:text-[#ff5c7a] dark:hover:bg-[#ff385c]/10"
      )}
    >
      <ExternalLink className="h-3 w-3" />
      {lien.libelle}
    </a>
  );
}

export function estAnnulableSurBeds24(r: { source: string; canal: string | null }): boolean {
  return r.source === "beds24" && ["direct", "bloque"].includes(normaliseCanal(r.canal));
}

// Texte de confirmation de suppression, selon l'origine de la réservation (partagé entre la
// fiche réservation et la carte d'agenda du tableau de bord).
export function descriptionSuppression(r: { source: string; canal: string | null }): string {
  if (estAnnulableSurBeds24(r)) {
    return "La réservation sera annulée dans Beds24 et supprimée de l'app : les dates sont rouvertes sur Airbnb et Booking.com. Le ménage/la cuisine affectés sont supprimés avec elle.";
  }
  if (estSynchronisee(r.source)) {
    return `Réservation importée automatiquement (${r.canal ?? r.source}). La supprimer la retire de l'app, mais la prochaine synchronisation la recréera si elle est toujours présente dans le calendrier ${r.canal ?? r.source}. Pour un vrai doublon qui revient sans cesse, retirer plutôt l'URL iCal en double sur la fiche de la villa. Le ménage/la cuisine affectés à cette réservation sont supprimés avec elle.`;
  }
  return "Cette réservation et le ménage/la cuisine qui lui sont affectés seront définitivement supprimés.";
}

// Carte de réservation complète et interactive (ménage/cuisine, validation check-in/out,
// documents, messages) — version verticale utilisée sur la fiche dédiée /reservations/[id]
// (arrivée avec la recherche globale). Le tableau de bord utilise depuis le 2026-10-21 la carte
// d'agenda repliable (reservation-agenda-card.tsx), qui reprend les mêmes briques (exportées
// ci-dessous) et les mêmes actions, disposées en ligne compacte + détail dépliable.
//
// Carte plate à bordure fine (au lieu du "verre dépoli" flouté du 2026-08-16) — voir Card (ui) et
// le reste de la charte Stripe du 2026-09-08. Le sens check-in/check-out reste visible (icône +
// libellé colorés juste en dessous), donc un simple liseré de gauche suffit à le rappeler d'un
// coup d'œil sans repeindre tout le contour de la carte.
// kind="both" : une seule carte qui regroupe arrivée et départ (fiche réservation, Kamel 2026-12-15 :
// "ça sert à rien d'avoir deux bulles checkin et checkout").
export function ReservationRowCard({ r, kind }: { r: ReservationRow; kind: "in" | "out" | "both" }) {
  const both = kind === "both";
  const showIn = kind !== "out";
  const showOut = kind !== "in";
  // En mode regroupé, le compte à rebours vise l'arrivée tant qu'elle n'est pas validée, puis le départ.
  const target = both
    ? new Date(r.checkinValideAt ? r.checkOut : r.checkIn)
    : kind === "in" ? new Date(r.checkIn) : new Date(r.checkOut);
  const isIn = showIn;
  const isProprietaire = estProprietaireDuLogement(r);
  const estBlocage = Boolean(r.canal && normaliseCanal(r.canal) === "bloque");
  const isDone = both ? Boolean(r.checkinValideAt && r.checkoutValideAt) : Boolean(isIn ? r.checkinValideAt : r.checkoutValideAt);

  return (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col rounded-2xl border border-border border-l-4 bg-card shadow-[0_1px_2px_rgba(15,26,23,0.05),0_10px_28px_-14px_rgba(15,26,23,0.16)] transition-opacity",
        // Départ en gris, comme sur l'accueil (2026-12-09) : le rouge est réservé à ce qui demande une action.
        estBlocage ? "border-l-yellow-400" : both ? "border-l-emerald-500" : isIn ? "border-l-emerald-500" : "border-l-foreground/30",
        isDone && "opacity-60"
      )}
    >
      {/* En dehors du Link, comme PersonnelAffectationEditor plus bas : un clic dans cette rangée
          (WhatsApp, modifier le téléphone, ajouter/modifier une note) ne doit jamais déclencher
          la navigation vers la fiche villa. stopPropagation() seul s'est révélé pas fiable à
          100% (clic juste après chargement, avant que React ait fini d'attacher les gestionnaires
          — le <a> généré côté serveur navigue alors nativement) — Kamel, en cliquant sur "Ajouter
          une note" : "ça me renvoie sur la page de la Villa Tania. Ce n'est pas ce que je veux."
          La seule façon vraiment fiable d'éviter ça est de ne pas mettre ces boutons dans le
          <Link> du tout. */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 pb-0 hover:bg-muted/50">
        <div className="flex min-w-0 flex-wrap items-center gap-2 md:flex-nowrap">
          {isIn ? (
            <LogIn className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <LogOut className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <p className="min-w-0 break-words font-medium md:truncate">{r.guestName}</p>
          {/* Icône WhatsApp juste à côté du nom (Kamel, 2026-08-16), pas seulement en bas de
              carte. Composant client à part : ReservationRowCard est rendu côté serveur, qui
              ne peut pas passer de onClick directement à un élément. */}
          {r.guestPhone ? <GuestWhatsAppButton phone={r.guestPhone} guestName={r.guestName} /> : null}
          {/* Mêmes pastilles avec libellé que sur l'accueil (2026-12-09), au lieu du crayon et du post-it seuls.
              Numéro manquant : pastille rouge, sauf blocage ou séjour du propriétaire. */}
          {estBlocage || isProprietaire ? (
            <EditGuestPhoneButton reservationId={r.id} guestPhone={r.guestPhone} />
          ) : (
            <EditGuestPhoneButton reservationId={r.id} guestPhone={r.guestPhone} variant="pastille" />
          )}
          <EditNotesButton reservationId={r.id} notes={r.notes} variant="pastille" />
          {isIn && r.canal === "Blocage · Propriétaire" ? (
            <SejourProprietaireButton reservationId={r.id} estProprietaire />
          ) : isIn && !estBlocage && !isProprietaire && normaliseCanal(r.canal) === "direct" ? (
            <SejourProprietaireButton reservationId={r.id} estProprietaire={false} />
          ) : null}
          {r.lienPlateforme ? <LienPlateforme lien={r.lienPlateforme} /> : null}
          {isProprietaire ? <Badge variant="outline">Propriétaire</Badge> : null}
          {r.aRelancer ? <Badge variant="destructive">À relancer</Badge> : null}
        </div>
        <Countdown target={target} />
      </div>

      <Link href={r.villaId ? `/villas/${r.villaId}` : "#"} className="block space-y-2 px-3 pt-2 pb-3 hover:bg-muted/50">
        <div>
          {both ? (
            <div className="space-y-0.5 text-sm font-semibold">
              <p className="text-emerald-700 dark:text-emerald-400">
                Check-in · {format(new Date(r.checkIn), "d MMM", { locale: fr })} à {format(new Date(r.checkIn), "HH:mm", { locale: fr })}
              </p>
              <p className="text-foreground">
                Check-out · {format(new Date(r.checkOut), "d MMM", { locale: fr })} à {format(new Date(r.checkOut), "HH:mm", { locale: fr })}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  {(() => {
                    const nuits = differenceInCalendarDays(new Date(r.checkOut), new Date(r.checkIn));
                    return `(${nuits + 1} jour${nuits + 1 > 1 ? "s" : ""} / ${nuits} nuit${nuits > 1 ? "s" : ""})`;
                  })()}
                </span>
              </p>
            </div>
          ) : (
          <p className={cn("text-sm font-semibold", isIn ? "text-emerald-700 dark:text-emerald-400" : "text-foreground")}>
              {isIn ? "Check-in" : "Check-out"} · {format(target, "d MMM", { locale: fr })} à {format(target, "HH:mm", { locale: fr })}
              {isIn ? (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  (départ le {format(new Date(r.checkOut), "d MMM", { locale: fr })}
                  {(() => {
                    const nuits = differenceInCalendarDays(new Date(r.checkOut), new Date(r.checkIn));
                    return ` · ${nuits + 1} jour${nuits + 1 > 1 ? "s" : ""} / ${nuits} nuit${nuits > 1 ? "s" : ""}`;
                  })()}
                  )
                </span>
              ) : null}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {/* Vignette ronde + numéro en gros — Kamel, 2026-08-28 : "un petit cercle et à
                l'intérieur on a la villa en photo qu'on reconnaît direct et aussi le numéro mis
                en valeur". Le numéro reste lisible même sans photo (il occupe alors le cercle),
                car c'est lui qui sert de repère sur le terrain. */}
            <VillaVignette
              photoUrl={r.villaPhotoUrl}
              numero={r.villaNumero}
              nom={r.villaNom}
              type={r.villaType}
            />
            <span className="text-sm font-medium">
              {r.villaNom ?? "Logement non renseigné"}
              {r.villaNumero ? (
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  {r.villaType === "appartement" ? "appt" : "villa"}
                </span>
              ) : null}
            </span>
            {r.villaType === "appartement" && r.numeroImmeuble ? (
              <Badge variant="outline" className="text-xs">
                Immeuble {r.numeroImmeuble}
              </Badge>
            ) : null}
            {r.codeBoitier ? (
              <Badge variant="outline" className="gap-1 text-xs font-semibold tracking-wide" title="Code du boîtier à clés">
                <KeyRound className="h-3 w-3" />
                {r.codeBoitier}
              </Badge>
            ) : null}
            {r.codePorteEntree ? (
              <Badge
                variant="outline"
                className="gap-1 text-xs font-semibold tracking-wide"
                title="Code de la poignée tactile de la porte d'entrée"
              >
                <DoorClosedLocked className="h-3 w-3" />
                {r.codePorteEntree}
              </Badge>
            ) : null}
            {r.codeChambreMaster ? (
              <Badge
                variant="outline"
                className="gap-1 text-xs font-semibold tracking-wide"
                title="Code de la porte de la chambre master"
              >
                <BedDouble className="h-3 w-3" />
                {r.codeChambreMaster}
              </Badge>
            ) : null}
            {r.canal ? <CanalBadge canal={r.canal} /> : null}
          </div>
        </div>

        <GuestCount nbAdultes={r.nbAdultes} nbEnfants={r.nbEnfants} />

        {(isIn && r.clientConnu) || (showOut && r.cashAPrevoir > 0) || r.notes ? (
          <div className="space-y-1">
            {isIn && r.clientConnu ? (
              <InlineAlert tone="blue" icon={UserCheck}>
                Client connu ({r.clientConnu.nom}){r.clientConnu.notes ? ` — ${r.clientConnu.notes}` : ""}
              </InlineAlert>
            ) : null}
            {showOut && r.cashAPrevoir > 0 ? (
              <InlineAlert tone="amber" icon={Wallet}>
                Cash à prévoir : {r.cashAPrevoir} MAD
              </InlineAlert>
            ) : null}
            {r.notes ? (
              <InlineAlert tone="amber" icon={Info}>
                {r.notes}
              </InlineAlert>
            ) : null}
          </div>
        ) : null}
      </Link>

      {r.recap ? (
        <div className="px-3 pb-2">
          <RecapInline recap={r.recap} />
        </div>
      ) : null}

      {/* En dehors du Link (bouton cliquable dans une carte cliquable = navigation
          accidentelle). La cuisine ne se prépare que pour une arrivée (kind "in") ; le ménage a
          ses deux sections (pendant le séjour + départ) sur les deux cartes, pour toujours voir
          l'ensemble du ménage d'un séjour au même endroit. */}
      <div className="space-y-2 px-3 pb-3">
        {showIn ? (
          <>
            {/* Cuisine repas par repas (Kamel, 2026-12-19) : remplace l'ancien bloc « jours + formule ». */}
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
            {/* Le message "courses" (comment ça se passe pour les achats) n'a de sens qu'une
                fois une cuisinière affectée — pas question de le proposer avant, le client n'a
                peut-être même pas pris ce service. */}
            {r.cuisineAssignes.length > 0 && r.guestPhone ? (
              <CuisineCoursesMessageButton
                villaId={r.villaId}
                reservationId={r.id}
                phone={r.guestPhone}
                guestName={r.guestName}
                envoyeAt={r.messageCuisineEnvoyeAt}
              />
            ) : null}
            {/* Distinct du ménage de départ (carte check-out) : ici, une femme de ménage
                sollicitée PENDANT le séjour à la demande du client — souvent une personne
                différente de l'équipe de départ. Kamel, 2026-08-06 : "quand le client arrive il
                veut une femme de ménage donc on la note, et quand il part les femmes de ménage
                préparent l'arrivée du prochain client, et il se peut que ce soit d'autres femmes." */}
            {r.villaId === VILLA_SOFYA_ID ? (
              <PersonnelAffectationEditor
                reservationId={r.id}
                role="menage"
                moment="sejour"
                label="Femme de ménage (si besoin pendant le séjour)"
                assigned={r.menageSejourAssignes}
                options={r.menageOptions}
                payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
                villaTarifContext={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
                inclusDansOffre={r.villaId === VILLA_SOFYA_ID}
              />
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
        ) : null}
        {showOut ? (
          // Uniquement le ménage de départ ici : la femme de ménage "pendant le séjour" n'a plus
          // sa place sur une carte de checkout — le client part, ça ne peut plus être sollicité
          // (Kamel, 2026-08-16). Elle reste sur la carte check-in, où elle a du sens.
          <PersonnelAffectationEditor
            reservationId={r.id}
            role="menage"
            moment="depart"
            label="Ménage de départ (prépare l'arrivée suivante) — cliquer sur le nom pour confirmer fait"
            assigned={r.menageDepartAssignes}
            options={r.menageOptions}
            payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
            villaTarifContext={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
            brahimPrevenuAt={r.brahimPrevenuAt}
          />
        ) : null}

        {showIn && !r.prolongation ? <GrosMenage reservationId={r.id} assignes={r.grosMenageAssignes} options={r.menageOptions} /> : null}

        <DecomptePersonnel
          checkIn={r.checkIn}
          checkOut={r.checkOut}
          cuisine={showIn ? r.cuisineAssignes : []}
          menageSejour={showIn ? r.menageSejourAssignes : []}
          menageDepart={showOut ? r.menageDepartAssignes : []}
          grosMenage={showIn ? r.grosMenageAssignes : []}
          payeParProprietaireNoms={r.personnelPayeParProprietaireNoms}
          cuisineIncluse={r.repasInclusDansLoyer}
          petitDejOffert={petitDejOffert(r.villaId)}
          villa={{ domaineNom: r.domaineNom, nbChambres: r.villaNbChambres }}
          repas={showIn ? r.cuisineRepas : []}
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Numéro déjà accessible en un clic via l'icône WhatsApp à côté du nom, en haut de la
              carte — plus besoin de le répéter ici en plus (Kamel, 2026-08-16). */}
          {showIn ? (
            <ValidateCheckinCheckoutButton
              reservationId={r.id}
              kind="in"
              valideAt={r.checkinValideAt}
              validePar={r.checkinValidePar}
            />
          ) : null}
          {showOut ? (
            <ValidateCheckinCheckoutButton
              reservationId={r.id}
              kind="out"
              valideAt={r.checkoutValideAt}
              validePar={r.checkoutValidePar}
            />
          ) : null}
          {r.villaId ? <BoutonMaintenance villaId={r.villaId} /> : null}
        </div>
      </div>

      {/* mt-auto : ancre ce bloc en bas de la carte, pour que les deux cartes d'un même
          turnover (check-out à gauche, check-in à droite) se terminent au même niveau malgré un
          contenu différent en quantité (le check-in a 4 barres + badges fiche/contrat, le
          check-out seulement 3 barres) — Kamel, 2026-08-17 : "je veux toujours que tout soit
          symétrique". */}
      <div className="mt-auto space-y-3 border-t px-3 pb-3 pt-3">
          {/* Fiche police, contrat et messages d'arrivée/sécurité concernent l'arrivée d'un
              client, pas son départ — inutile et trompeur de les montrer sur une carte de
              checkout (le message sécurité dit littéralement "nouveau client à venir"). */}
          {isProprietaire || !showIn ? null : (
            <div className="flex flex-wrap gap-1.5">
              <FichePoliceStatusChip
                reservationId={r.id}
                villaId={r.villaId}
                ficheId={r.ficheId}
                ficheStatut={r.ficheStatut}
              />
              <ContratStatusChip
                contratId={r.contratId}
                contratStatut={r.contratStatut}
                reservationId={r.id}
                ficheId={r.ficheId}
              />
              {/* Appartements en résidence (Noria) : déclaration sur l'honneur pour le syndic /
                  la sécurité, générée depuis la fiche police (Imane, 2026-10-22). */}
              {r.villaType === "appartement" ? <DeclarationSyndicChip reservationId={r.id} ficheStatut={r.ficheStatut} /> : null}
              {/* Le voyageur a-t-il ouvert son espace séjour (codes, WiFi, guide) ? */}
              {r.espaceVoyageur ? <EspaceVoyageurStatusChip reservationId={r.id} ouvertLe={r.espaceVoyageur.ouvertLe} /> : null}
            </div>
          )}

          {isProprietaire ? null : (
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
          )}

          {/* Mêmes actions "qui concluent une étape" que sur la carte checkout : boutons noirs
              pleine largeur, un par ligne (Kamel, 2026-08-16 : "tu l'as fais pour checkout mais
              pas checkin donc fais le"). */}
          {showIn ? (
            <div className="flex flex-col gap-1.5">
              {/* Le message tout prêt, et à côté le lien seul pour l'envoyer à la main. */}
              <div className="flex items-stretch gap-1.5">
                {r.villaId ? (
                  <ArrivalMessageButton
                    prominent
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
                <CopierLienSejourButton reservationId={r.id} label="Copier le lien du séjour" iconOnly className="rounded-xl border" />
              </div>
              {r.villaNom && (cautionMessageApplicable(r) || estProlongationSansCaution(r)) ? (
                <CautionMessageButton
                  prominent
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
                  prominent
                  securityPhone={r.domaineSecuritePhone}
                  guestName={r.guestName}
                  villaNom={r.villaNom ?? "Villa"}
                  villaNumero={r.villaNumero ?? "?"}
                  reservationId={r.id}
                  checkIn={new Date(r.checkIn)}
                  envoyeAt={r.messageSecuriteEnvoyeAt}
                />
              ) : null}
            </div>
          ) : null}

          {/* Ces trois actions concluent le séjour (procédure de départ, message de remerciement,
              note client) — mises en avant en noir plein, une par ligne, plutôt que noyées dans
              une rangée de boutons outline comme le reste (Kamel, 2026-08-16). */}
          {showOut && !isProprietaire ? (
            <div className="flex flex-col gap-1.5">
              {r.guestPhone && r.villaNom ? (
                <CheckoutMessageButton prominent phone={r.guestPhone} guestName={r.guestName} villaNom={r.villaNom} reservationId={r.id} envoyeAt={r.messageCheckoutEnvoyeAt} />
              ) : null}
              {r.guestPhone ? <DepartureMessageButton prominent phone={r.guestPhone} guestName={r.guestName} reservationId={r.id} envoyeAt={r.messageDepartEnvoyeAt} avecCodePromo={normaliseCanal(r.canal) === "direct"} /> : null}
              <StayRatingButton prominent reservationId={r.id} />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <EditReservationTimeDialog
                reservationId={r.id}
                checkIn={new Date(r.checkIn)}
                checkOut={new Date(r.checkOut)}
              />
              <ProlongerSejourDialog reservationId={r.id} checkOut={new Date(r.checkOut)} />
            </div>
            {/* Supprimer un doublon directement depuis la carte — Kamel, 2026-08-28 : "possible
                d'avoir une icone corbeille afin de supprimer certains doublons ?". Le texte de
                confirmation prévient quand la réservation vient d'un flux iCal : la supprimer ne
                la fait disparaître que jusqu'à la prochaine synchro (cron quotidien), qui la
                recréera tant que le doublon est encore dans le flux — voir ical/sync.ts, qui
                réinsère tout UID absent en base. Le vrai correctif est alors de retirer l'URL
                iCal en double sur la fiche de la villa. */}
            <ConfirmDeleteButton
              action={deleteReservation.bind(null, r.id)}
              title="Supprimer cette réservation ?"
              description={descriptionSuppression(r)}
            />
          </div>
      </div>
    </div>
  );
}

// Suivi d'encaissement + remarque interne + lien de partage d'une réservation directe.
export function RecapInline({ recap }: { recap: NonNullable<ReservationRow["recap"]> }) {
  const mode = recap.modeReglement === "sur_place" ? " sur place" : recap.modeReglement === "virement" ? " par virement" : "";
  const lignes: string[] = [];
  if (recap.reste != null) lignes.push(`Reste à encaisser${mode} : ${recap.reste} ${recap.devise}`);
  if (recap.avanceVersee) lignes.push(`Avance versée : ${recap.avanceVersee} ${recap.devise}`);
  return (
    <div className="space-y-1">
      {lignes.length > 0 || recap.remarqueInterne ? (
        <InlineAlert tone="amber" icon={Wallet}>
          {lignes.join(" · ")}
          {recap.remarqueInterne ? `${lignes.length > 0 ? " — " : ""}${nettoyerTexteCollé(recap.remarqueInterne)}` : ""}
        </InlineAlert>
      ) : null}
      <a
        href={`/s/${recap.token}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block text-xs text-primary underline underline-offset-2"
      >
        Lien récapitulatif à partager
      </a>
    </div>
  );
}

// Bandeau compact et cohérent pour les trois alertes de carte (client connu, cash à prévoir,
// notes) : fond neutre partout, seule l'icône porte la couleur — évite l'effet "mur de blocs
// colorés" quand plusieurs alertes s'accumulent sur une même réservation.
export function InlineAlert({
  tone,
  icon: Icon,
  children,
}: {
  tone: "amber" | "blue";
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-1.5 text-sm">
      <Icon
        className={cn(
          "mt-0.5 h-3.5 w-3.5 shrink-0",
          tone === "amber" ? "text-amber-600 dark:text-amber-400" : "text-foreground"
        )}
      />
      <span>{children}</span>
    </div>
  );
}
