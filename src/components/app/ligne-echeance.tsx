"use client";

import Link from "@/components/app/link";
import { FileSignature, FileText, MessageCircleWarning, PlaneLanding, ShieldCheck, Undo2, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { LISERE_TYPE, PastilleType } from "@/components/app/dashboard-ui";
import { nowInMorocco, formatUtcDayMonthTime } from "@/lib/now";
import { calculerEcheance, dureeCourte, echeanceDocuments } from "@/lib/echeance-documents";

// Ligne « Prochaines échéances » (accueil). Fouad, 2026-10-31 : les premières tuiles (une carte
// par arrivée, gros chiffre, fond rouge entier) faisaient « des gros blocs » sur PC et des bulles
// trop grosses sur téléphone — mais il tient au compteur : « j'aime beaucoup, ça met la pression ».
//
// D'où ce compromis, un seul composant pour les deux écrans :
// - sur PC (sm+) une ligne de ~46 px dans un bloc unique : liseré de type, point d'état, villa et
//   voyageur, badges fiche police / contrat, délai aligné à droite ;
// - sur téléphone une petite bulle de ~10 rem de large (deux visibles), même contenu condensé,
//   dans la bande qui défile au doigt (echeances-arrivees.tsx).
// - le chrono ne tourne à la seconde que là où la pression sert : retard, voyageur arrivé sans
//   papiers, ou limite J-1 dans moins de 24 h (SEUIL_CHRONO_MS). Au-delà, un simple « 4 j ».
// - le rouge ne remplit plus la carte : seulement le point et le délai.
// - liseré gauche = type de logement (bordeaux = villa, vert d'eau = appartement), indépendant de
//   l'urgence pour ne jamais se battre avec le rouge (Fouad : « un petit code couleur pour les
//   villas et les appartements »).
//
// 2026-12-04, Kamel (passe design/ergonomie) : sur un écran de portable ou une fenêtre réduite
// (sidebar ouverte, ~750 px de contenu), la grille à 7 colonnes tronquait tout — « Villa Wi… »,
// « Hannah Mah… », « arrivée 08/12 1… ». Trois gabarits désormais, un seul composant :
// - téléphone (< sm) : la bulle inchangée ;
// - PC étroit (sm → xl) : deux lignes par arrivée — « Villa · Voyageur » puis « type · arrivée »
//   et les trois pastilles — le délai à droite ;
// - PC large (xl+) : la grille à 8 colonnes alignées (point, villa, voyageur, fiche, contrat, caution, WhatsApp, délai).
// Et les pastilles distinguent enfin « à faire » (contour, texte net) de « sans objet » (grisé, sans
// contour) : avant, « Fiche à envoyer » et « Sans caution » avaient exactement le même aspect.
//
// 2026-12-20, Kamel, deux captures du téléphone. D'abord : « ça prend trop de place, c'est mal fait,
// il y a trop d'espace vide » (les bulles faisaient cinq à sept lignes). Puis, devant les bulles
// resserrées dans leur bande à faire défiler : « c'est pas cohérent car ça dépasse, moi j'aime quand
// tout est propre et que rien ne dépasse » — la quatrième bulle était coupée par le bord de l'écran.
// Il n'y a donc plus de bulles : sur téléphone aussi, ce sont des lignes dans un bloc, exactement
// comme « Espace voyageur » juste dessous (nom en gras, le second nom en gris, l'heure à droite,
// les icônes sur la deuxième ligne). Tout tient dans la largeur de l'écran, rien ne défile de côté.
// Mode retrait (liste-echeances.tsx) : la ligne n'ouvre plus la réservation, un toucher la retire
// de la liste ou l'y remet.
//
// Client pour le tic ; suppressHydrationWarning parce que la seconde diffère entre serveur et navigateur.

// Devise de la caution : euros par défaut, dirhams quand la réservation est saisie en MAD / DH.
function symboleDevise(devise: string | null | undefined): string {
  const d = (devise ?? "EUR").trim().toUpperCase();
  return d === "MAD" || d === "DH" || d === "DHS" ? "MAD" : "€";
}

export const SEUIL_CHRONO_MS = 24 * 60 * 60 * 1000;

// Villa ou appartement : pastille + liseré, code commun à tout l'accueil (dashboard-ui.tsx).
const LISERE = LISERE_TYPE;

const TEXTE = {
  neutre: "text-muted-foreground",
  attente: "font-semibold text-amber-700 dark:text-amber-400",
  urgent: "font-semibold text-red-600 dark:text-red-400",
  ok: "text-emerald-700 dark:text-emerald-400",
} as const;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// Chrono à la seconde : « 03:12:45 », ou « 1 j 19:46:00 » au-delà d'un jour (le cas « J-1 dans
// moins de 24 h » n'y arrive pas, mais un retard peut durer plus d'un jour).
function chrono(ms: number): string {
  const total = Math.floor(Math.abs(ms) / 1000);
  const j = Math.floor(total / 86_400);
  const h = Math.floor((total % 86_400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return j > 0 ? `${j} j ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export type LigneEcheanceProps = {
  reservationId: string;
  villaNom: string;
  villaType: "villa" | "appartement" | null;
  guestName: string;
  checkIn: Date;
  ficheStatut: "complete" | "en_attente" | null;
  contratStatut: "signe" | "en_attente" | null;
  progressionFiche: string | null;
  nomsRecus?: string[];
  ficheId: string | null;
  ficheEnvoyee: boolean;
  numeroManquant?: boolean;
  // Faux pour un séjour Famille : le contrat n'est pas demandé.
  contratRequis?: boolean;
  cautionStatut?: "recue" | "a_recevoir" | "aucune";
  cautionMontant?: number | null;
  cautionDevise?: string | null;
};

export function LigneEcheance({
  reservationId,
  villaNom,
  villaType,
  guestName,
  checkIn,
  ficheStatut,
  contratStatut,
  progressionFiche,
  nomsRecus = [],
  ficheEnvoyee,
  numeroManquant = false,
  contratRequis = true,
  cautionStatut = "aucune",
  cautionMontant = null,
  cautionDevise = null,
  masquee = false,
  retrait = null,
  onRetrait,
}: LigneEcheanceProps & { masquee?: boolean; retrait?: "retirer" | "remettre" | null; onRetrait?: () => void }) {
  const [now, setNow] = useState(() => nowInMorocco());
  const limite = echeanceDocuments(checkIn);
  const reste = limite.getTime() - now.getTime();
  const e = calculerEcheance({ checkIn, ficheStatut, contratStatut, cautionStatut }, now);
  // Rouge dès que le compteur passe sous 24 h, tant que les documents ne sont pas prêts (Kamel, 2026-11-01).
  const tone = e.etat !== "ok" && reste <= SEUIL_CHRONO_MS ? "urgent" : e.tone;
  const enDirect = e.etat !== "ok" && (tone === "urgent" || reste <= SEUIL_CHRONO_MS);

  // Tic à la seconde seulement quand le chrono est visible, sinon à la minute (Vercel Hobby :
  // on garde le navigateur tranquille).
  useEffect(() => {
    const interval = setInterval(() => setNow(nowInMorocco()), enDirect ? 1000 : 60_000);
    return () => clearInterval(interval);
  }, [enDirect]);

  let titre: string;
  let valeur: string;
  if (e.etat === "ok") {
    titre = "documents prêts";
    valeur = "✓";
  } else if (e.etat === "arrive") {
    titre = "arrivé sans papiers";
    valeur = `+${chrono(now.getTime() - checkIn.getTime())}`;
  } else if (e.etat === "retard") {
    titre = "de retard sur J-1";
    valeur = `+${chrono(reste)}`;
  } else if (enDirect) {
    titre = "avant la limite J-1";
    valeur = chrono(reste);
  } else {
    titre = `limite ${formatUtcDayMonthTime(limite)}`;
    valeur = dureeCourte(reste);
  }

  const ficheOk = ficheStatut === "complete";
  const contratOk = contratStatut === "signe";
  // Fiche police : « Envoyée » dès que le message d'arrivée (avec le lien) est parti, pour savoir
  // d'un coup d'œil si le voyageur l'a reçue avant même qu'il commence à la remplir (Kamel,
  // 2026-11-01). Dès qu'un passeport est reçu, c'est la progression qui parle.
  const passeportsRecus = progressionFiche ? !progressionFiche.startsWith("0/") && !progressionFiche.startsWith("0 ") : false;
  const attendus = progressionFiche?.includes("/") ? progressionFiche.split(" ")[0] : null;
  const ficheEnAttenteEnvoyee = !ficheOk && ficheEnvoyee && !passeportsRecus;
  const ficheTexte = ficheOk
    ? "Fiche police ✓"
    : passeportsRecus
      ? progressionFiche!.includes("/")
        ? `Passeports ${attendus}`
        : progressionFiche!
      : ficheEnvoyee
        ? attendus
          ? `Envoyée · ${attendus}`
          : "Fiche envoyée"
        : "Fiche à envoyer";
  const contratTexte = !contratRequis ? "Sans contrat" : contratOk ? "Contrat ✓" : contratStatut ? "Contrat à signer" : "Contrat";
  const cautionTexte =
    cautionStatut === "recue"
      ? "Caution ✓"
      : cautionStatut === "a_recevoir"
        ? `Caution${cautionMontant ? ` ${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(cautionMontant)} ${symboleDevise(cautionDevise)}` : ""}`
        : "Sans caution";
  const lisere = LISERE[villaType ?? "inconnu"];

  const ficheEtat: EtatBadge = ficheOk ? "ok" : passeportsRecus ? "partiel" : ficheEnAttenteEnvoyee ? "envoye" : tone === "urgent" ? "urgent" : "afaire";
  const contratEtat: EtatBadge = !contratRequis ? "na" : contratOk ? "ok" : tone === "urgent" ? "urgent" : "afaire";
  const cautionEtat: EtatBadge = cautionStatut === "recue" ? "ok" : cautionStatut === "a_recevoir" ? "afaire" : "na";
  // Plus de mot « Villa » / « Appartement » sous le nom (Kamel, 2026-12-04 : « c'est bon, on a
  // compris ») : la couleur du liseré le dit déjà.
  // Kamel, 2026-12-10 : « que des icônes, on a compris le fonctionnement » : fiche police, contrat,
  // caution et WhatsApp manquant ne s'écrivent plus. La couleur dit l'état, le texte reste dans
  // l'infobulle et pour les lecteurs d'écran ; seuls les chiffres utiles (passeports 2/4, montant
  // de la caution) restent à côté de l'icône.
  const badges = (
    <>
      <span className="flex min-w-0">
        <Badge etat={ficheEtat} Icone={FileText} label={ficheTexte} court={ficheOk ? null : passeportsRecus ? attendus : ficheEnvoyee ? attendus : null} />
      </span>
      <span className="flex min-w-0">
        <Badge etat={contratEtat} Icone={FileSignature} label={contratTexte} court={null} />
      </span>
      <span className="flex min-w-0">
        <Badge etat={cautionEtat} Icone={ShieldCheck} label={cautionTexte} court={cautionStatut === "a_recevoir" && cautionMontant ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(cautionMontant)} ${symboleDevise(cautionDevise)}` : null} />
      </span>
      {numeroManquant ? (
        <span className="flex min-w-0" title="Numéro WhatsApp à ajouter">
          <MessageCircleWarning className="h-4 w-4 text-red-600 dark:text-red-400" aria-label="Numéro WhatsApp à ajouter" />
        </span>
      ) : (
        // Colonne vide : sur PC large le délai doit rester dans sa colonne, WhatsApp ou non.
        <span className="hidden xl:block" aria-hidden />
      )}
    </>
  );
  const delai = (
    <>
      <span className={cn("block text-[0.78125rem] leading-tight tabular-nums", TEXTE[tone])} suppressHydrationWarning>
        {valeur}
      </span>
      <span className="block text-[0.65625rem] leading-tight text-muted-foreground">{titre}</span>
    </>
  );

  const classes = cn(
    // Une ligne de grille dans le bloc, séparée de la suivante par un filet, le liseré à gauche
    // (rose poudré = villa, bleu ciel = appartement, pastels depuis le 20 déc. 2026).
    // Colonnes fixes ou en fr sur PC, jamais « auto » : chaque ligne est sa propre grille, et une
    // colonne auto prenait une largeur différente selon le texte, donc rien n'était aligné d'une
    // ligne à l'autre (Fouad, 2026-10-31 : « tout doit être droit, bien propre et aligné »). Les
    // badges ont chacun leur colonne de largeur fixe, calés à gauche.
    // Téléphone : point, texte, délai (calé à droite, donc aligné d'une ligne à l'autre) ;
    // PC étroit (sm → xl) : 3 colonnes, deux lignes de texte ; PC large (xl+) : les 8 colonnes.
    // 2026-12-21 (Kamel : « quand il y a Amal cosy avec l'icône immeuble, en bas il y a un espace
    // blanc, on perd beaucoup de place ») : sous xl, plus de colonne réservée à la pastille — elle
    // se met devant le nom, sur sa ligne, et les lignes suivantes repartent du bord gauche.
    "relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 border-b border-l-[3px] border-b-border px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-muted/40 active:bg-muted/60",
    "sm:grid-cols-[minmax(0,1fr)_7rem] sm:gap-x-3 sm:py-2",
    "xl:min-h-[46px] xl:grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1.3fr)_4.5rem_3rem_5.5rem_2rem_8rem] xl:py-0",
    lisere,
    // Mode retrait : la place de la croix à droite ; une arrivée déjà retirée est grisée.
    retrait && "pr-11",
    retrait === "remettre" && "opacity-55",
    // En dernier : tailwind-merge garde la dernière classe `display`, donc placé avant « grid »
    // le masquage était silencieusement écarté et toutes les lignes s'affichaient.
    masquee && "hidden"
  );

  // Pastille du type, avec le point d'urgence à son coin. Dans sa colonne sur PC large ; devant le
  // nom, plus petite, en dessous.
  const pastille = (taille: string) => (
    <span className="relative shrink-0">
      <PastilleType type={villaType} className={taille} />
      {tone === "urgent" || tone === "attente" ? (
        <span className={cn("absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-card", tone === "urgent" ? "bg-red-500 motion-safe:animate-pulse" : "bg-amber-500")} aria-hidden />
      ) : null}
    </span>
  );
  const pastilleEnLigne = pastille("h-5 w-5 rounded-md [&>svg]:h-3 [&>svg]:w-3");

  const contenu = (
    <>
      {/* Villa ou appartement, d'un coup d'œil ; quand ça presse, un point rouge (ou ambre) vient
          se poser au coin de la pastille. */}
      <span className="hidden xl:block">{pastille("")}</span>

      {/* ---- Téléphone : deux lignes, même gabarit qu'« Espace voyageur » ---- */}
      <span className="contents sm:hidden">
        <span className="min-w-0 space-y-1.5">
          <span className="flex min-w-0 items-center gap-x-2">
            {pastilleEnLigne}
            <span className="max-w-[58%] shrink-0 truncate text-[0.875rem] font-semibold leading-tight">{villaNom}</span>
            <span className="min-w-0 truncate text-[0.8125rem] leading-tight text-muted-foreground">{guestName}</span>
          </span>
          <span className="flex min-w-0 items-center gap-x-3 overflow-hidden">{badges}</span>
        </span>
        {/* À droite : le délai, puis le jour et l'heure d'arrivée, jamais coupés (Kamel, 2026-12-04 :
            « on ne voit pas 15 heures quand le nom est trop grand »). */}
        <span className="space-y-1.5 text-right">
          <span className={cn("block text-[0.8125rem] leading-tight tabular-nums", TEXTE[tone])} suppressHydrationWarning>
            {valeur}
          </span>
          <span className="flex items-center justify-end gap-1 whitespace-nowrap text-[0.6875rem] leading-tight tabular-nums text-muted-foreground" title="Arrivée">
            <PlaneLanding className="h-3 w-3" aria-label="Arrivée" />
            {formatUtcDayMonthTime(checkIn)}
          </span>
        </span>
      </span>

      {/* ---- PC étroit (sm → xl) : deux lignes, rien de tronqué ---- */}
      <span className="hidden sm:contents xl:hidden">
        <span className="min-w-0 space-y-1">
          <span className="flex min-w-0 items-center gap-x-2">
            {pastilleEnLigne}
            <span className="min-w-0 truncate text-[0.8125rem] font-semibold leading-tight">{villaNom}</span>
            <span className="min-w-0 truncate text-[0.8125rem] leading-tight text-foreground">{guestName}</span>
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="whitespace-nowrap text-[0.6875rem] leading-tight text-muted-foreground">
              arrivée {formatUtcDayMonthTime(checkIn)}
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-1">{badges}</span>
          </span>
        </span>
        <span className="text-right">{delai}</span>
      </span>

      {/* ---- PC large (xl+) : une ligne, colonnes alignées ---- */}
      <span className="hidden xl:contents">
        <span className="min-w-0">
          <span className="block truncate text-[0.8125rem] font-semibold leading-tight">{villaNom}</span>
        </span>
        {/* Nom, et l'arrivée dessous, comme le type sous le nom de la villa : même structure. */}
        <span className="min-w-0">
          <span className="block truncate text-[0.8125rem] leading-tight text-foreground">{guestName}</span>
          <span className="block truncate text-[0.6875rem] leading-tight text-muted-foreground">arrivée {formatUtcDayMonthTime(checkIn)}</span>
        </span>
        {/* Chaque pastille dans sa colonne de largeur fixe (voir le commentaire de la grille). */}
        <span className="contents">{badges}</span>
        {/* Délai aligné à droite, libellé dessous. */}
        <span className="text-right">{delai}</span>
      </span>

      {/* Qui a déjà scanné : les autres sont ceux à relancer. Sur téléphone, une ligne coupée
          proprement ; sur PC, en entier. */}
      {nomsRecus.length > 0 ? (
        <span className="col-start-1 col-end-[-1] xl:col-start-2 truncate text-[0.6875rem] leading-tight text-muted-foreground max-sm:mt-1.5 sm:overflow-visible sm:whitespace-normal sm:leading-snug">
          Ont scanné : <span className="text-foreground">{nomsRecus.join(", ")}</span>
        </span>
      ) : null}

      {/* Mode retrait : la croix (ou la flèche « remettre ») en bout de ligne. */}
      {retrait ? (
        <span
          className={cn(
            "absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full",
            retrait === "retirer" ? "bg-muted text-foreground" : "border border-dashed border-border text-muted-foreground"
          )}
          aria-hidden
        >
          {retrait === "retirer" ? <X className="h-3 w-3" strokeWidth={2.5} /> : <Undo2 className="h-3 w-3" strokeWidth={2.5} />}
        </span>
      ) : null}
    </>
  );

  if (retrait) {
    return (
      <button
        type="button"
        onClick={onRetrait}
        className={classes}
        title={retrait === "retirer" ? "Retirer de la liste" : "Remettre dans la liste"}
        aria-label={`${retrait === "retirer" ? "Retirer de la liste" : "Remettre dans la liste"} : ${villaNom}, ${guestName}`}
      >
        {contenu}
      </button>
    );
  }
  return (
    <Link href={`/reservations/${reservationId}`} title={e.detail} className={classes}>
      {contenu}
    </Link>
  );
}

// 2026-12-04 (Kamel : « les petites bulles "Fiche à envoyer", etc. — on peut trouver autre chose
// comme design ») : plus de bulles à contour. Chaque état est un point de couleur suivi de son
// texte, sans cadre — trois états tiennent sur une ligne de téléphone et la carte respire.
// Point creux = à faire ; vert = fait ; ambre = en cours (passeports) ; bleu = lien envoyé ;
// rouge = à faire sous 24 h ; « sans objet » : pas de point, texte gris.
type EtatBadge = "ok" | "partiel" | "envoye" | "urgent" | "afaire" | "na";

const TEXTE_ETAT: Record<EtatBadge, string> = {
  ok: "text-muted-foreground",
  partiel: "text-foreground",
  envoye: "text-foreground",
  urgent: "font-medium text-red-600 dark:text-red-400",
  afaire: "text-foreground",
  na: "text-muted-foreground/60",
};

const COULEUR_ICONE: Record<EtatBadge, string> = {
  ok: "text-emerald-600 dark:text-emerald-400",
  partiel: "text-amber-600 dark:text-amber-400",
  envoye: "text-sky-600 dark:text-sky-400",
  urgent: "text-red-600 dark:text-red-400",
  afaire: "text-foreground",
  na: "text-muted-foreground/40",
};

// Icône seule, colorée selon l'état ; un trait « à faire » en pointillé n'existe pas : on distingue
// « à faire » (icône noire) de « fait » (verte) et « sans objet » (grisée). Pas de texte, sauf le
// court complément utile (« 2/4 », « 250 € »).
function Badge({ etat, Icone, label, court }: { etat: EtatBadge; Icone: LucideIcon; label: string; court: string | null }) {
  return (
    <span className={cn("inline-flex min-w-0 max-w-full items-center gap-1 text-[0.6875rem] leading-4 tabular-nums sm:text-xs", TEXTE_ETAT[etat])} title={label}>
      <Icone className={cn("h-4 w-4 shrink-0", COULEUR_ICONE[etat])} aria-hidden />
      <span className="sr-only">{label}</span>
      {court ? <span className="truncate">{court}</span> : null}
    </span>
  );
}
