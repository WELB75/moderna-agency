"use client";

import { useEffect, useState, useTransition } from "react";
import {
  Plane,
  BedDouble,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Copy,
  DoorOpen,
  DoorClosed,
  Building2,
  FileSignature,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Sparkles,
  Wifi,
  Globe,
} from "lucide-react";
import { CarteVoyageur } from "@/components/app/carte-voyageur";
import { definirHeuresVoyageur, demarrerPaiementExtras } from "@/lib/actions/services-voyageur";
import { LANGUES_ENVOI } from "@/lib/langues-envoi";
import { Prix } from "@/components/app/prix";
import { eurDepuisMad, SERVICE_PAR_CLE } from "@/lib/services-catalogue";
import type { ExtraVoyageur } from "@/lib/extras-voyageur";
import { estLangue, LOCALE, tr, type Langue } from "@/lib/sejour/langue";
import { ESPACE_DE, ESPACE_ES, ESPACE_IT, ESPACE_PT } from "@/lib/sejour/textes-espace";
import { pourLogement, texteAppartement } from "@/lib/texte-logement";
import { toWhatsAppUrl } from "@/lib/phone";
import { cibleDuLien, suivre } from "@/lib/sejour/suivi";
import { cn } from "@/lib/utils";
import { copierTexte } from "@/lib/copier";
import { AssistantSejour } from "@/components/app/espace-voyageur-assistant";
import { BandeauFiche, CartePromo, FormulaireCoordonnees, PropositionsVoyageur, type CoordonneesDonnees, type PropositionAffichee } from "@/components/app/espace-voyageur-profil";

// Espace voyageur unifié (2026-12-05) — une seule adresse /sejour/[id] pour tout le séjour, sur le
// modèle de la Guest Page SuperHote : réservation, arrivée (adresse, codes d'accès et WiFi affichés
// à partir de la veille), extras à commander et payer, documents (fiche police, conditions de
// séjour, caution), contact. Pas de compte : l'UUID aléatoire de la réservation fait office de clé,
// comme avant. Les codes ne sont jamais envoyés au navigateur avant l'heure d'affichage (filtrés
// côté serveur, voir app/sejour/[id]/page.tsx).

export type { Langue };
export type Onglet = "sejour" | "arrivee" | "extras" | "documents" | "contact";
type StatutDoc = "fait" | "a_faire" | "en_cours";

export type DonneesEspaceVoyageur = {
  reservationId: string;
  prenom: string;
  villaNom: string;
  villaType: "villa" | "appartement";
  villaPhotoUrl: string | null;
  arrivee: string; // AAAA-MM-JJ
  depart: string;
  nbNuits: number;
  heureArrivee: string; // HH:MM, heure du Maroc
  heureDepart: string;
  nbVoyageurs: number;
  personnesParDefaut: number;
  cuisiniereIncluse: boolean;
  petitDejOffert: boolean;
  typeVillaCuisine: "plain-pied" | "r+1" | null;
  domaine: { nom: string | null; adresse: string | null; mapsUrl: string | null; wazeUrl: string | null } | null;
  guideUrl: string | null;
  // Caution non validée : adresse, codes et guide ne sont pas envoyés (voir lib/caution/acces.ts).
  verrouCaution: { lien: string | null; montant: string | null } | null;
  // Codes présents côté serveur ? (pour dire au voyageur qu'ils apparaîtront), et valeurs si l'heure
  // d'affichage est passée (sinon null).
  acces: { visibleDes: string; visible: boolean; immeuble: string | null; appartement: string | null; aDesCodes: boolean; wifi: string | null; boitier: string | null; porte: string | null; chambre: string | null };
  documents: {
    fiche: { lien: string; statut: StatutDoc; recus: number; attendus: number | null; prenoms: string[] } | null;
    contrat: { lien: string; statut: StatutDoc } | null;
    caution: { lien: string; statut: StatutDoc; montant: string | null } | null;
  };
  extras: {
    catalogue: ExtraVoyageur[];
    demandes: { id: string; serviceKey: string; jour: string; heure: string; nbPersonnes: number; statut: "demandee" | "confirmee" | "refusee" | "terminee" }[];
    aPayer: { id: string; serviceLabel: string; jour: string; montantMad: number }[];
    payees: { id: string; serviceLabel: string; jour: string; montantMad: number }[];
    retourPaiement: "ok" | "annule" | null;
  };
  contact: { whatsapp: string; telephone: string; nom: string; role: string };
  ongletInitial: Onglet;
  proposerBagagesDepart: boolean;
  // Coordonnées données par le voyageur (null = pas encore : l'espace reste bloqué sur le
  // formulaire, WhatsApp obligatoire) et propositions faites avec leur réponse.
  // Vrai quand la réservation de test vient d'être remise à zéro (lien ?reset=1).
  reinitialise: boolean;
  piscineAnimee: boolean;
  piscineTemperature: { valeur: number; releveeLe: string } | null;
  coordonnees: CoordonneesDonnees | null;
  codePromo: { code: string; pourcentage: number; expireAt: string } | null;
  propositions: PropositionAffichee[];
};

