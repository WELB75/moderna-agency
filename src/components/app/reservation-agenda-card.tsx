import { VILLA_SOFYA_ID } from "@/lib/equipe-villa-sofya";
import Link from "next/link";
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
  Info,
  KeyRound,
  LogIn,
  LogOut,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Countdown } from "@/components/app/countdown";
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
import { AEncaisserChip } from "@/components/app/a-encaisser-chip";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { CanalDot } from "@/components/app/canal-badge";
import { SectionLabel } from "@/components/app/dashboard-ui";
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
import { phonesMatch } from "@/lib/phone";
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
  const isProprietaire = phonesMatch(r.guestPhone, r.proprietaireTelephone);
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

  return (
    <details
      open={defaultOpen || undefined}
      className={cn(
        "group rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,26,23,0.04)] transition-opacity",
        isDone && "opacity-70 open:opacity-100"
      )}
    >
      {/* Grille, pas flex (2026-12-04, Kamel : « parfait sur ordi et smartphone ») : sur téléphone
          le compte à rebours et les états descendent sur une deuxième ligne pleine largeur, au
          lieu de se serrer à droite du nom et de le réduire à « V… ». Sur PC, une seule rangée :
          heure, photo, texte (états dessous), compte à rebours, chevron. Placement en
          col-start / col-end et row-start / row-end uniquement : col-span et row-span écrivent le
          raccourci grid-column / grid-row et écrasent le col-start voisin selon l'écran. */}
      <summary className="grid cursor-pointer list-none grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-3 marker:content-none select-none sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] sm:gap-y-0.5 sm:px-4 [&::-webkit-details-marker]:hidden">
        {/* Heure + sens */}
        <div className="col-start-1 row-start-1 flex w-14 flex-col items-center gap-1 sm:row-end-3">
          <span className="text-base font-semibold tabular-nums leading-none">{format(target, "HH:mm")}</span>
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-semibold",
              isBloque
                ? "bg-yellow-400/15 text-yellow-700 dark:text-yellow-400"
                : isIn && !surPlace
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "bg-red-500/10 text-red-700 dark:text-red-400"
            )}
          >
            {isIn && !surPlace ? <LogIn className="h-3 w-3" /> : <LogOut className="h-3 w-3" />}
            {isIn && !surPlace ? "Arrivée" : "Départ"}
          </span>
        </div>

        {/* Logement (la fiche s'ouvre depuis le détail, pas depuis le résumé : sur téléphone, on
            tape naturellement sur la photo pour déplier la carte, pas pour changer de page) */}
        <span className="col-start-2 row-start-1 sm:row-end-3">
          <VillaVignette photoUrl={r.villaPhotoUrl} numero={r.villaNumero} nom={r.villaNom} type={r.villaType} size="md" />
        </span>

        {/* Texte principal */}
        <div className="col-start-3 row-start-1 min-w-0 space-y-0.5">
          <p className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{r.villaNom ?? "Logement non renseigné"}</span>
            {r.villaType === "appartement" && r.numeroImmeuble ? (
              <span className="shrink-0 text-xs text-muted-foreground">· imm. {r.numeroImmeuble}</span>
            ) : null}
            {isProprietaire ? (
              <Badge variant="outline" className="h-4 shrink-0 px-1.5 text-[10px]">
                Propriétaire
              </Badge>
            ) : null}
            {r.aRelancer ? (
              <Badge variant="destructive" className="h-4 shrink-0 px-1.5 text-[10px]">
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
          {statuts.length > 0 || r.notes || suivreDocuments || montrerAEncaisser ? (
            <p className="col-start-3 col-end-5 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:col-end-4">
              {montrerAEncaisser ? <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} className="max-w-full flex-wrap whitespace-normal sm:hidden" /> : null}
              {/* Fiche police + contrat : un seul compte à rebours jusqu'à la limite J-1 (24 h
                  avant l'arrivée), au lieu de deux mentions "Fiche police" / "Contrat" sans
                  notion d'urgence. */}
              {suivreDocuments ? (
                <EcheanceDocuments checkIn={new Date(r.checkIn)} ficheStatut={r.ficheStatut} contratStatut={r.contratStatut} />
              ) : null}
              {statuts.map((s) => (
                <StatutMini key={s.label} {...s} />
              ))}
              {r.notes ? (
                <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-amber-700 dark:text-amber-400">
                  <Info className="h-3 w-3 shrink-0" />
                  <span className="truncate">{r.notes}</span>
                </span>
              ) : null}
            </p>
          ) : null}

        {/* État / compte à rebours : sous l'heure et la photo sur téléphone, à droite sur PC */}
        <div className="col-start-1 col-end-3 row-start-2 flex items-center gap-2 justify-self-center sm:col-start-4 sm:col-end-5 sm:row-start-1 sm:row-end-3 sm:justify-self-end">
          {/* PC : la somme à encaisser juste avant le compte à rebours. Téléphone : dans la ligne
              d'états (pas la place ici, sous l'heure et la photo). */}
          {montrerAEncaisser ? <AEncaisserChip reservationId={r.id} initial={r.aEncaisser ?? null} className="hidden sm:inline-flex" /> : null}
          {isDone && (surPlace ? r.checkoutValideAt : valideAt) ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CircleCheck className="h-3.5 w-3.5" />
              Fait · {formatUtcTime((surPlace ? r.checkoutValideAt : valideAt)!)}
            </span>
          ) : (
            <Countdown target={target} className="rounded-full" />
          )}
        </div>
        <ChevronDown className="col-start-4 row-start-1 h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180 sm:col-start-5 sm:row-end-3" aria-hidden />
      </summary>

      {/* ---- Détail ---- */}
      <div className="space-y-3 border-t border-border px-3 pb-3 pt-3 sm:px-4">
        {/* Repères : logement, client, dates à gauche ; voyageurs, codes, plateforme à droite ;
            alertes (client connu, cash, note, récap) en dessous. */}
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            {/* 2026-12-04 (Kamel : « minimaliste, économiser le plus d'espace possible ») : une
                seule ligne — dates, fiche du logement, outils. Le nom du logement et du voyageur
                ne sont plus répétés ici : ils sont déjà dans le résumé, juste au-dessus. */}
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span>
                {isIn ? (
                  <>
                    Du {format(new Date(r.checkIn), "d MMM 'à' HH:mm", { locale: fr })} au {format(new Date(r.checkOut), "d MMM 'à' HH:mm", { locale: fr })}
                    {nuits > 0 ? ` · ${nuits} nuit${nuits > 1 ? "s" : ""}` : ""}
                  </>
                ) : (
                  <>Arrivé le {format(new Date(r.checkIn), "d MMM", { locale: fr })} · départ le {format(target, "d MMM 'à' HH:mm", { locale: fr })}</>
                )}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <EditGuestPhoneButton reservationId={r.id} guestPhone={r.guestPhone} />
                <EditNotesButton reservationId={r.id} notes={r.notes} />
              </span>
              {r.villaId ? (
                <Link href={`/villas/${r.villaId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                  Fiche du logement
                </Link>
              ) : null}
              {!isBloque && !isProprietaire ? <CopierLienServices reservationId={r.id} /> : null}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              {r.nbAdultes !== null || r.nbEnfants !== null ? (
                <Badge variant="outline" className="gap-1 text-xs font-medium">
                  <Users className="h-3 w-3" />
                  {r.nbAdultes ?? 0} adulte{(r.nbAdultes ?? 0) > 1 ? "s" : ""}
                  {r.nbEnfants ? ` · ${r.nbEnfants} enfant${r.nbEnfants > 1 ? "s" : ""}` : ""}
                </Badge>
              ) : null}
              {r.codeBoitier ? <CodeBadge icon={KeyRound} title="Code du boîtier à clés" value={r.codeBoitier} /> : null}
              {r.codePorteEntree ? (
                <CodeBadge icon={DoorClosedLocked} title="Code de la poignée tactile de la porte d'entrée" value={r.codePorteEntree} />
              ) : null}
              {r.codeChambreMaster ? <CodeBadge icon={BedDouble} title="Code de la porte de la chambre master" value={r.codeChambreMaster} /> : null}
              {r.lienPlateforme ? <LienPlateforme lien={r.lienPlateforme} /> : null}
            </div>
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
              {r.notes ? (
                <InlineAlert tone="amber" icon={Info}>
                  {r.notes}
                </InlineAlert>
              ) : null}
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
        <div className={cn("grid items-start gap-x-6 gap-y-4", !isProprietaire && "lg:grid-cols-2")}>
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
            <div className={cn("grid gap-2 pt-1", surPlace && "sm:grid-cols-2")}>
              <ValidateCheckinCheckoutButton reservationId={r.id} kind={kind} valideAt={valideAt} validePar={validePar} />
              {surPlace ? <ValidateCheckinCheckoutButton reservationId={r.id} kind="out" valideAt={r.checkoutValideAt} validePar={r.checkoutValidePar} /> : null}
            </div>

            {/* Messages : juste sous la validation, dans la même colonne, parce qu'ils se
                suivent dans le travail (on valide l'arrivée, on envoie le mot de bienvenue) et
                parce qu'un bouton seul sur une barre pleine largeur en bas de carte « ce n'est
                pas top » (Kamel, 2026-12-07). Un départ propriétaire n'a aucun message à
                envoyer : pas de titre dans ce cas. */}
            {isIn || !isProprietaire ? (
              <div className="space-y-2 pt-2">
                <SectionLabel>Messages</SectionLabel>
                <div className="flex flex-wrap items-center gap-1.5">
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
                        <CheckoutMessageButton phone={r.guestPhone} guestName={r.guestName} villaNom={r.villaNom} />
                      ) : null}
                      {r.guestPhone ? <DepartureMessageButton phone={r.guestPhone} guestName={r.guestName} /> : null}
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
                  <FichePoliceStatusChip reservationId={r.id} villaId={r.villaId} ficheId={r.ficheId} ficheStatut={r.ficheStatut} />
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

        {/* Outils d'exception (prolonger, corriger l'heure, supprimer) : un pied de carte fin,
            aligné à droite, et non une barre pleine largeur comme avant — ce sont des actions
            rares, elles n'ont pas à occuper la même place que le travail du jour. */}
        <div className="flex flex-wrap items-center justify-end gap-1 border-t border-border pt-2">
          <ProlongerSejourDialog reservationId={r.id} checkOut={new Date(r.checkOut)} />
          <EditReservationTimeDialog reservationId={r.id} checkIn={new Date(r.checkIn)} checkOut={new Date(r.checkOut)} />
          <ConfirmDeleteButton
            action={deleteReservation.bind(null, r.id)}
            title="Supprimer cette réservation ?"
            description={descriptionSuppression(r)}
          />
        </div>
      </div>
    </details>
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

function CodeBadge({ icon: Icon, title, value }: { icon: LucideIcon; title: string; value: string }) {
  return (
    <Badge variant="outline" className="gap-1 text-xs font-semibold tracking-wide" title={title}>
      <Icon className="h-3 w-3" />
      {value}
    </Badge>
  );
}
