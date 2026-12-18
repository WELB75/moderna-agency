"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { enregistrerCoordonnees, repondreProposition } from "@/lib/actions/espace-voyageur";
import { chercherPays, decouperNumero, drapeau, numeroInternational, paysDuNavigateur, paysParIso, type PaysTel } from "@/lib/pays-telephone";
import { PROPOSITIONS } from "@/lib/propositions-voyageur";
import type { Langue } from "@/lib/sejour/langue";
import { cn } from "@/lib/utils";

// Briques de l'espace voyageur ajoutées le 2026-12-17 : coordonnées obligatoires (WhatsApp, e-mail
// pour la réduction), bandeau « fiche de police obligatoire », propositions avec réponse tracée.
// Textes en français et en anglais ; les autres langues retombent sur l'anglais.
const TX = {
  fr: {
    avantDeCommencer: "Avant de commencer",
    introTitre: "Faisons connaissance",
    introTexte: "Pour préparer votre arrivée, nous avons besoin de votre numéro WhatsApp. C'est là que nous vous écrirons pendant votre séjour.",
    whatsapp: "Votre numéro WhatsApp",
    whatsappAide: "Choisissez votre pays, puis tapez votre numéro.",
    whatsappErreur: "Numéro invalide : vérifiez le pays et le numéro.",
    obligatoire: "Obligatoire",
    email: "Votre e-mail",
    emailFacultatif: "Facultatif, sauf pour la réduction",
    emailErreur: "Adresse e-mail invalide.",
    emailAvantage: "Indiquez votre e-mail pour recevoir votre réduction.",
    avantageTitre: "-5 % sur votre prochain séjour",
    avantageTexte: "Pour vous ou un proche, ou sur un service de votre choix (petit-déjeuner, déjeuner, excursion, navette aéroport…). Réservé aux séjours réservés en direct avec nous.",
    avantageVeux: "Oui, je veux ma réduction",
    avantagePour: "Pour quoi ?",
    pourMoi: "Mon prochain séjour",
    pourProche: "Le séjour d'un proche",
    pourService: "Un service de mon choix",
    continuer: "Continuer",
    enregistrer: "Enregistrer",
    enregistre: "Coordonnées enregistrées.",
    ficheTitre: "Fiche de police obligatoire",
    ficheTexte: (recus: number, attendus: number | null) => (attendus ? `${recus}/${attendus} passeports reçus. Chaque adulte doit être enregistré avant l'arrivée.` : "Chaque adulte doit être enregistré avant l'arrivée."),
    ficheBtn: "Remplir la fiche",
    pourVotreSejour: "Pour votre séjour",
    pourVotreSejourTexte: "Dites-nous ce qui vous intéresse, nous préparons le reste.",
    oui: "Ça m'intéresse",
    non: "Non merci",
    interesse: "Vous êtes intéressé",
    refuse: "Vous avez refusé",
    choisir: "Choisir les jours",
    changer: "Changer d'avis",
    mesCoordonnees: "Vos coordonnées",
    votreCode: "Votre code promo",
    codeTexte: (pct: number, date: string) => `-${pct} % sur votre prochain séjour réservé en direct, ou sur un service. Valable jusqu'au ${date}. Donnez-le-nous au moment de réserver.`,
    copier: "Copier",
    copie: "Copié",
  },
  en: {
    avantDeCommencer: "Before you start",
    introTitre: "Let's get acquainted",
    introTexte: "To prepare your arrival we need your WhatsApp number. It is where we will write to you during your stay.",
    whatsapp: "Your WhatsApp number",
    whatsappAide: "Choose your country, then type your number.",
    whatsappErreur: "Invalid number: check the country and the number.",
    obligatoire: "Required",
    email: "Your email",
    emailFacultatif: "Optional, except for the discount",
    emailErreur: "Invalid email address.",
    emailAvantage: "Enter your email to receive your discount.",
    avantageTitre: "5% off your next stay",
    avantageTexte: "For you or a friend, or on a service of your choice (breakfast, lunch, excursion, airport shuttle…). For stays booked directly with us.",
    avantageVeux: "Yes, I want my discount",
    avantagePour: "For what?",
    pourMoi: "My next stay",
    pourProche: "A friend's or relative's stay",
    pourService: "A service of my choice",
    continuer: "Continue",
    enregistrer: "Save",
    enregistre: "Details saved.",
    ficheTitre: "Police registration form required",
    ficheTexte: (recus: number, attendus: number | null) => (attendus ? `${recus}/${attendus} passports received. Every adult must be registered before arrival.` : "Every adult must be registered before arrival."),
    ficheBtn: "Fill in the form",
    pourVotreSejour: "For your stay",
    pourVotreSejourTexte: "Tell us what you are interested in, we take care of the rest.",
    oui: "I'm interested",
    non: "No thanks",
    interesse: "You are interested",
    refuse: "You declined",
    choisir: "Choose the days",
    changer: "Change my mind",
    mesCoordonnees: "Your details",
    votreCode: "Your promo code",
    codeTexte: (pct: number, date: string) => `${pct}% off your next stay booked directly, or on a service. Valid until ${date}. Give it to us when you book.`,
    copier: "Copy",
    copie: "Copied",
  },
};

