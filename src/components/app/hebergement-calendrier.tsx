"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { ajouterJours, departPossible, estimationSejour, indexJour, niveauPrix, NUITS_MIN, seuilsPrix, vueCalendrier, type CalendrierLogement, type JourVue, type Seuils } from "@/lib/hebergement-calendrier";

// Panneau unique « dates + voyageurs » de l'espace hébergements (Kamel, 2026-12-23) : un clic
// l'ouvre, le premier jour touché est l'arrivée, le second le départ. Sous chaque jour, le prix de
// la nuit : vert quand c'est moins cher, rouge quand c'est plus cher. Les jours pris sont barrés.

export type ChoixSejour = { arrivee: string; depart: string; voyageurs: number };

type Props = {
  onFermer: () => void;
  onValider: (c: ChoixSejour) => void;
  debut: string; // premier jour du calendrier (aujourd'hui au Maroc)
  jours: number;
  logements: CalendrierLogement[]; // un seul sur une fiche, tous ceux de la recherche sinon
  capacites?: Record<string, number>; // recherche : seuls les logements assez grands comptent
  arrivee: string;
  depart: string;
  voyageurs: number;
  capaciteMax: number;
  libelle: string; // texte du bouton de validation
  unique?: boolean; // fiche d'un logement : on affiche l'estimation du séjour, pas un « dès »
};

const JOURS_SEMAINE = ["L", "M", "M", "J", "V", "S", "D"];
const jourMois = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const euro = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;

type Mois = { cle: string; titre: string; vides: number; jours: { index: number; numero: number }[] };

function construireMois(debut: string, jours: number): Mois[] {
  const out: Mois[] = [];
  const premier = new Date(`${debut}T00:00:00Z`);
  const dernier = new Date(`${ajouterJours(debut, jours - 1)}T00:00:00Z`);
  for (let a = premier.getUTCFullYear(), m = premier.getUTCMonth(); a < dernier.getUTCFullYear() || (a === dernier.getUTCFullYear() && m <= dernier.getUTCMonth()); m === 11 ? (a++, (m = 0)) : m++) {
    const d1 = new Date(Date.UTC(a, m, 1));
    const nb = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
    const base = indexJour(debut, d1.toISOString().slice(0, 10));
    const titre = d1.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
    out.push({
      cle: `${a}-${m}`,
      titre: titre.charAt(0).toUpperCase() + titre.slice(1),
      vides: (d1.getUTCDay() + 6) % 7, // semaine qui commence le lundi
      jours: Array.from({ length: nb }, (_, k) => ({ index: base + k, numero: k + 1 })),
    });
  }
  return out;
}