const T = {
  fr: {
    onglets: { sejour: "Séjour", arrivee: "Arrivée", extras: "Extras", documents: "Documents", contact: "Contact" } as Record<Onglet, string>,
    bonjour: (p: string) => (p ? `Bonjour ${p}` : "Bonjour"),
    votreSejour: "Votre séjour",
    arrivee: "Arrivée",
    depart: "Départ",
    des: "à partir de 15h00",
    avant: "avant 11h00",
    vosHoraires: "Vos horaires",
    vosHorairesTexte: "Dites-nous quand vous arrivez et quand vous partez : check-in à partir de 15h00, check-out jusqu'à 11h00.",
    heureArrivee: "Heure d'arrivée",
    heureDepart: "Heure de départ",
    enregistrer: "Enregistrer",
    horairesOk: "Merci, vos horaires sont notés. Notre équipe vous contactera pour organiser l'arrivée.",
    volTard: "Votre vol est plus tard ?",
    volTardTexte: "Nous prenons vos bagages à la villa et les gardons à 2 minutes de l'aéroport. Profitez de votre dernier jour les mains libres.",
    volTardBtn: "Voir l'option départ",
    avant15: "Vous arrivez avant 15h ?",
    avant15Texte: "Nous récupérons vos bagages à l'aéroport (jamais votre chauffeur, pour éviter tout vol ou perte) et les livrons à la villa ou les gardons dans un bureau sécurisé. Vous recevez une photo à leur arrivée.",
    avant15Btn: "Voir l'option bagages",
    nuits: (n: number) => `${n} nuit${n > 1 ? "s" : ""}`,
    voyageurs: (n: number) => `${n} voyageur${n > 1 ? "s" : ""}`,
    aFaireAvant: "À faire avant votre arrivée",
    vosCodes: "Vos codes d'accès",
    vosCodesTexte: "Tout ce qu'il faut pour entrer et vous connecter.",
    accesTitre: "Vos accès sont en attente", accesTexte: "L'adresse, la localisation, les codes d'accès et le WiFi s'affichent ici dès que votre caution est validée. Simple empreinte bancaire, rien n'est débité.", accesSansLien: "L'adresse, la localisation, les codes d'accès et le WiFi s'affichent ici dès que votre caution est validée. Écrivez-nous.", accesBouton: "Valider ma caution",
    codesBientot: (d: string) => `Vos codes d'accès et WiFi apparaîtront ici le ${d}.`,
    toutEstPret: "Tout est prêt pour votre arrivée.",
    ficheTitre: "Fiche police",
    dejaScanne: "Déjà enregistrés :",
    ficheTexte: "Obligatoire au Maroc pour chaque adulte : passeport et signature, 2 minutes par personne.",
    contratTitre: "Conditions de séjour",
    contratTexte: "À lire et signer en ligne.",
    cautionTitre: "Caution",
    cautionTexte: "Simple empreinte bancaire, rien n'est débité.",
    fait: "Fait",
    aFaire: "À faire",
    enCours: "En cours",
    ouvrir: "Ouvrir",
    adresse: "Adresse",
    itineraire: "Itinéraire",
    codes: "Codes d'accès et WiFi",
    codesDes: (d: string) => `Affichés ici à partir du ${d}.`,
    codesApres: "Vos codes d'accès vous seront communiqués par message avant votre arrivée.",
    wifi: "WiFi",
    boitier: "Boîte à clés",
    porte: "Porte d'entrée",
    chambre: "Chambre master",
    wifiReseau: "Réseau WiFi",
    wifiMdp: "Mot de passe WiFi",
    copier: "Copier",
    copie: "Copié",
    guide: "Guide de bienvenue",
    guideTexte: "Équipements, consignes et instructions d'arrivée en images.",
    horaires: "Horaires",
    horairesTexte: "Check-in à partir de 15h00, check-out avant 11h00. Une arrivée tardive ? Prévenez-nous.",
    aRegler: "À régler",
    aReglerTexte: "Prestations confirmées par notre équipe. Paiement sécurisé par Stripe.",
    payer: "Payer en ligne",
    paiementEnCours: "Redirection…",
    paye: "Réglé",
    merciPaiement: "Merci, votre paiement a bien été reçu.",
    paiementAnnule: "Paiement annulé. Vous pouvez réessayer quand vous voulez.",
    dejaPayees: "Déjà réglées",
    documentsTitre: "Vos documents",
    documentsTexte: "Tout ce qui est signé reste accessible ici pendant votre séjour.",
    numeroAgence: "Numéro de l'agence",
    contactTitre: "Nous joindre",
    contactTexte: "Notre équipe répond sur WhatsApp, 7 jours sur 7.",
    ecrireWhatsapp: "Écrire sur WhatsApp",
    appeler: "Appeler sur WhatsApp",
    appelerTexte: "Gratuit — ouvre la conversation, puis appuyez sur l'icône téléphone.",
    messageAppel: (v: string) => `Bonjour, je suis en séjour à ${v}, je souhaite vous appeler sur WhatsApp.`,
    messageWhatsapp: (v: string) => `Bonjour, je suis en séjour à ${v}.`,
    urgence: "Appels et messages uniquement via WhatsApp, 7 jours sur 7.",
    equivalent: "≈",
  },
  en: {
    onglets: { sejour: "Stay", arrivee: "Arrival", extras: "Extras", documents: "Documents", contact: "Contact" } as Record<Onglet, string>,
    bonjour: (p: string) => (p ? `Hello ${p}` : "Hello"),
    votreSejour: "Your stay",
    arrivee: "Check-in",
    depart: "Check-out",
    des: "from 3:00 pm",
    avant: "before 11:00 am",
    vosHoraires: "Your times",
    vosHorairesTexte: "Tell us when you arrive and when you leave: check-in from 3:00 pm, check-out by 11:00 am.",
    heureArrivee: "Arrival time",
    heureDepart: "Departure time",
    enregistrer: "Save",
    horairesOk: "Thank you, your times are noted. Our team will contact you to organise your arrival.",
    volTard: "Flying later in the day?",
    volTardTexte: "We collect your luggage at the villa and keep it 2 minutes from the airport. Enjoy your last day hands-free.",
    volTardBtn: "See the departure option",
    avant15: "Arriving before 3 pm?",
    avant15Texte: "We collect your luggage at the airport (never your own driver, to avoid theft or loss) and either deliver it to the villa or keep it in a secure office. You get a photo when it arrives.",
    avant15Btn: "See the luggage option",
    nuits: (n: number) => `${n} night${n > 1 ? "s" : ""}`,
    voyageurs: (n: number) => `${n} guest${n > 1 ? "s" : ""}`,
    aFaireAvant: "Before you arrive",
    vosCodes: "Your access codes",
    vosCodesTexte: "Everything you need to get in and get online.",
    accesTitre: "Your access details are on hold", accesTexte: "The address, location, access codes and WiFi appear here as soon as your security deposit is validated. A simple card hold, nothing is charged.", accesSansLien: "The address, location, access codes and WiFi appear here as soon as your security deposit is validated. Message us.", accesBouton: "Validate my deposit",
    codesBientot: (d: string) => `Your access and WiFi codes will appear here on ${d}.`,
    toutEstPret: "Everything is ready for your arrival.",
    ficheTitre: "Police form",
    dejaScanne: "Already registered:",
    ficheTexte: "Required in Morocco for each adult: passport and signature, 2 minutes per person.",
    contratTitre: "Stay conditions",
    contratTexte: "To read and sign online.",
    cautionTitre: "Security deposit",
    cautionTexte: "A simple card hold, nothing is charged.",
    fait: "Done",
    aFaire: "To do",
    enCours: "In progress",
    ouvrir: "Open",
    adresse: "Address",
    itineraire: "Directions",
    codes: "Access codes & WiFi",
    codesDes: (d: string) => `Shown here from ${d}.`,
    codesApres: "Your access codes will be sent to you by message before your arrival.",
    wifi: "WiFi",
    boitier: "Key box",
    porte: "Front door",
    chambre: "Master bedroom",
    wifiReseau: "WiFi network",
    wifiMdp: "WiFi password",
    copier: "Copy",
    copie: "Copied",
    guide: "Welcome guide",
    guideTexte: "Amenities, house rules and arrival instructions in pictures.",
    horaires: "Hours",
    horairesTexte: "Check-in from 3:00 pm, check-out before 11:00 am. Arriving late? Let us know.",
    aRegler: "To pay",
    aReglerTexte: "Services confirmed by our team. Secure payment by Stripe.",
    payer: "Pay online",
    paiementEnCours: "Redirecting…",
    paye: "Paid",
    merciPaiement: "Thank you, your payment has been received.",
    paiementAnnule: "Payment cancelled. You can try again whenever you like.",
    dejaPayees: "Already paid",
    documentsTitre: "Your documents",
    documentsTexte: "Everything you sign stays available here during your stay.",
    numeroAgence: "Agency number",
    contactTitre: "Get in touch",
    contactTexte: "Our team answers on WhatsApp, 7 days a week.",
    ecrireWhatsapp: "Write on WhatsApp",
    appeler: "Call on WhatsApp",
    appelerTexte: "Free — opens the chat, then tap the phone icon.",
    messageAppel: (v: string) => `Hello, I am staying at ${v}, I would like to call you on WhatsApp.`,
    messageWhatsapp: (v: string) => `Hello, I am staying at ${v}.`,
    urgence: "Calls and messages on WhatsApp only, 7 days a week.",
    equivalent: "≈",
  },
  es: ESPACE_ES,
  de: ESPACE_DE,
  it: ESPACE_IT,
  pt: ESPACE_PT,
};