export function textesProfil(langue: Langue) {
  return langue === "fr" ? TX.fr : TX.en;
}

export type CoordonneesDonnees = { whatsapp: string; email: string | null; veutAvantage: boolean; avantagePour: string | null };

const POUR = ["pourMoi", "pourProche", "pourService"] as const;

export function FormulaireCoordonnees({
  reservationId,
  langue,
  initial,
  bloquant,
  onFini,
}: {
  reservationId: string;
  langue: Langue;
  initial: CoordonneesDonnees | null;
  bloquant: boolean;
  onFini: () => void;
}) {
  const x = textesProfil(langue);
  const decoupe = initial?.whatsapp ? decouperNumero(initial.whatsapp) : null;
  const [pays, setPays] = useState<PaysTel>(decoupe?.pays ?? paysParIso("FR"));
  const [numero, setNumero] = useState(decoupe?.national ?? "");
  const [paysOuvert, setPaysOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const whatsapp = numeroInternational(pays, numero);
  // Sans numéro déjà connu, le pays vient de la langue du navigateur (fr-FR donne +33).
  useEffect(() => {
    if (!decoupe) setPays(paysDuNavigateur(navigator.language));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Un numéro collé avec son « + » change le pays tout seul.
  function saisirNumero(valeur: string) {
    const d = valeur.trim().startsWith("+") ? decouperNumero(valeur) : null;
    if (d) {
      setPays(d.pays);
      setNumero(d.national);
    } else setNumero(valeur.replace(/[^\d\s.-]/g, ""));
  }
  const [email, setEmail] = useState(initial?.email ?? "");
  const [veut, setVeut] = useState(initial?.veutAvantage ?? false);
  const [pour, setPour] = useState<string[]>(initial?.avantagePour ? initial.avantagePour.split(" / ") : []);
  const [erreurs, setErreurs] = useState<{ whatsapp?: string; email?: string }>({});
  const [info, setInfo] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();

  function valider() {
    startTransition(async () => {
      const libelles = pour.map((p) => x[p as (typeof POUR)[number]]);
      const r = await enregistrerCoordonnees(reservationId, { whatsapp, email, veutAvantage: veut, avantagePour: libelles.join(" / ") });
      if (r.ok) {
        setErreurs({});
        setInfo(x.enregistre);
        onFini();
        return;
      }
      if (r.erreur === "WHATSAPP") setErreurs({ whatsapp: x.whatsappErreur });
      else if (r.erreur === "EMAIL") setErreurs({ email: x.emailErreur });
      else if (r.erreur === "EMAIL_AVANTAGE") setErreurs({ email: x.emailAvantage });
      else setInfo(r.erreur);
    });
  }

  return (
    <section className={cn("mx-6", bloquant ? "mt-6" : "mt-4 border border-neutral-900")}>
      <div className={cn(!bloquant && "px-5 pt-4")}>
        <p className="text-[0.625rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{bloquant ? x.avantDeCommencer : x.mesCoordonnees}</p>
        {bloquant ? <h2 className="mt-2 text-2xl font-semibold tracking-tight">{x.introTitre}</h2> : null}
        {bloquant ? <p className="mt-2 text-[0.9375rem] leading-snug text-neutral-600">{x.introTexte}</p> : null}
      </div>
      <div className={cn("space-y-4", bloquant ? "mt-6" : "px-5 pb-5 pt-3")}>
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">
            {x.whatsapp}
            <span className="text-[#660033]">{x.obligatoire}</span>
          </span>
          <div className="relative flex">
            <button
              type="button"
              onClick={() => {
                setPaysOuvert((o) => !o);
                setRecherche("");
              }}
              aria-label={langue === "fr" ? "Choisir le pays" : "Choose the country"}
              className={cn("flex h-12 shrink-0 items-center gap-1.5 border border-r-0 bg-white px-3 text-base", erreurs.whatsapp ? "border-red-600" : "border-neutral-300")}
            >
              <span className="text-xl leading-none">{drapeau(pays.iso)}</span>
              <span className="tabular-nums">+{pays.indicatif}</span>
              <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
            </button>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={numero}
              onChange={(e) => saisirNumero(e.target.value)}
              placeholder="6 12 34 56 78"
              className={cn("h-12 w-full min-w-0 border bg-white px-3 text-base", erreurs.whatsapp ? "border-red-600" : "border-neutral-300")}
            />
            {paysOuvert ? (
              <div className="absolute left-0 top-full z-20 mt-1 w-full max-w-sm border border-neutral-900 bg-white shadow-lg">
                <input
                  autoFocus
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder={langue === "fr" ? "Tapez un pays : France, Belgique…" : "Type a country: France, Belgium…"}
                  className="h-11 w-full border-b border-neutral-300 px-3 text-base outline-none"
                />
                <ul className="max-h-60 overflow-y-auto" role="listbox">
                  {chercherPays(recherche).map((p) => (
                    <li key={p.iso}>
                      <button
                        type="button"
                        onClick={() => {
                          setPays(p);
                          setPaysOuvert(false);
                        }}
                        className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm active:bg-neutral-100", p.iso === pays.iso && "bg-neutral-100 font-medium")}
                      >
                        <span className="text-xl leading-none">{drapeau(p.iso)}</span>
                        <span className="min-w-0 flex-1 truncate">{langue === "fr" ? p.fr : p.en}</span>
                        <span className="tabular-nums text-neutral-500">+{p.indicatif}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <span className={cn("mt-1 block text-xs", erreurs.whatsapp ? "text-red-700" : "text-neutral-500")}>{erreurs.whatsapp ?? x.whatsappAide}</span>
        </label>

        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">
            {x.email}
            <span className="font-normal normal-case tracking-normal text-neutral-400">{veut ? x.obligatoire : x.emailFacultatif}</span>
          </span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nom@exemple.com"
            className={cn("h-12 w-full border bg-white px-3 text-base", erreurs.email ? "border-red-600" : "border-neutral-300")}
          />
          {erreurs.email ? <span className="mt-1 block text-xs text-red-700">{erreurs.email}</span> : null}
        </label>

        <div className={cn("border px-4 py-4", veut ? "border-[#660033] bg-[#660033]/[0.03]" : "border-neutral-300")}>
          <p className="text-base font-semibold">{x.avantageTitre}</p>
          <p className="mt-1 text-[0.8125rem] leading-snug text-neutral-600">{x.avantageTexte}</p>
          <label className="mt-3 flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={veut} onChange={(e) => setVeut(e.target.checked)} className="h-5 w-5 accent-[#660033]" />
            <span className="text-[0.9375rem] font-medium">{x.avantageVeux}</span>
          </label>
          {veut ? (
            <div className="mt-3 border-t border-neutral-200 pt-3">
              <p className="mb-2 text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{x.avantagePour}</p>
              <div className="space-y-2">
                {POUR.map((p) => (
                  <label key={p} className="flex cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={pour.includes(p)} onChange={(e) => setPour(e.target.checked ? [...pour, p] : pour.filter((q) => q !== p))} className="h-4 w-4 accent-[#660033]" />
                    <span className="text-sm">{x[p]}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {info ? <p className="text-xs text-neutral-700">{info}</p> : null}
        <button type="button" onClick={valider} disabled={enCours || !numero.trim()} className="h-12 w-full bg-neutral-900 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-40">
          {bloquant ? x.continuer : x.enregistrer}
        </button>
      </div>
    </section>
  );
}

// Fiche de police : visible en haut de chaque onglet tant qu'elle n'est pas terminée.
export function BandeauFiche({ langue, lien, recus, attendus }: { langue: Langue; lien: string; recus: number; attendus: number | null }) {
  const x = textesProfil(langue);
  return (
    <a href={lien} className="mx-6 mt-4 flex items-center gap-3 border-2 border-red-700 bg-red-50 px-4 py-3">
      <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold text-red-800">{x.ficheTitre}</span>
        <span className="block text-xs leading-snug text-red-900/80">{x.ficheTexte(recus, attendus)}</span>
      </span>
      <span className="shrink-0 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-red-800">{x.ficheBtn}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-red-700" />
    </a>
  );
}

export type PropositionAffichee = { cle: string; serviceKey: string | null; reponse: "accepte" | "refuse" | null };

export function PropositionsVoyageur({
  reservationId,
  langue,
  propositions,
  piscineAnimee = false,
  piscineTemperature = null,
  versExtras,
}: {
  reservationId: string;
  langue: Langue;
  propositions: PropositionAffichee[];
  piscineAnimee?: boolean;
  piscineTemperature?: { valeur: number; releveeLe: string } | null;
  versExtras: () => void;
}) {
  const x = textesProfil(langue);
  const [reponses, setReponses] = useState<Record<string, "accepte" | "refuse" | null>>(Object.fromEntries(propositions.map((p) => [p.cle, p.reponse])));
  const [, startTransition] = useTransition();
  if (propositions.length === 0) return null;

  function repondre(cle: string, reponse: "accepte" | "refuse" | "aucune") {
    setReponses((r) => ({ ...r, [cle]: reponse === "aucune" ? null : reponse }));
    startTransition(async () => {
      await repondreProposition(reservationId, cle, reponse);
    });
    if (reponse === "accepte") versExtras();
  }

  return (
    <section className="mx-6 mt-8">
      <p className="text-[0.6875rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{x.pourVotreSejour}</p>
      <p className="mt-1 text-[0.8125rem] text-neutral-600">{x.pourVotreSejourTexte}</p>
      <div className="mt-3 divide-y divide-neutral-200 border border-neutral-900">
        {propositions.map((p) => {
          const def = PROPOSITIONS.find((d) => d.cle === p.cle);
          if (!def) return null;
          const texte = langue === "fr" ? def.fr : def.en;
          const rep = reponses[p.cle] ?? null;
          return (
            <div key={p.cle} className="px-4 py-3.5">
              {p.cle === "piscine-chauffee" && piscineAnimee ? <PiscineAnimee temperature={piscineTemperature} langue={langue} reponse={reponses[p.cle] ?? null} /> : null}
              <p className="text-base font-semibold leading-tight">{texte.titre}</p>
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-neutral-600">{texte.texte}</p>
              {rep === null ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => repondre(p.cle, "accepte")} className="h-10 bg-neutral-900 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-white">
                    {x.oui}
                  </button>
                  <button type="button" onClick={() => repondre(p.cle, "refuse")} className="h-10 border border-neutral-300 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-neutral-700">
                    {x.non}
                  </button>
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", rep === "accepte" ? "text-emerald-800" : "text-neutral-500")}>
                    {rep === "accepte" ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                    {rep === "accepte" ? x.interesse : x.refuse}
                  </span>
                  <span className="flex items-center gap-3">
                    {rep === "accepte" ? (
                      <button type="button" onClick={versExtras} className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] underline underline-offset-4">
                        {x.choisir}
                      </button>
                    ) : null}
                    <button type="button" onClick={() => repondre(p.cle, "aucune")} className="text-[0.6875rem] uppercase tracking-[0.12em] text-neutral-500 underline underline-offset-4">
                      {x.changer}
                    </button>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CartePromo({ promo, langue }: { promo: { code: string; pourcentage: number; expireAt: string }; langue: Langue }) {
  const x = textesProfil(langue);
  const [copie, setCopie] = useState(false);
  const date = new Date(promo.expireAt).toLocaleDateString(langue === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <section className="mx-6 mt-4 border-2 border-[#660033] px-5 py-4">
      <p className="text-[0.625rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{x.votreCode}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-2xl font-semibold tracking-[0.12em] tabular-nums">{promo.code}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(promo.code);
            setCopie(true);
          }}
          className="h-9 border border-neutral-900 px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.12em]"
        >
          {copie ? x.copie : x.copier}
        </button>
      </div>
      <p className="mt-2 text-[0.8125rem] leading-snug text-neutral-600">{x.codeTexte(promo.pourcentage, date)}</p>
    </section>
  );
}

// Petite scène animée pour la piscine chauffée : eau qui ondule, vapeur et bulles qui montent.
// Purement décorative ; coupée si le voyageur a demandé moins d'animations.
export function PiscineAnimee({ temperature, langue, reponse }: { temperature: { valeur: number; releveeLe: string } | null; langue: Langue; reponse: "accepte" | "refuse" | null }) {
  const fr = langue === "fr";
  const nombre = (n: number) => n.toLocaleString(fr ? "fr-FR" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <div className="mb-3">
    <div aria-hidden className="piscine-anim relative h-24 overflow-hidden" style={{ background: "linear-gradient(180deg,#e8f6fa 0%,#bfe6ef 45%,#7cc6d8 100%)" }}>
      <style>{`
        @keyframes pa-vapeur { 0% { transform: translateY(0) scaleX(1); opacity: 0 } 25% { opacity: .55 } 100% { transform: translateY(-46px) scaleX(1.6); opacity: 0 } }
        @keyframes pa-onde { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        @keyframes pa-bulle { 0% { transform: translateY(0); opacity: 0 } 20% { opacity: .8 } 100% { transform: translateY(-34px); opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .piscine-anim * { animation: none !important } }
      `}</style>
      {[12, 30, 50, 70, 88].map((x, i) => (
        <span
          key={x}
          className="absolute rounded-full bg-white/80 blur-[3px]"
          style={{ left: `${x}%`, top: 38, width: 18, height: 10, animation: `pa-vapeur ${3.2 + (i % 3) * 0.7}s ease-out ${i * 0.55}s infinite` }}
        />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-12">
        <svg className="absolute bottom-0 h-full" style={{ width: "200%", animation: "pa-onde 7s linear infinite" }} viewBox="0 0 800 48" preserveAspectRatio="none">
          <path d="M0 20 Q50 4 100 20 T200 20 T300 20 T400 20 T500 20 T600 20 T700 20 T800 20 V48 H0Z" fill="#3aa8c4" fillOpacity=".55" />
        </svg>
        <svg className="absolute bottom-0 h-3/4" style={{ width: "200%", animation: "pa-onde 4.5s linear infinite" }} viewBox="0 0 800 48" preserveAspectRatio="none">
          <path d="M0 22 Q50 8 100 22 T200 22 T300 22 T400 22 T500 22 T600 22 T700 22 T800 22 V48 H0Z" fill="#1f8fb0" fillOpacity=".7" />
        </svg>
        {[18, 46, 74].map((x, i) => (
          <span key={x} className="absolute rounded-full bg-white/70" style={{ left: `${x}%`, bottom: 4, width: 5, height: 5, animation: `pa-bulle ${2.4 + i * 0.5}s ease-in ${i * 0.7}s infinite` }} />
        ))}
      </div>
    </div>
    <div className="grid grid-cols-2 border border-t-0 border-neutral-900 text-center">
      <div className={cn("px-3 py-3", reponse === "refuse" ? "bg-white opacity-60" : "bg-[#eaf7fb]")}>
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-[#0f6f8a]">{fr ? "Avec l'option chauffée" : "With the heated option"}</p>
        <p className="mt-0.5 text-2xl font-semibold tabular-nums text-[#0f6f8a]">26 – 30 °C</p>
        {temperature ? (
          <p className="mt-0.5 text-xs text-neutral-700">
            {fr ? "Actuellement" : "Right now"} <span className="font-semibold tabular-nums">{nombre(temperature.valeur)} °C</span>
          </p>
        ) : null}
      </div>
      <div className={cn("border-l border-neutral-900 px-3 py-3", reponse === "refuse" ? "bg-neutral-100" : "bg-white")}>
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-neutral-500">{fr ? "Sans l'option" : "Without the option"}</p>
        <p className="mt-0.5 text-2xl font-semibold tabular-nums text-neutral-500">16 – 19 °C</p>
        <p className="mt-0.5 text-xs text-neutral-500">{fr ? "Eau non chauffée" : "Unheated water"}</p>
      </div>
    </div>
    <p className="border border-t-0 border-neutral-900 bg-[#f3fafc] px-4 py-2.5 text-[0.8125rem] leading-snug text-neutral-700">
      {reponse === "refuse"
        ? fr
          ? "Sans l'option, nous éteignons la pompe à chaleur et la température de l'eau retombe à 16 – 19 °C. Vous pouvez changer d'avis à tout moment."
          : "Without the option we switch the heat pump off and the water drops back to 16 – 19 °C. You can change your mind at any time."
        : fr
          ? "Pour profiter de l'eau à cette température, choisissez l'option piscine chauffée. Sans elle, nous éteignons la pompe à chaleur et l'eau retombe en température."
          : "To enjoy the water at this temperature, choose the heated pool option. Without it we switch the heat pump off and the water cools down."}
    </p>
    </div>
  );
}
