"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BedDouble, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Minus, Plus, SlidersHorizontal, Users, X } from "lucide-react";
import { HebergementCalendrier } from "@/components/app/hebergement-calendrier";
import { chargerOffres, type OffreLite } from "@/lib/actions/hebergement";
import { prixPlancher, type CalendrierPublic } from "@/lib/hebergement-calendrier";
import { correspond, OPTIONS_HEBERGEMENT, REMISE_DIRECT_POURCENTAGE, verifierSejour, type OptionId } from "@/lib/hebergement-regles";

export type CarteHebergement = { id: string; type: "villa" | "appartement"; nom: string; resume: string; chambres: number; capacite: number; options: OptionId[]; photos: string[] };

const euro = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;
const jourMois = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

// Photos d'une carte : on ne charge que la photo affichée et la suivante, le reste arrive quand le
// voyageur fait défiler (sinon 8 photos × chaque logement se téléchargent dès l'ouverture).
function Carrousel({ photos, nom, prioritaire }: { photos: string[]; nom: string; prioritaire: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [vues, setVues] = useState(1);
  const total = photos.length;
  function aller(e: React.MouseEvent, delta: number) {
    e.preventDefault();
    e.stopPropagation();
    const el = ref.current;
    if (el) el.scrollTo({ left: el.clientWidth * Math.max(0, Math.min(total - 1, i + delta)), behavior: "smooth" });
  }
  function defile(e: React.UIEvent<HTMLDivElement>) {
    const k = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
    setI(k);
    setVues((v) => Math.max(v, k + 2));
  }
  if (total === 0) return <div className="aspect-[4/3] w-full bg-[#f1f1f1]" />;
  return (
    <div className="group relative" onPointerEnter={() => setVues((v) => Math.max(v, 2))}>
      <div ref={ref} onScroll={defile} className="flex aspect-[4/3] w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain bg-[#f1f1f1] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {photos.map((u, k) =>
          k < Math.max(vues, 2) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt={k === 0 ? nom : ""} loading={prioritaire && k === 0 ? "eager" : "lazy"} decoding="async" draggable={false} className="size-full shrink-0 snap-center object-cover" />
          ) : (
            <div key={u} className="size-full shrink-0 snap-center" />
          )
        )}
      </div>
      {total > 1 ? (
        <>
          {i > 0 ? <button type="button" aria-label="Photo précédente" onClick={(e) => aller(e, -1)} className="absolute left-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow group-hover:flex"><ChevronLeft className="size-4" /></button> : null}
          {i < total - 1 ? <button type="button" aria-label="Photo suivante" onClick={(e) => aller(e, 1)} className="absolute right-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow group-hover:flex"><ChevronRight className="size-4" /></button> : null}
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[0.6875rem] font-medium tabular-nums text-white">{i + 1}/{total}</span>
        </>
      ) : null}
    </div>
  );
}