const ONGLETS: Onglet[] = ["sejour", "arrivee", "extras", "documents", "contact"];
const ICONES: Record<Onglet, typeof BedDouble> = { sejour: BedDouble, arrivee: MapPin, extras: Sparkles, documents: FileSignature, contact: MessageCircle };

// Le libellé enregistré avec une demande est en français : on le retraduit pour le voyageur.
function nomService(libelle: string, langue: Langue, appartement: boolean): string {
  const service = [...SERVICE_PAR_CLE.values()].find((s) => s.fr === libelle);
  const nom = service ? tr(service, langue) : libelle;
  return appartement ? texteAppartement(nom, langue) : nom;
}

function fmtJour(iso: string, langue: Langue, long = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString(LOCALE[langue], { weekday: long ? "long" : "short", day: "numeric", month: long ? "long" : "short", timeZone: "UTC" });
}

function fmtDateHeure(iso: string, langue: Langue): string {
  const d = new Date(iso);
  return d.toLocaleString(LOCALE[langue], { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

function fmtNb(n: number): string {
  return n.toLocaleString("fr-FR").replace(/ /g, " ");
}

export function EspaceVoyageur({ donnees }: { donnees: DonneesEspaceVoyageur }) {
  const [langue, setLangue] = useState<Langue>("en");
  const [onglet, setOnglet] = useState<Onglet>(donnees.ongletInitial);
  const [coordEnregistrees, setCoordEnregistrees] = useState(Boolean(donnees.coordonnees && (donnees.coordonnees.email || donnees.acces.visible)));
  // Assistant « Préparez votre séjour » : s'ouvre tout seul tant qu'il reste des questions sans
  // réponse, sauf si le voyageur l'a repoussé pendant cette visite.
  const aDesQuestions = donnees.propositions.some((p) => p.reponse === null) || (donnees.documents.fiche != null && donnees.documents.fiche.statut !== "fait");
  const [assistantOuvert, setAssistantOuvert] = useState(false);
  useEffect(() => {
    if (donnees.reinitialise) {
      // Test remis à zéro : on oublie « plus tard » et on retire ?reset=1 pour que les
      // rechargements suivants (après chaque étape) ne remettent pas tout à zéro.
      try {
        sessionStorage.removeItem(`assistant-ferme-${donnees.reservationId}`);
        const u = new URL(window.location.href);
        u.searchParams.delete("reset");
        window.history.replaceState(null, "", u.toString());
      } catch {}
    }
    if (!aDesQuestions || !donnees.coordonnees) return;
    try {
      if (sessionStorage.getItem(`assistant-ferme-${donnees.reservationId}`)) return;
    } catch {}
    setAssistantOuvert(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const t = pourLogement(T[langue], donnees.villaType === "appartement", langue);

  // Même clé que ServicesVoyageur, pour que la langue soit la même partout.
  useEffect(() => {
    try {
      const memo = localStorage.getItem("sejour-langue");
      if (estLangue(memo)) {
        setLangue(memo);
        return;
      }
    } catch {}
    const navigateur = navigator.language?.slice(0, 2).toLowerCase();
    setLangue(estLangue(navigateur) ? navigateur : "en");
  }, []);

  // Statistiques d'usage : quel onglet le voyageur regarde (voir lib/sejour-evenements.ts).
  useEffect(() => {
    suivre(donnees.reservationId, "onglet", onglet, langue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onglet, donnees.reservationId]);

  function changerLangue(l: Langue) {
    suivre(donnees.reservationId, "langue", l, l);
    setLangue(l);
    try {
      localStorage.setItem("sejour-langue", l);
    } catch {}
  }

  function changerOnglet(o: Onglet) {
    setOnglet(o);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("onglet", o);
      u.searchParams.delete("paiement");
      u.searchParams.delete("cs");
      window.history.replaceState(null, "", u.toString());
    } catch {}
    window.scrollTo({ top: 0 });
  }

  const nbAFaire = [donnees.documents.fiche, donnees.documents.contrat, donnees.documents.caution].filter((d) => d && d.statut !== "fait").length;
  const nbAPayer = donnees.extras.aPayer.length;
  // La page de caution s'ouvre dans la langue choisie ici.
  const { caution } = donnees.documents;
  const { verrouCaution } = donnees;
  const avecLangue = {
    ...donnees,
    documents: { ...donnees.documents, caution: caution ? { ...caution, lien: `${caution.lien}?lang=${langue}` } : null },
    verrouCaution: verrouCaution?.lien ? { ...verrouCaution, lien: `${verrouCaution.lien}?lang=${langue}` } : verrouCaution,
  };

  // Tant que le WhatsApp n'est pas donné, l'espace ne montre que le formulaire de coordonnées.
  if (!coordEnregistrees) {
    return (
      <div className="mx-auto min-h-screen w-full max-w-xl bg-white pb-16 font-sans text-neutral-900">
        <div className="flex items-center justify-between px-5 pt-4 pb-2 text-[0.6875rem] font-medium uppercase tracking-[0.2em]">
          <span className="text-neutral-500">Superhosts</span>
          <label className="relative flex items-center gap-1.5 rounded-full border border-neutral-300 py-1.5 pl-3 pr-2 normal-case tracking-normal">
            <Globe className="h-3.5 w-3.5 text-neutral-500" />
            <select value={langue} onChange={(e) => changerLangue(e.target.value as Langue)} aria-label="Language" className="bg-transparent text-[0.8125rem] font-medium text-neutral-900 outline-none">
              {LANGUES_ENVOI.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.libelle}
                </option>
              ))}
            </select>
          </label>
        </div>
        <FormulaireCoordonnees reservationId={donnees.reservationId} langue={langue} initial={donnees.coordonnees} bloquant onFini={() => window.location.reload()} />
      </div>
    );
  }

  const fichePasFaite = donnees.documents.fiche && donnees.documents.fiche.statut !== "fait" ? donnees.documents.fiche : null;

  return (
    <div
      className="mx-auto min-h-screen w-full max-w-xl bg-white pb-24 font-sans text-neutral-900"
      onClickCapture={(e) => {
        const a = (e.target as HTMLElement).closest?.("a[href]");
        if (a) suivre(donnees.reservationId, "lien", cibleDuLien(a.getAttribute("href") ?? ""), langue);
      }}
    >
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
        <div className="flex items-center justify-between px-5 pt-4 pb-2 text-[0.6875rem] font-medium uppercase tracking-[0.2em]">
          <span className="text-neutral-500">Superhosts</span>
          <label className="relative flex items-center gap-1.5 rounded-full border border-neutral-300 py-1.5 pl-3 pr-2 normal-case tracking-normal">
            <Globe className="h-3.5 w-3.5 text-neutral-500" />
            <select value={langue} onChange={(e) => changerLangue(e.target.value as Langue)} aria-label="Language" className="bg-transparent text-[0.8125rem] font-medium text-neutral-900 outline-none">
              {LANGUES_ENVOI.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.libelle}
                </option>
              ))}
            </select>
          </label>
        </div>
        <nav className="grid grid-cols-5 px-1" aria-label="Sections">
          {ONGLETS.map((o) => {
            const Icone = ICONES[o];
            const badge = o === "documents" ? nbAFaire : o === "extras" ? nbAPayer : 0;
            return (
              <button
                key={o}
                type="button"
                onClick={() => changerOnglet(o)}
                className={cn(
                  "relative flex min-w-0 flex-col items-center gap-1 border-b-2 px-0.5 pb-2 pt-1.5 text-[0.6875rem] font-medium transition-colors",
                  onglet === o ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-400"
                )}
              >
                <Icone className="h-5 w-5" strokeWidth={1.6} />
                <span className="max-w-full truncate">{t.onglets[o]}</span>
                {badge > 0 ? <span className="absolute right-2 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#660033] px-1 text-[0.625rem] font-bold text-white">{badge}</span> : null}
              </button>
            );
          })}
        </nav>
      </header>

      {assistantOuvert ? (
        <AssistantSejour
          d={donnees}
          langue={langue}
          versExtras={() => changerOnglet("extras")}
          onFermer={(recharger) => {
            try {
              sessionStorage.setItem(`assistant-ferme-${donnees.reservationId}`, "1");
            } catch {}
            setAssistantOuvert(false);
            if (recharger) window.location.reload();
          }}
        />
      ) : null}
      {aDesQuestions && !assistantOuvert ? (
        <button type="button" onClick={() => setAssistantOuvert(true)} className="mx-6 mt-4 flex w-[calc(100%-3rem)] items-center justify-between border-2 border-[#660033] px-4 py-3 text-left">
          <span className="text-[0.9375rem] font-semibold">{langue === "fr" ? "Préparez votre séjour" : "Get your stay ready"}</span>
          <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[#660033]">{langue === "fr" ? "Continuer" : "Continue"}</span>
        </button>
      ) : null}
      {fichePasFaite && onglet !== "documents" ? <BandeauFiche langue={langue} lien={fichePasFaite.lien} recus={fichePasFaite.recus} attendus={fichePasFaite.attendus} /> : null}
      {onglet === "sejour" ? <OngletSejour d={avecLangue} t={t} langue={langue} aller={changerOnglet} /> : null}
      {onglet === "arrivee" ? <OngletArrivee d={donnees} t={t} langue={langue} /> : null}
      {onglet === "extras" ? <OngletExtras d={donnees} t={t} langue={langue} /> : null}
      {onglet === "documents" ? <OngletDocuments d={avecLangue} t={t} /> : null}
      {onglet === "contact" ? <OngletContact d={donnees} t={t} langue={langue} /> : null}
    </div>
  );
}

type Textes = (typeof T)["fr"];

function Titre({ sur, titre, texte }: { sur?: string; titre: string; texte?: string }) {
  return (
    <div className="px-6 pb-6 pt-8 text-center">
      {sur ? <p className="text-[0.6875rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{sur}</p> : null}
      <h1 className="mt-2 text-3xl font-semibold tracking-tight leading-none tracking-tight">{titre}</h1>
      {texte ? <p className="mx-auto mt-3 max-w-[20rem] text-[0.875rem] leading-relaxed text-neutral-600">{texte}</p> : null}
    </div>
  );
}

function Pastille({ statut, t }: { statut: StatutDoc; t: Textes }) {
  if (statut === "fait")
    return (
      <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" /> {t.fait}
      </span>
    );
  if (statut === "en_cours")
    return (
      <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-amber-700">
        <Clock className="h-3.5 w-3.5" /> {t.enCours}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-[#660033]">
      <Circle className="h-3.5 w-3.5" /> {t.aFaire}
    </span>
  );
}

function LigneDocument({ lien, statut, titre, texte, detail, t }: { lien: string; statut: StatutDoc; titre: string; texte: string; detail?: string; t: Textes }) {
  return (
    <a href={lien} className="flex items-center gap-4 border-b border-neutral-200 px-6 py-4 last:border-b-0 active:bg-neutral-50">
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium leading-tight">{titre}</p>
        <p className="mt-1 text-[0.8125rem] leading-snug text-neutral-500">{texte}</p>
        <p className="mt-1.5">
          <Pastille statut={statut} t={t} />
          {detail ? <span className="ml-2 text-[0.6875rem] text-neutral-400">{detail}</span> : null}
        </p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" />
    </a>
  );
}

function AccesVerrouille({ d, t }: { d: DonneesEspaceVoyageur; t: Textes }) {
  const { lien, montant } = d.verrouCaution!;
  return (
    <section className="mx-6 mb-6 border-2 border-[#660033] px-5 py-5">
      <p className="flex items-center gap-2 text-base font-semibold">
        <Lock className="h-4 w-4 shrink-0 text-[#660033]" />
        {t.accesTitre}
      </p>
      <p className="mt-2 text-[0.875rem] leading-relaxed text-neutral-600">{lien ? t.accesTexte : t.accesSansLien}</p>
      <a
        href={lien ?? `https://wa.me/${d.contact.whatsapp.replace("+", "")}?text=${encodeURIComponent(t.messageWhatsapp(d.villaNom))}`}
        className="mt-4 flex h-12 items-center justify-center bg-[#660033] text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-white"
      >
        {lien ? `${t.accesBouton}${montant ? ` · ${montant}` : ""}` : t.ecrireWhatsapp}
      </a>
    </section>
  );
}

function ListeDocuments({ d, t, seulementAFaire }: { d: DonneesEspaceVoyageur; t: Textes; seulementAFaire?: boolean }) {
  const { fiche, contrat, caution } = d.documents;
  const items = [
    fiche ? { cle: "fiche", lien: fiche.lien, statut: fiche.statut, titre: t.ficheTitre, texte: fiche.statut !== "fait" && fiche.prenoms.length > 0 ? `${t.dejaScanne} ${fiche.prenoms.join(", ")}` : t.ficheTexte, detail: fiche.attendus ? `${fiche.recus}/${fiche.attendus}` : undefined } : null,
    contrat ? { cle: "contrat", lien: contrat.lien, statut: contrat.statut, titre: t.contratTitre, texte: t.contratTexte } : null,
    caution ? { cle: "caution", lien: caution.lien, statut: caution.statut, titre: t.cautionTitre, texte: t.cautionTexte, detail: caution.montant ?? undefined } : null,
  ].filter((x): x is NonNullable<typeof x> => Boolean(x) && (!seulementAFaire || x!.statut !== "fait"));
  if (items.length === 0) return null;
  return (
    <div className="mx-6 border border-neutral-900">
      {items.map((i) => (
        <LigneDocument key={i.cle} lien={i.lien} statut={i.statut} titre={i.titre} texte={i.texte} detail={i.detail} t={t} />
      ))}
    </div>
  );
}

function OngletSejour({ d, t, langue, aller }: { d: DonneesEspaceVoyageur; t: Textes; langue: Langue; aller: (o: Onglet) => void }) {
  const aFaire = [d.documents.fiche, d.documents.contrat, d.documents.caution].some((x) => x && x.statut !== "fait");
  const codes = [
    d.acces.immeuble ? { label: libelleLogement(langue).immeuble, valeur: d.acces.immeuble, icone: Building2 } : null,
    d.acces.appartement ? { label: libelleLogement(langue).appartement, valeur: d.acces.appartement, icone: DoorClosed } : null,
    ...lignesWifi(d.acces.wifi, t),
    d.acces.boitier ? { label: t.boitier, valeur: d.acces.boitier, icone: KeyRound } : null,
    d.acces.porte ? { label: t.porte, valeur: d.acces.porte, icone: DoorOpen } : null,
    d.acces.chambre ? { label: t.chambre, valeur: d.acces.chambre, icone: BedDouble } : null,
  ].filter((c): c is NonNullable<typeof c> => Boolean(c));
  return (
    <div>
      <Titre sur={t.bonjour(d.prenom)} titre={d.villaNom} />
      {/* Codes d'accès en évidence dès la veille de l'arrivée (Kamel, 2026-12-05 : « le jour de leur
          arrivée, ça doit être mis en évidence, sur la page d'accueil »). */}
      {d.verrouCaution ? (
        <AccesVerrouille d={d} t={t} />
      ) : d.acces.visible && codes.length > 0 ? (
        <section className="mx-6 mb-6 border-2 border-[#660033]">
          <div className="flex items-center gap-2 bg-[#660033] px-5 py-3 text-white">
            <KeyRound className="h-4 w-4" />
            <div>
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.2em]">{t.vosCodes}</p>
              <p className="text-xs text-white/80">{t.vosCodesTexte}</p>
            </div>
          </div>
          <div className="divide-y divide-neutral-200">
            {codes.map((c) => (
              <Code key={c.label} label={c.label} valeur={c.valeur} icone={c.icone} t={t} grand />
            ))}
          </div>
        </section>
      ) : d.acces.aDesCodes && !d.acces.visible ? (
        <p className="mx-6 mb-6 flex items-start gap-2 border border-neutral-200 px-4 py-3 text-xs text-neutral-600">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t.codesBientot(fmtDateHeure(d.acces.visibleDes, langue))}
        </p>
      ) : null}
      {d.villaPhotoUrl ? (
        <div className="mx-6 aspect-[4/3] overflow-hidden bg-neutral-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.villaPhotoUrl} alt="" className="h-full w-full object-cover" />
        </div>
      ) : null}
      <div className="mx-6 mt-6 grid grid-cols-2 border border-neutral-900">
        <div className="border-r border-neutral-900 p-4">
          <p className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-neutral-500">{t.arrivee}</p>
          <p className="mt-1 text-lg font-semibold leading-tight">{fmtJour(d.arrivee, langue)}</p>
          <p className="text-xs text-neutral-500">{t.des}</p>
        </div>
        <div className="p-4">
          <p className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-neutral-500">{t.depart}</p>
          <p className="mt-1 text-lg font-semibold leading-tight">{fmtJour(d.depart, langue)}</p>
          <p className="text-xs text-neutral-500">{t.avant}</p>
        </div>
        <div className="col-span-2 flex items-center justify-center gap-4 border-t border-neutral-900 px-4 py-2.5 text-xs text-neutral-600">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" /> {t.nuits(d.nbNuits)}
          </span>
          <span className="text-neutral-300">·</span>
          <span>{t.voyageurs(d.nbVoyageurs)}</span>
        </div>
      </div>

      <Horaires d={d} t={t} />

      {d.codePromo ? <CartePromo promo={d.codePromo} langue={langue} /> : null}
      <a
        href={d.codePromo ? `/hebergements?code=${encodeURIComponent(d.codePromo.code)}` : "/hebergements"}
        className="mx-6 mt-4 flex items-center justify-between border border-neutral-900 px-5 py-4 text-[0.8125rem] font-semibold uppercase tracking-[0.12em]"
      >
        <span>{langue === "fr" ? "Réserver votre prochain séjour" : "Book your next stay"}</span>
        <span aria-hidden>&rarr;</span>
      </a>

      <PropositionsVoyageur reservationId={d.reservationId} langue={langue} propositions={d.propositions} piscineAnimee={d.piscineAnimee} piscineTemperature={d.piscineTemperature} versExtras={() => aller("extras")} />

      {d.proposerBagagesDepart ? (
        <button type="button" onClick={() => aller("extras")} className="mx-6 mt-4 flex w-[calc(100%-3rem)] items-center gap-4 border-2 border-[#660033] px-5 py-4 text-left">
          <Plane className="h-5 w-5 shrink-0 text-[#660033]" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">{t.volTard}</span>
            <span className="mt-1 block text-[0.8125rem] leading-snug text-neutral-600">{t.volTardTexte}</span>
            <span className="mt-2 block text-[0.6875rem] font-semibold uppercase tracking-[0.14em] underline underline-offset-4">{t.volTardBtn}</span>
          </span>
        </button>
      ) : null}

      <button type="button" onClick={() => aller("extras")} className="mx-6 mt-4 flex w-[calc(100%-3rem)] items-center gap-4 border border-neutral-900 bg-neutral-50 px-5 py-4 text-left">
        <Plane className="h-5 w-5 shrink-0 text-neutral-500" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{t.avant15}</span>
          <span className="mt-1 block text-[0.8125rem] leading-snug text-neutral-600">{t.avant15Texte}</span>
          <span className="mt-2 block text-[0.6875rem] font-semibold uppercase tracking-[0.14em] underline underline-offset-4">{t.avant15Btn}</span>
        </span>
      </button>

      <div className="px-6 pt-10 pb-3">
        <p className="text-[0.6875rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{t.aFaireAvant}</p>
      </div>
      {aFaire ? (
        <ListeDocuments d={d} t={t} seulementAFaire />
      ) : (
        <p className="mx-6 border border-neutral-200 px-5 py-4 text-center text-base font-medium text-emerald-800">{t.toutEstPret}</p>
      )}

      <div className="mx-6 mt-8 divide-y divide-neutral-200 border-t border-b border-neutral-200">
        {(["arrivee", "extras", "contact"] as Onglet[]).map((o) => {
          const Icone = ICONES[o];
          return (
            <button key={o} type="button" onClick={() => aller(o)} className="flex w-full items-center gap-3 py-4 text-left">
              <Icone className="h-4 w-4 text-neutral-500" />
              <span className="flex-1 text-base font-medium">{t.onglets[o]}</span>
              <ChevronRight className="h-4 w-4 text-neutral-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Heures d'arrivée et de départ choisies par le voyageur (Kamel, 2026-12-06) : arrivée 15h00 →
// 23h30, départ 06h00 → 11h00, par demi-heure. Enregistré sur la réservation, Mohamed prévenu.
const HEURES_ARRIVEE = Array.from({ length: 18 }, (_, i) => `${String(15 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const HEURES_DEPART = Array.from({ length: 11 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function Horaires({ d, t }: { d: DonneesEspaceVoyageur; t: Textes }) {
  const [arrivee, setArrivee] = useState(HEURES_ARRIVEE.includes(d.heureArrivee) ? d.heureArrivee : "15:00");
  const [depart, setDepart] = useState(HEURES_DEPART.includes(d.heureDepart) ? d.heureDepart : "11:00");
  const [info, setInfo] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();
  const change = arrivee !== d.heureArrivee || depart !== d.heureDepart;
  function enregistrer() {
    startTransition(async () => {
      const r = await definirHeuresVoyageur(d.reservationId, arrivee, depart);
      setInfo(r.ok ? t.horairesOk : r.erreur);
      if (r.ok) window.location.reload();
    });
  }
  const select = (valeur: string, options: string[], onChange: (v: string) => void) => (
    <select value={valeur} onChange={(e) => onChange(e.target.value)} className="h-11 w-full border border-neutral-300 bg-white px-3 text-base tabular-nums">
      {options.map((h) => (
        <option key={h} value={h}>
          {h.replace(":", "h")}
        </option>
      ))}
    </select>
  );
  return (
    <section className="mx-6 mt-4 border border-neutral-900">
      <div className="px-5 pb-3 pt-4">
        <p className="text-[0.625rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{t.vosHoraires}</p>
        <p className="mt-1 text-[0.8125rem] leading-snug text-neutral-600">{t.vosHorairesTexte}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-neutral-200 px-5 py-4">
        <label className="block">
          <span className="mb-1 block text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.heureArrivee}</span>
          {select(arrivee, HEURES_ARRIVEE, setArrivee)}
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.heureDepart}</span>
          {select(depart, HEURES_DEPART, setDepart)}
        </label>
        {info ? <p className="col-span-2 text-xs text-neutral-700">{info}</p> : null}
        {change ? (
          <button type="button" onClick={enregistrer} disabled={enCours} className="col-span-2 h-11 bg-neutral-900 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-50">
            {t.enregistrer}
          </button>
        ) : null}
      </div>
    </section>
  );
}

// Saisi en « réseau: X | mot de passe: Y » : une ligne par valeur, pour copier le mot de passe seul
// (Kamel, 2026-12-26). Toute autre saisie reste affichée telle quelle.
function lignesWifi(wifi: string | null, t: Textes) {
  if (!wifi) return [];
  const m = wifi.match(/^\s*r[ée]seau\s*:\s*(.*?)\s*\|\s*mot de passe\s*:\s*(.*?)\s*$/i);
  if (!m || !m[1] || !m[2]) return [{ label: t.wifi, valeur: wifi, icone: Wifi }];
  return [
    { label: t.wifiReseau, valeur: m[1], icone: Wifi },
    { label: t.wifiMdp, valeur: m[2], icone: Lock },
  ];
}

function Code({ label, valeur, icone: Icone, t, grand }: { label: string; valeur: string; icone: typeof Wifi; t: Textes; grand?: boolean }) {
  const [copie, setCopie] = useState(false);
  async function copier() {
    try {
      await copierTexte(valeur);
      setCopie(true);
      setTimeout(() => setCopie(false), 1800);
    } catch {}
  }
  return (
    <div className="flex items-center gap-3 px-5 py-3.5">
      <Icone className="h-4 w-4 shrink-0 text-neutral-500" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-neutral-500">{label}</p>
        <p className={cn("break-all font-mono tracking-wider", grand ? "text-xl font-semibold" : "text-base")}>{valeur}</p>
      </div>
      <button type="button" onClick={copier} className="inline-flex h-8 items-center gap-1 border border-neutral-300 px-2.5 text-[0.625rem] font-semibold uppercase tracking-[0.14em]">
        <Copy className="h-3 w-3" />
        {copie ? t.copie : t.copier}
      </button>
    </div>
  );
}

const LIBELLES_LOGEMENT: Record<string, { immeuble: string; appartement: string }> = {
  fr: { immeuble: "Immeuble", appartement: "Appartement" },
  en: { immeuble: "Building", appartement: "Apartment" },
  es: { immeuble: "Edificio", appartement: "Apartamento" },
  de: { immeuble: "Gebäude", appartement: "Wohnung" },
  it: { immeuble: "Edificio", appartement: "Appartamento" },
  pt: { immeuble: "Edifício", appartement: "Apartamento" },
};
const libelleLogement = (langue: string) => LIBELLES_LOGEMENT[langue] ?? LIBELLES_LOGEMENT.en;

function OngletArrivee({ d, t, langue }: { d: DonneesEspaceVoyageur; t: Textes; langue: Langue }) {
  const codes = [
    d.acces.immeuble ? { label: libelleLogement(langue).immeuble, valeur: d.acces.immeuble, icone: Building2 } : null,
    d.acces.appartement ? { label: libelleLogement(langue).appartement, valeur: d.acces.appartement, icone: DoorClosed } : null,
    ...lignesWifi(d.acces.wifi, t),
    d.acces.boitier ? { label: t.boitier, valeur: d.acces.boitier, icone: KeyRound } : null,
    d.acces.porte ? { label: t.porte, valeur: d.acces.porte, icone: DoorOpen } : null,
    d.acces.chambre ? { label: t.chambre, valeur: d.acces.chambre, icone: BedDouble } : null,
  ].filter((c): c is NonNullable<typeof c> => Boolean(c));
  return (
    <div>
      <Titre sur={t.onglets.arrivee} titre={d.villaNom} texte={t.horairesTexte} />

      {d.domaine && (d.domaine.adresse || d.domaine.nom) ? (
        <section className="mx-6 border border-neutral-900">
          <div className="px-5 py-4">
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-neutral-500">{t.adresse}</p>
            {d.domaine.nom ? <p className="mt-1 text-lg font-semibold leading-tight">{d.domaine.nom}</p> : null}
            {d.domaine.adresse ? <p className="mt-1 text-sm text-neutral-600">{d.domaine.adresse}</p> : null}
          </div>
          {d.domaine.mapsUrl || d.domaine.wazeUrl ? (
            <div className="grid grid-cols-2 divide-x divide-neutral-900 border-t border-neutral-900">
              {d.domaine.mapsUrl ? (
                <a href={d.domaine.mapsUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 py-3 text-[0.6875rem] font-semibold uppercase tracking-[0.14em]">
                  <MapPin className="h-3.5 w-3.5" /> Google Maps
                </a>
              ) : null}
              {d.domaine.wazeUrl ? (
                <a href={d.domaine.wazeUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 py-3 text-[0.6875rem] font-semibold uppercase tracking-[0.14em]">
                  <Navigation className="h-3.5 w-3.5" /> Waze
                </a>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {d.verrouCaution ? (
        <div className="mt-6">
          <AccesVerrouille d={d} t={t} />
        </div>
      ) : (
        <section className="mx-6 mt-6 border border-neutral-900">
          <div className="flex items-center gap-2 border-b border-neutral-900 px-5 py-3">
            <Lock className="h-3.5 w-3.5 text-neutral-500" />
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-neutral-500">{t.codes}</p>
          </div>
          {d.acces.visible && codes.length > 0 ? (
            <div className="divide-y divide-neutral-200">
              {codes.map((c) => (
                <Code key={c.label} label={c.label} valeur={c.valeur} icone={c.icone} t={t} />
              ))}
            </div>
          ) : (
            <p className="px-5 py-4 text-[0.875rem] leading-relaxed text-neutral-600">
              {d.acces.aDesCodes && !d.acces.visible ? t.codesDes(fmtDateHeure(d.acces.visibleDes, langue)) : t.codesApres}
            </p>
          )}
        </section>
      )}

      {d.guideUrl ? (
        <a href={d.guideUrl} target="_blank" rel="noreferrer" className="mx-6 mt-6 flex items-center gap-4 border border-neutral-900 px-5 py-4">
          <BookOpen className="h-5 w-5 shrink-0 text-neutral-500" />
          <div className="min-w-0 flex-1">
            <p className="text-base font-medium leading-tight">{t.guide}</p>
            <p className="mt-1 text-[0.8125rem] text-neutral-500">{t.guideTexte}</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" />
        </a>
      ) : null}
    </div>
  );
}

function OngletExtras({ d, t, langue }: { d: DonneesEspaceVoyageur; t: Textes; langue: Langue }) {
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const total = d.extras.aPayer.reduce((s, l) => s + l.montantMad, 0);

  function payer() {
    setErreur(null);
    startTransition(async () => {
      const r = await demarrerPaiementExtras(d.reservationId);
      if (r.ok) window.location.assign(r.url);
      else setErreur(r.erreur);
    });
  }

  return (
    <div>
      {d.extras.retourPaiement === "ok" ? <p className="mx-6 mt-6 border border-emerald-700 px-5 py-3 text-center text-[0.875rem] text-emerald-800">{t.merciPaiement}</p> : null}
      {d.extras.retourPaiement === "annule" ? <p className="mx-6 mt-6 border border-neutral-300 px-5 py-3 text-center text-sm text-neutral-600">{t.paiementAnnule}</p> : null}

      {d.extras.aPayer.length > 0 ? (
        <section className="mx-5 mt-6 overflow-hidden rounded-2xl border border-neutral-900">
          <div className="px-5 py-4">
            <p className="text-[1.0625rem] font-semibold tracking-tight">{t.aRegler}</p>
            <p className="mt-1 text-[0.8125rem] text-neutral-500">{t.aReglerTexte}</p>
          </div>
          <ul className="divide-y divide-neutral-200 border-t border-neutral-200 text-sm">
            {d.extras.aPayer.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-[0.9375rem] font-medium">{nomService(l.serviceLabel, langue, d.villaType === "appartement")}</span>
                  <span className="block text-xs text-neutral-500">{fmtJour(l.jour, langue)}</span>
                </span>
                <span className="shrink-0"><Prix mad={l.montantMad} droite /></span>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-4 border-t border-neutral-900 bg-neutral-900 px-5 py-3.5 text-white">
            <div className="min-w-0 flex-1">
              <Prix mad={total} eur={d.extras.aPayer.reduce((s, l) => s + eurDepuisMad(l.montantMad), 0)} clair />
            </div>
            <button type="button" onClick={payer} disabled={enCours} className="h-12 shrink-0 rounded-full bg-white px-6 text-[0.875rem] font-semibold text-neutral-900 disabled:opacity-60">
              {enCours ? t.paiementEnCours : t.payer}
            </button>
          </div>
          {erreur ? <p className="bg-red-700 px-4 py-2 text-center text-sm text-white">{erreur}</p> : null}
        </section>
      ) : null}

      {d.extras.payees.length > 0 ? (
        <details className="group mx-6 mt-4 border border-neutral-200">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium uppercase tracking-[0.18em]">
            <span>
              {t.dejaPayees} ({d.extras.payees.length})
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </summary>
          <ul className="divide-y divide-neutral-200 border-t border-neutral-200 text-sm">
            {d.extras.payees.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0 truncate">
                  {nomService(l.serviceLabel, langue, d.villaType === "appartement")} · <span className="text-neutral-500">{fmtJour(l.jour, langue)}</span>
                </span>
                <span className="shrink-0 text-emerald-700 tabular-nums">{fmtNb(eurDepuisMad(l.montantMad))} € · {fmtNb(l.montantMad)} MAD</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <CarteVoyageur appartement={d.villaType === "appartement"} ouvrirDepart={d.proposerBagagesDepart} reservationId={d.reservationId} arrivee={d.arrivee} depart={d.depart} personnesParDefaut={d.personnesParDefaut} demandes={d.extras.demandes} langue={langue} cuisiniereIncluse={d.cuisiniereIncluse} petitDejOffert={d.petitDejOffert} typeVilla={d.typeVillaCuisine} catalogueExtras={d.extras.catalogue} />
    </div>
  );
}

function OngletDocuments({ d, t }: { d: DonneesEspaceVoyageur; t: Textes }) {
  const aucun = !d.documents.fiche && !d.documents.contrat && !d.documents.caution;
  return (
    <div>
      <Titre sur={t.onglets.documents} titre={t.documentsTitre} texte={t.documentsTexte} />
      {aucun ? <p className="mx-6 border border-neutral-200 px-5 py-4 text-center text-base font-medium text-neutral-600">{t.toutEstPret}</p> : <ListeDocuments d={d} t={t} />}
      <p className="mx-6 mt-6 flex items-start gap-2 text-xs leading-relaxed text-neutral-500">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>Superhosts · Marrakech</span>
      </p>
    </div>
  );
}

// Ligne générale de l'agence (la même que sur la page d'accueil du site).
const NUMERO_AGENCE = { whatsapp: "+212668730909", affiche: "+212 6 68 73 09 09" };

function OngletContact({ d, t, langue }: { d: DonneesEspaceVoyageur; t: Textes; langue: Langue }) {
  return (
    <div>
      <Titre sur={t.onglets.contact} titre={t.contactTitre} texte={t.contactTexte} />
      <div className="mx-6 mb-4 border border-neutral-900 px-5 py-4 text-center">
        <p className="text-xl font-semibold tracking-tight leading-tight">Moderna Agency</p>
      </div>
      {/* Ligne générale de l'agence (Kamel, 2026-12-12 : « le numéro du 0909 dans toutes les villas,
          sous le contact de Mohamed »). Affichée en texte, ouverte dans WhatsApp : jamais de lien
          tel: (appel hors forfait, voir plus bas). */}
      <a href={toWhatsAppUrl(NUMERO_AGENCE.whatsapp, "")} target="_blank" rel="noreferrer" className="mx-6 mb-4 block border border-neutral-900 px-5 py-3 text-center">
        <span className="block text-[0.6875rem] font-medium uppercase tracking-[0.2em] text-neutral-500">{t.numeroAgence}</span>
        <span className="mt-0.5 block text-lg font-semibold tracking-tight tabular-nums">{NUMERO_AGENCE.affiche}</span>
      </a>
      <div className="mx-6 divide-y divide-neutral-900 border border-neutral-900">
        <a href={toWhatsAppUrl(d.contact.whatsapp, t.messageWhatsapp(d.villaNom))} target="_blank" rel="noreferrer" className="flex items-center gap-4 px-5 py-4">
          <MessageCircle className="h-5 w-5 text-neutral-500" />
          <span className="flex-1 text-base font-medium">{t.ecrireWhatsapp}</span>
          <ChevronRight className="h-4 w-4 text-neutral-400" />
        </a>
        {/* Appel via WhatsApp uniquement, jamais via la ligne GSM (Kamel, 2026-12-06 : « éviter le
            hors forfait ») : on ouvre la conversation WhatsApp, l'appel se lance depuis l'icône
            téléphone en haut de celle-ci. Pas de lien tel:. */}
        <a href={toWhatsAppUrl(d.contact.whatsapp, t.messageAppel(d.villaNom))} target="_blank" rel="noreferrer" className="flex items-center gap-4 px-5 py-4">
          <Phone className="h-5 w-5 text-neutral-500" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-medium">{t.appeler}</span>
            <span className="block text-xs text-neutral-500">{t.appelerTexte}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-neutral-400" />
        </a>
      </div>
      <FormulaireCoordonnees reservationId={d.reservationId} langue={langue} initial={d.coordonnees} bloquant={false} onFini={() => window.location.reload()} />
      <p className="mx-6 mt-6 text-center text-xs text-neutral-500">{t.urgence}</p>
    </div>
  );
}