export function HebergementCalendrier(props: Props) {
  const { debut, jours } = props;
  const dansCalendrier = (iso: string) => {
    if (!iso) return null;
    const i = indexJour(debut, iso);
    return i >= 0 && i <= jours ? i : null;
  };
  const [arrivee, setArrivee] = useState<number | null>(() => dansCalendrier(props.arrivee));
  const [depart, setDepart] = useState<number | null>(() => (dansCalendrier(props.arrivee) != null ? dansCalendrier(props.depart) : null));
  const [voyageurs, setVoyageurs] = useState(Math.max(1, Math.min(props.capaciteMax, props.voyageurs || 2)));
  const [aide, setAide] = useState<string | null>(null);
  const defilement = useRef<HTMLDivElement>(null);

  const mois = useMemo(() => construireMois(debut, jours), [debut, jours]);
  const logements = useMemo(() => (props.capacites ? props.logements.filter((l) => (props.capacites![l.id] ?? 99) >= voyageurs) : props.logements), [props.logements, props.capacites, voyageurs]);
  const { vue, pris } = useMemo(() => {
    if (props.logements.length > 0) return vueCalendrier(logements, jours);
    // Calendrier indisponible : tous les jours restent ouverts, l'équipe et le serveur vérifient.
    const libre: JourVue = { prix: null, libre: true, arrivee: true };
    return { vue: Array.from({ length: jours }, () => libre), pris: [new Set<number>()] };
  }, [props.logements.length, logements, jours]);
  const seuils = useMemo(() => {
    const m = new Map<string, Seuils>();
    for (const x of mois) m.set(x.cle, seuilsPrix(x.jours.map((j) => (vue[j.index]?.libre ? vue[j.index].prix : null)).filter((p): p is number => p != null)));
    return m;
  }, [mois, vue]);

  // Fond figé derrière le panneau, fermeture au clavier, et on arrive directement sur le mois choisi.
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") props.onFermer(); };
    window.addEventListener("keydown", touche);
    const cible = arrivee != null ? defilement.current?.querySelector<HTMLElement>(`[data-jour="${arrivee}"]`)?.closest("section") : null;
    if (cible && defilement.current) defilement.current.scrollTop = (cible as HTMLElement).offsetTop - 4;
    return () => { document.body.style.overflow = avant; window.removeEventListener("keydown", touche); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choixDepart = arrivee != null && depart == null;
  const departOk = (i: number) => arrivee != null && i > arrivee && departPossible(pris, arrivee, i, jours);

  function toucher(i: number) {
    setAide(null);
    if (choixDepart && i > arrivee!) {
      if (departOk(i)) { setDepart(i); return; }
      if (i - arrivee! < NUITS_MIN) { setAide(`Séjour de ${NUITS_MIN} nuits minimum.`); return; }
      if (!vue[i]?.arrivee) { setAide("Une nuit est déjà prise entre ces deux dates."); return; }
    }
    if (vue[i]?.arrivee) { setArrivee(i); setDepart(null); }
  }

  const nuits = arrivee != null && depart != null ? depart - arrivee : 0;
  const estimation = nuits > 0 ? estimationSejour(logements, pris, arrivee!, depart!, jours) : null;
  const complet = nuits > 0;
  const resume = arrivee == null ? "Touchez votre jour d'arrivée" : depart == null ? `Arrivée le ${jourMois(ajouterJours(debut, arrivee))} : touchez le départ` : `${jourMois(ajouterJours(debut, arrivee))} → ${jourMois(ajouterJours(debut, depart))} · ${nuits} nuit${nuits > 1 ? "s" : ""}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Dates et voyageurs">
      <button type="button" aria-label="Fermer" onClick={props.onFermer} className="absolute inset-0 animate-[heb-voile_.2s_ease-out] bg-black/45" />
      <div className="relative flex max-h-[86dvh] w-full max-w-md animate-[heb-monte_.32s_cubic-bezier(.2,.8,.2,1)] flex-col rounded-t-[1.75rem] bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-[1.75rem]">
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[#dddddd] sm:hidden" />
        <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
          <div>
            <h2 className="text-lg font-semibold text-[#222222]">Vos dates</h2>
            <p className="flex items-center gap-3 text-xs text-[#6a6a6a]">
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-[#0a7d3c]" />moins cher</span>
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-[#c8102e]" />plus cher</span>
            </p>
          </div>
          <button type="button" aria-label="Fermer" onClick={props.onFermer} className="inline-flex size-10 items-center justify-center rounded-full bg-[#f4f4f4] text-[#222222] active:bg-[#e9e9e9]"><X className="size-4" /></button>
        </div>
        <div className="grid shrink-0 grid-cols-7 border-b border-[#f0f0f0] px-4 pb-1.5 text-center text-[0.6875rem] font-semibold text-[#929292]">
          {JOURS_SEMAINE.map((j, k) => <span key={k}>{j}</span>)}
        </div>

        <div ref={defilement} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
          {mois.map((m) => (
            <section key={m.cle} className="pt-4">
              <h3 className="pb-2 text-sm font-semibold text-[#222222]">{m.titre}</h3>
              <div className="grid grid-cols-7 gap-y-1">
                {Array.from({ length: m.vides }, (_, k) => <span key={`v${k}`} />)}
                {m.jours.map(({ index: i, numero }) => {
                  const hors = i < 0 || i >= jours;
                  const j = hors ? null : vue[i];
                  const debutSel = i === arrivee;
                  const finSel = i === depart;
                  const dedans = arrivee != null && depart != null && i > arrivee && i < depart;
                  const actif = !hors && (choixDepart ? i === arrivee || departOk(i) || Boolean(j?.arrivee) || i === arrivee! + 1 : Boolean(j?.arrivee) || finSel);
                  const barre = !hors && !j?.libre && !finSel && !(choixDepart && departOk(i));
                  const niveau = niveauPrix(j?.libre ? j.prix : null, seuils.get(m.cle) ?? null);
                  const choisi = debutSel || finSel;
                  return (
                    <div key={i} className={`${dedans ? "bg-[#f7e9f0]" : debutSel && depart != null ? "rounded-l-full bg-[#f7e9f0]" : finSel ? "rounded-r-full bg-[#f7e9f0]" : ""}`}>
                      <button
                        type="button"
                        data-jour={i}
                        disabled={!actif}
                        onClick={() => toucher(i)}
                        aria-label={`${numero} ${m.titre}${j?.libre && j.prix != null ? `, ${j.prix} euros` : barre ? ", indisponible" : ""}`}
                        aria-pressed={choisi}
                        className={`mx-auto flex h-[3.25rem] w-full max-w-[3.25rem] flex-col items-center justify-center rounded-full leading-none transition-colors ${choisi ? "bg-[#660033] text-white" : actif ? "text-[#222222] active:bg-[#f1f1f1]" : "text-[#c4c4c4]"}`}
                      >
                        <span className={`text-[0.9375rem] font-semibold ${barre || hors ? "line-through decoration-1" : ""}`}>{numero}</span>
                        {!hors && j?.libre && j.prix != null ? (
                          <span className={`mt-1 text-[0.625rem] font-semibold tabular-nums ${choisi ? "text-white/90" : !actif ? "text-[#c4c4c4]" : niveau === "bas" ? "text-[#0a7d3c]" : niveau === "haut" ? "text-[#c8102e]" : "text-[#8a8a8a]"}`}>{j.prix}€</span>
                        ) : <span className="mt-1 h-[0.625rem]" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="shrink-0 space-y-3 border-t border-[#ebebeb] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-center justify-between gap-3">
            <p className={`min-w-0 text-sm ${aide ? "font-medium text-[#c8102e]" : complet ? "font-semibold text-[#222222]" : "text-[#6a6a6a]"}`} aria-live="polite">{aide ?? resume}</p>
            {complet && estimation != null ? <p className="shrink-0 text-sm font-semibold text-[#660033]">{props.unique ? "" : "dès "}{euro(estimation)}</p> : null}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#222222]">Voyageurs</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Un voyageur de moins" disabled={voyageurs <= 1} onClick={() => setVoyageurs((v) => Math.max(1, v - 1))} className="inline-flex size-10 items-center justify-center rounded-full border border-[#dddddd] text-[#222222] active:bg-[#f1f1f1] disabled:opacity-35"><Minus className="size-4" /></button>
              <span className="w-9 text-center text-base font-semibold tabular-nums" aria-live="polite">{voyageurs}</span>
              <button type="button" aria-label="Un voyageur de plus" disabled={voyageurs >= props.capaciteMax} onClick={() => setVoyageurs((v) => Math.min(props.capaciteMax, v + 1))} className="inline-flex size-10 items-center justify-center rounded-full border border-[#dddddd] text-[#222222] active:bg-[#f1f1f1] disabled:opacity-35"><Plus className="size-4" /></button>
            </div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => { setArrivee(null); setDepart(null); setAide(null); }} className="h-12 px-2 text-sm font-semibold text-[#222222] underline underline-offset-4 disabled:opacity-35" disabled={arrivee == null}>Effacer</button>
            <button
              type="button"
              disabled={arrivee != null && depart == null}
              onClick={() => props.onValider({ arrivee: complet ? ajouterJours(debut, arrivee!) : "", depart: complet ? ajouterJours(debut, depart!) : "", voyageurs })}
              className="h-12 flex-1 rounded-2xl bg-[#660033] text-base font-semibold text-white transition-opacity active:opacity-90 disabled:opacity-40"
            >
              {complet ? props.libelle : arrivee == null ? "Continuer sans dates" : "Choisissez le départ"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