function Carte({ h, offre, chargement, query, indice, plancher }: { h: CarteHebergement; offre: OffreLite | undefined; chargement: boolean; query: string; indice: number; plancher: number | null }) {
  const libelles = h.options.map((o) => OPTIONS_HEBERGEMENT.find((x) => x.id === o)?.libelle).filter(Boolean).slice(0, 3);
  const economie = offre?.total != null && offre.plateforme ? Math.round(((offre.plateforme - offre.total) / offre.plateforme) * 100) : 0;
  return (
    <Link href={`/hebergements/${h.id}${query}`} className="block overflow-hidden rounded-2xl bg-white transition-shadow hover:shadow-lg active:opacity-95" style={{ WebkitTapHighlightColor: "transparent" }}>
      <div className="relative overflow-hidden rounded-2xl">
        <Carrousel photos={h.photos} nom={h.nom} prioritaire={indice < 2} />
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#222222]">{h.type === "villa" ? "Villa" : "Appartement"}</span>
        {economie > 0 ? <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#660033] px-3 py-1 text-xs font-semibold text-white">-{economie} %</span> : null}
      </div>
      <div className="flex items-start justify-between gap-3 px-1 pb-2 pt-3">
        <div className="min-w-0 space-y-1">
          <h2 className="truncate text-[1.0625rem] font-semibold leading-tight text-[#222222]">{h.nom}</h2>
          <p className="flex items-center gap-3 text-sm text-[#6a6a6a]">
            <span className="inline-flex items-center gap-1"><BedDouble className="size-4" />{h.chambres} ch.</span>
            <span className="inline-flex items-center gap-1"><Users className="size-4" />{h.capacite} voyageurs</span>
          </p>
          {libelles.length > 0 ? <p className="truncate text-sm text-[#6a6a6a]">{libelles.join(" · ")}</p> : null}
        </div>
        <div className="shrink-0 text-right text-[#222222]">
          {chargement ? (
            <div className="ml-auto h-10 w-20 animate-pulse rounded-lg bg-[#eeeeee]" />
          ) : offre ? (
            offre.total != null ? (
              <>
                {offre.plateforme ? <p className="text-xs leading-tight text-[#929292] line-through">{euro(offre.plateforme)}</p> : null}
                <p className="text-lg font-semibold leading-tight">{euro(offre.total)}</p>
                <p className="text-xs text-[#6a6a6a]">{offre.nuits} nuit{offre.nuits > 1 ? "s" : ""}</p>
              </>
            ) : (
              <p className="text-sm text-[#6a6a6a]">Prix sur demande</p>
            )
          ) : plancher != null ? (
            <>
              <p className="text-xs leading-tight text-[#6a6a6a]">dès</p>
              <p className="text-lg font-semibold leading-tight">{euro(plancher)}</p>
              <p className="text-xs text-[#6a6a6a]">la nuit</p>
            </>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

function Interrupteur({ actif, onChange, libelle }: { actif: boolean; onChange: () => void; libelle: string }) {
  return (
    <button type="button" role="switch" aria-checked={actif} onClick={onChange} className="flex h-12 w-full items-center justify-between gap-4 text-left">
      <span className="text-[0.9375rem] text-[#222222]">{libelle}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${actif ? "bg-[#660033]" : "bg-[#d9d9d9]"}`}>
        <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform ${actif ? "translate-x-[1.375rem]" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

const TYPES = [
  { id: "", libelle: "Tout" },
  { id: "villa", libelle: "Villas" },
  { id: "appartement", libelle: "Appartements" },
] as const;

export function HebergementExplorateur(props: { hebergements: CarteHebergement[]; calendrier: CalendrierPublic; aujourdhui: string; envoye?: boolean; initial: { arrivee: string; depart: string; voyageurs: string; code: string; type: string; options: string[] } }) {
  const [arrivee, setArrivee] = useState(props.initial.arrivee);
  const [depart, setDepart] = useState(props.initial.depart);
  const [voyageurs, setVoyageurs] = useState(props.initial.voyageurs);
  const [code, setCode] = useState(props.initial.code);
  const [type, setType] = useState<"" | "villa" | "appartement">(props.initial.type === "villa" || props.initial.type === "appartement" ? props.initial.type : "");
  const [chambres, setChambres] = useState(0);
  const [options, setOptions] = useState<OptionId[]>(props.initial.options as OptionId[]);
  const [feuille, setFeuille] = useState(false);
  const [calendrier, setCalendrier] = useState(false);
  const [merci, setMerci] = useState(Boolean(props.envoye));
  const [resultat, setResultat] = useState<{ cle: string; offres: Record<string, OffreLite> | null; promo: number } | null>(null);

  const sejour = verifierSejour(arrivee, depart, props.aujourdhui);
  const datesOk = sejour.ok;
  // Le résultat n'est valable que pour les dates et le code demandés : sinon on attend (squelettes).
  const cleRecherche = `${arrivee}|${depart}|${code}`;
  const chargement = datesOk && resultat?.cle !== cleRecherche;
  const offres = datesOk && resultat?.cle === cleRecherche ? resultat.offres : null;
  const promo = offres ? resultat?.promo ?? 0 : 0;

  // L'adresse suit les choix, sans recharger la page : le lien partagé retrouve la même recherche.
  useEffect(() => {
    const q = new URLSearchParams();
    if (datesOk) { q.set("arrivee", arrivee); q.set("depart", depart); }
    if (voyageurs) q.set("voyageurs", voyageurs);
    if (code) q.set("code", code);
    if (type) q.set("type", type);
    for (const o of options) q.append("opt", o);
    window.history.replaceState(null, "", q.toString() ? `?${q}` : window.location.pathname);
  }, [arrivee, depart, datesOk, voyageurs, code, type, options]);

  // Disponibilités et prix : seulement quand les dates changent (les filtres, eux, sont instantanés).
  useEffect(() => {
    if (!datesOk) return;
    let annule = false;
    const t = setTimeout(async () => {
      const r = await chargerOffres({ arrivee, depart, code }).catch(() => ({ ok: false as const }));
      if (!annule) setResultat({ cle: `${arrivee}|${depart}|${code}`, offres: r.ok ? r.offres : null, promo: r.ok ? r.promo : 0 });
    }, 150);
    return () => { annule = true; clearTimeout(t); };
  }, [arrivee, depart, code, datesOk]);

  useEffect(() => {
    if (!merci) return;
    const t = setTimeout(() => setMerci(false), 9000);
    return () => clearTimeout(t);
  }, [merci]);

  const liste = useMemo(() => {
    const n = Number(voyageurs) || null;
    return props.hebergements.filter((h) => {
      if (!correspond({ ...h }, { type: type || null, chambresMin: chambres || null, voyageurs: n, options })) return false;
      const o = offres?.[h.id];
      return !(datesOk && o && o.verifie && !o.disponible);
    });
  }, [props.hebergements, type, chambres, voyageurs, options, offres, datesOk]);

  // Calendrier : les logements qui passent les filtres (hors voyageurs, réglés dans le panneau).
  const pourCalendrier = useMemo(() => {
    const ids = new Set(props.hebergements.filter((h) => correspond({ ...h }, { type: type || null, chambresMin: chambres || null, voyageurs: null, options })).map((h) => h.id));
    return props.calendrier.logements.filter((l) => ids.has(l.id));
  }, [props.hebergements, props.calendrier.logements, type, chambres, options]);
  const capacites = useMemo(() => Object.fromEntries(props.hebergements.map((h) => [h.id, h.capacite])), [props.hebergements]);
  const capaciteMax = useMemo(() => Math.max(2, ...props.hebergements.map((h) => h.capacite)), [props.hebergements]);
  const planchers = useMemo(() => Object.fromEntries(props.calendrier.logements.map((l) => [l.id, prixPlancher(l)])), [props.calendrier.logements]);

  const nbFiltres = (chambres ? 1 : 0) + options.length + (code ? 1 : 0);
  const query = (() => {
    const q = new URLSearchParams();
    if (datesOk) { q.set("arrivee", arrivee); q.set("depart", depart); }
    if (voyageurs) q.set("voyageurs", voyageurs);
    if (code) q.set("code", code);
    return q.toString() ? `?${q}` : "";
  })();
  const basculer = (o: OptionId) => setOptions((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]));
  const reinitialiser = () => { setChambres(0); setOptions([]); setCode(""); };
  const nbVoyageurs = Number(voyageurs) || 2;

  return (
    <>
      <div className="sticky top-0 z-30 border-b border-[#ebebeb] bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setCalendrier(true)} className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-[#e2e2e2] bg-white px-3 text-left shadow-[0_2px_10px_rgba(0,0,0,0.06)] active:bg-[#f7f7f7]">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f7e9f0] text-[#660033]"><CalendarDays className="size-[1.125rem]" /></span>
              <span className="min-w-0">
                <span className="block truncate text-[0.9375rem] font-semibold text-[#222222]">{datesOk ? `${jourMois(arrivee)} → ${jourMois(depart)}` : "Quand venez-vous ?"}</span>
                <span className="block truncate text-xs text-[#6a6a6a]">{datesOk ? `${sejour.nuits} nuit${sejour.nuits > 1 ? "s" : ""} · ` : "Dates · "}{nbVoyageurs} voyageur{nbVoyageurs > 1 ? "s" : ""}</span>
              </span>
            </button>
            <button type="button" onClick={() => setFeuille(true)} aria-label={`Filtres${nbFiltres > 0 ? ` (${nbFiltres})` : ""}`} className={`relative inline-flex size-14 shrink-0 items-center justify-center rounded-2xl border bg-white active:bg-[#f7f7f7] ${nbFiltres > 0 ? "border-[#660033] text-[#660033]" : "border-[#e2e2e2] text-[#222222]"}`}>
              <SlidersHorizontal className="size-5" />
              {nbFiltres > 0 ? <span className="absolute -right-1 -top-1 inline-flex size-5 items-center justify-center rounded-full bg-[#660033] text-[0.6875rem] font-semibold text-white">{nbFiltres}</span> : null}
            </button>
          </div>
          <div role="tablist" aria-label="Type d'hébergement" className="grid grid-cols-3 rounded-xl bg-[#f3f3f3] p-1">
            {TYPES.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={type === t.id} onClick={() => setType(t.id)} className={`h-9 rounded-lg text-sm font-semibold transition-colors ${type === t.id ? "bg-white text-[#222222] shadow-sm" : "text-[#6a6a6a]"}`}>{t.libelle}</button>
            ))}
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-4 pb-20 pt-4">
        {merci ? (
          <div className="mb-4 flex items-start gap-3 rounded-2xl bg-[#f7e9f0] p-4" role="status">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#660033]" />
            <p className="min-w-0 flex-1 text-sm text-[#222222]"><span className="font-semibold">Demande envoyée.</span> Notre équipe vous répond très vite, sur WhatsApp ou par e-mail. Aucun paiement pour l&apos;instant.</p>
            <button type="button" aria-label="Fermer" onClick={() => setMerci(false)} className="-m-2 inline-flex size-9 items-center justify-center text-[#660033]"><X className="size-4" /></button>
          </div>
        ) : null}
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm text-[#6a6a6a]" aria-live="polite">
            {chargement ? "Recherche des disponibilités..." : `${liste.length} hébergement${liste.length > 1 ? "s" : ""}${datesOk && offres ? ` disponible${liste.length > 1 ? "s" : ""}` : ""}`}
          </p>
          {promo > 0 ? <p className="text-sm font-medium text-[#660033]">Code appliqué : -{promo} % en plus</p> : !datesOk ? <button type="button" onClick={() => setCalendrier(true)} className="text-sm font-semibold text-[#660033] underline underline-offset-4">Choisir mes dates</button> : null}
        </div>
        {liste.length === 0 && !chargement ? (
          <div className="rounded-2xl bg-[#f7f7f7] p-8 text-center">
            <p className="font-semibold text-[#222222]">Aucun hébergement ne correspond</p>
            <p className="mt-1 text-sm text-[#6a6a6a]">Essayez d&apos;autres dates ou retirez un filtre.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => setCalendrier(true)} className="h-11 rounded-xl bg-[#660033] px-5 text-sm font-semibold text-white">Changer de dates</button>
              {nbFiltres > 0 || type ? <button type="button" onClick={() => { reinitialiser(); setType(""); }} className="h-11 rounded-xl border border-[#222222] px-5 text-sm font-semibold">Retirer les filtres</button> : null}
            </div>
          </div>
        ) : (
          <div className={`grid gap-x-5 gap-y-7 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${chargement ? "opacity-70" : ""}`}>
            {liste.map((h, k) => <Carte key={h.id} h={h} offre={datesOk ? offres?.[h.id] : undefined} chargement={chargement && datesOk} query={query} indice={k} plancher={planchers[h.id] ?? null} />)}
          </div>
        )}
      </section>

      {calendrier ? (
        <HebergementCalendrier
          onFermer={() => setCalendrier(false)}
          onValider={(c) => { setArrivee(c.arrivee); setDepart(c.depart); setVoyageurs(String(c.voyageurs)); setCalendrier(false); window.scrollTo({ top: 0 }); }}
          debut={props.calendrier.debut}
          jours={props.calendrier.jours}
          logements={pourCalendrier}
          capacites={capacites}
          arrivee={datesOk ? arrivee : ""}
          depart={datesOk ? depart : ""}
          voyageurs={nbVoyageurs}
          capaciteMax={capaciteMax}
          libelle="Voir les hébergements"
        />
      ) : null}

      {feuille ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Filtres">
          <button type="button" aria-label="Fermer" onClick={() => setFeuille(false)} className="absolute inset-0 animate-[heb-voile_.2s_ease-out] bg-black/45" />
          <div className="relative flex max-h-[86dvh] w-full max-w-md animate-[heb-monte_.32s_cubic-bezier(.2,.8,.2,1)] flex-col rounded-t-[1.75rem] bg-white sm:rounded-[1.75rem]">
            <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[#dddddd] sm:hidden" />
            <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
              <h2 className="text-lg font-semibold text-[#222222]">Filtres</h2>
              <button type="button" aria-label="Fermer" onClick={() => setFeuille(false)} className="inline-flex size-10 items-center justify-center rounded-full bg-[#f4f4f4] active:bg-[#e9e9e9]"><X className="size-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2">
              <div className="flex h-14 items-center justify-between border-b border-[#f0f0f0]">
                <span className="text-[0.9375rem] font-medium text-[#222222]">Chambres</span>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Une chambre de moins" disabled={chambres === 0} onClick={() => setChambres((n) => Math.max(0, n - 1))} className="inline-flex size-10 items-center justify-center rounded-full border border-[#dddddd] active:bg-[#f1f1f1] disabled:opacity-35"><Minus className="size-4" /></button>
                  <span className="w-16 text-center text-[0.9375rem] font-semibold">{chambres === 0 ? "Toutes" : `${chambres} et +`}</span>
                  <button type="button" aria-label="Une chambre de plus" disabled={chambres >= 5} onClick={() => setChambres((n) => Math.min(5, n + 1))} className="inline-flex size-10 items-center justify-center rounded-full border border-[#dddddd] active:bg-[#f1f1f1] disabled:opacity-35"><Plus className="size-4" /></button>
                </div>
              </div>
              <div className="divide-y divide-[#f0f0f0] border-b border-[#f0f0f0]">
                {OPTIONS_HEBERGEMENT.map((o) => <Interrupteur key={o.id} libelle={o.libelle} actif={options.includes(o.id)} onChange={() => basculer(o.id)} />)}
              </div>
              <label className="block py-4 text-[0.9375rem] font-medium text-[#222222]">Code promo (facultatif)
                <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" className="mt-2 h-12 w-full rounded-xl border border-[#dddddd] bg-white px-3 text-base font-normal text-[#222222] outline-none focus:border-[#660033]" />
              </label>
            </div>
            <div className="flex shrink-0 gap-3 border-t border-[#ebebeb] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              <button type="button" onClick={reinitialiser} disabled={nbFiltres === 0} className="h-12 px-2 text-sm font-semibold text-[#222222] underline underline-offset-4 disabled:opacity-35">Effacer</button>
              <button type="button" onClick={() => setFeuille(false)} className="h-12 flex-1 rounded-2xl bg-[#660033] text-base font-semibold text-white active:opacity-90">Voir {liste.length} hébergement{liste.length > 1 ? "s" : ""}</button>
            </div>
          </div>
        </div>
      ) : null}
      <p className="sr-only">Remise directe {REMISE_DIRECT_POURCENTAGE} %</p>
    </>
  );
}
