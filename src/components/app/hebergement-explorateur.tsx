"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BedDouble, ChevronLeft, ChevronRight, SlidersHorizontal, Users, X } from "lucide-react";
import { chargerOffres, type OffreLite } from "@/lib/actions/hebergement";
import { correspond, OPTIONS_HEBERGEMENT, REMISE_DIRECT_POURCENTAGE, verifierSejour, type OptionId } from "@/lib/hebergement-regles";

export type CarteHebergement = { id: string; type: "villa" | "appartement"; nom: string; resume: string; chambres: number; capacite: number; options: OptionId[]; photos: string[] };

const euro = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;
const champ = "h-12 w-full rounded-xl border border-[#dddddd] bg-white px-3 text-base text-[#222222] outline-none focus:border-[#660033]";

function TuileDate({ libelle, valeur, min, onChange }: { libelle: string; valeur: string; min: string; onChange: (v: string) => void }) {
  const texte = valeur ? new Date(`${valeur}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }) : null;
  return (
    <label className="relative block h-14 min-w-0 overflow-hidden rounded-2xl border border-[#dddddd] bg-white px-3 py-2 active:bg-[#f7f7f7]">
      <span className="block text-[0.6875rem] font-semibold text-[#6a6a6a]">{libelle}</span>
      <span className={`block truncate text-[0.9375rem] ${texte ? "font-semibold text-[#222222]" : "text-[#929292]"}`}>{texte ?? "Choisir"}</span>
      <input type="date" value={valeur} min={min} onChange={(e) => onChange(e.target.value)} aria-label={libelle} className="absolute inset-0 size-full cursor-pointer opacity-0" />
    </label>
  );
}

function Carrousel({ photos, nom, prioritaire }: { photos: string[]; nom: string; prioritaire: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const total = Math.min(photos.length, 8);
  function aller(e: React.MouseEvent, delta: number) {
    e.preventDefault();
    e.stopPropagation();
    const el = ref.current;
    if (el) el.scrollTo({ left: el.clientWidth * Math.max(0, Math.min(total - 1, i + delta)), behavior: "smooth" });
  }
  if (total === 0) return <div className="aspect-[4/3] w-full bg-[#f1f1f1]" />;
  return (
    <div className="group relative">
      <div ref={ref} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="flex aspect-[4/3] w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain bg-[#f1f1f1] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {photos.slice(0, total).map((u, k) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt={k === 0 ? nom : ""} loading={prioritaire && k === 0 ? "eager" : "lazy"} decoding="async" draggable={false} className="size-full shrink-0 snap-center object-cover" />
        ))}
      </div>
      {total > 1 ? (
        <>
          {i > 0 ? <button type="button" aria-label="Photo précédente" onClick={(e) => aller(e, -1)} className="absolute left-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow group-hover:flex"><ChevronLeft className="size-4" /></button> : null}
          {i < total - 1 ? <button type="button" aria-label="Photo suivante" onClick={(e) => aller(e, 1)} className="absolute right-2 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow group-hover:flex"><ChevronRight className="size-4" /></button> : null}
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1">
            {photos.slice(0, total).map((_, k) => <span key={k} className={`size-1.5 rounded-full ${k === i ? "bg-white" : "bg-white/55"}`} />)}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Carte({ h, offre, chargement, query, indice }: { h: CarteHebergement; offre: OffreLite | undefined; chargement: boolean; query: string; indice: number }) {
  const libelles = h.options.map((o) => OPTIONS_HEBERGEMENT.find((x) => x.id === o)?.libelle).filter(Boolean).slice(0, 3);
  const economie = offre?.total != null && offre.plateforme ? Math.round(((offre.plateforme - offre.total) / offre.plateforme) * 100) : 0;
  return (
    <Link href={`/hebergements/${h.id}${query}`} className="block overflow-hidden rounded-2xl bg-white transition-shadow hover:shadow-lg active:opacity-95" style={{ WebkitTapHighlightColor: "transparent" }}>
      <div className="relative overflow-hidden rounded-2xl">
        <Carrousel photos={h.photos} nom={h.nom} prioritaire={indice < 2} />
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#222222]">{h.type === "villa" ? "Villa" : "Appartement"}</span>
        {economie > 0 ? <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#660033] px-3 py-1 text-xs font-semibold text-white">-{economie} %</span> : null}
      </div>
      <div className="space-y-1 px-1 pb-2 pt-3">
        <h2 className="text-[1.0625rem] font-semibold leading-tight text-[#222222]">{h.nom}</h2>
        <p className="flex items-center gap-3 text-sm text-[#6a6a6a]">
          <span className="inline-flex items-center gap-1"><BedDouble className="size-4" />{h.chambres} ch.</span>
          <span className="inline-flex items-center gap-1"><Users className="size-4" />{h.capacite} voyageurs</span>
        </p>
        {libelles.length > 0 ? <p className="truncate text-sm text-[#6a6a6a]">{libelles.join(" · ")}</p> : null}
        <div className="pt-1 text-[#222222]">
          {chargement ? (
            <div className="h-6 w-40 animate-pulse rounded bg-[#eeeeee]" />
          ) : offre ? (
            offre.total != null ? (
              <p>
                {offre.plateforme ? <span className="mr-1.5 text-sm text-[#929292] line-through">{euro(offre.plateforme)}</span> : null}
                <span className="text-lg font-semibold">{euro(offre.total)}</span>
                <span className="text-sm text-[#6a6a6a]"> · {offre.nuits} nuit{offre.nuits > 1 ? "s" : ""}</span>
              </p>
            ) : (
              <p className="text-sm text-[#6a6a6a]">Prix sur demande</p>
            )
          ) : (
            <p className="text-sm font-medium text-[#660033]">Choisissez vos dates pour voir le prix</p>
          )}
        </div>
      </div>
    </Link>
  );
}

export function HebergementExplorateur(props: { hebergements: CarteHebergement[]; aujourdhui: string; initial: { arrivee: string; depart: string; voyageurs: string; code: string; type: string; options: string[] } }) {
  const [arrivee, setArrivee] = useState(props.initial.arrivee);
  const [depart, setDepart] = useState(props.initial.depart);
  const [voyageurs, setVoyageurs] = useState(props.initial.voyageurs);
  const [code, setCode] = useState(props.initial.code);
  const [type, setType] = useState<"" | "villa" | "appartement">(props.initial.type === "villa" || props.initial.type === "appartement" ? props.initial.type : "");
  const [chambres, setChambres] = useState(0);
  const [options, setOptions] = useState<OptionId[]>(props.initial.options as OptionId[]);
  const [feuille, setFeuille] = useState(false);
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
    }, 350);
    return () => { annule = true; clearTimeout(t); };
  }, [arrivee, depart, code, datesOk]);

  const liste = useMemo(() => {
    const n = Number(voyageurs) || null;
    return props.hebergements.filter((h) => {
      if (!correspond({ ...h }, { type: type || null, chambresMin: chambres || null, voyageurs: n, options })) return false;
      const o = offres?.[h.id];
      return !(datesOk && o && o.verifie && !o.disponible);
    });
  }, [props.hebergements, type, chambres, voyageurs, options, offres, datesOk]);

  const nbFiltres = (type ? 1 : 0) + (chambres ? 1 : 0) + options.length;
  const query = (() => {
    const q = new URLSearchParams();
    if (datesOk) { q.set("arrivee", arrivee); q.set("depart", depart); }
    if (voyageurs) q.set("voyageurs", voyageurs);
    if (code) q.set("code", code);
    return q.toString() ? `?${q}` : "";
  })();
  const basculer = (o: OptionId) => setOptions((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]));
  const reinitialiser = () => { setType(""); setChambres(0); setOptions([]); };

  const puce = (actif: boolean) => `inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${actif ? "border-[#660033] bg-[#660033] text-white" : "border-[#dddddd] bg-white text-[#222222]"}`;

  return (
    <>
      <div className="sticky top-0 z-30 border-b border-[#ebebeb] bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <TuileDate libelle="Arrivée" valeur={arrivee} min={props.aujourdhui} onChange={(v) => { setArrivee(v); if (depart && v >= depart) setDepart(""); }} />
            <TuileDate libelle="Départ" valeur={depart} min={arrivee || props.aujourdhui} onChange={setDepart} />
            <div className="flex h-14 items-center rounded-2xl border border-[#dddddd] bg-white px-1">
              <button type="button" aria-label="Un voyageur de moins" onClick={() => setVoyageurs(String(Math.max(1, (Number(voyageurs) || 2) - 1)))} className="inline-flex size-10 items-center justify-center rounded-full text-lg active:bg-[#f1f1f1]">&minus;</button>
              <div className="min-w-9 text-center leading-tight"><span className="block text-base font-semibold">{Number(voyageurs) || 2}</span><span className="block text-[0.625rem] text-[#6a6a6a]">voyageurs</span></div>
              <button type="button" aria-label="Un voyageur de plus" onClick={() => setVoyageurs(String(Math.min(40, (Number(voyageurs) || 2) + 1)))} className="inline-flex size-10 items-center justify-center rounded-full text-lg active:bg-[#f1f1f1]">+</button>
            </div>
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button type="button" onClick={() => setFeuille(true)} aria-label="Filtres" className={`${puce(nbFiltres > 0)} gap-2`}>
              <SlidersHorizontal className="size-4" />Filtres{nbFiltres > 0 ? <span className="inline-flex size-5 items-center justify-center rounded-full bg-white text-xs text-[#660033]">{nbFiltres}</span> : null}
            </button>
            <button type="button" className={puce(type === "villa")} onClick={() => setType(type === "villa" ? "" : "villa")}>Villas</button>
            <button type="button" className={puce(type === "appartement")} onClick={() => setType(type === "appartement" ? "" : "appartement")}>Appartements</button>
            {OPTIONS_HEBERGEMENT.slice(0, 7).map((o) => <button key={o.id} type="button" className={puce(options.includes(o.id))} onClick={() => basculer(o.id)}>{o.libelle}</button>)}
          </div>
          {arrivee && depart && !datesOk ? <p className="text-sm text-[#c13515]">Le départ doit être après l&apos;arrivée.</p> : null}
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-4 pb-20 pt-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm text-[#6a6a6a]" aria-live="polite">
            {chargement ? "Recherche des disponibilités..." : `${liste.length} hébergement${liste.length > 1 ? "s" : ""}${datesOk && offres ? ` disponible${liste.length > 1 ? "s" : ""}` : ""}`}
          </p>
          {promo > 0 ? <p className="text-sm font-medium text-[#660033]">Code appliqué : -{promo} % en plus</p> : null}
        </div>
        {liste.length === 0 && !chargement ? (
          <div className="rounded-2xl bg-[#f7f7f7] p-8 text-center">
            <p className="font-semibold text-[#222222]">Aucun hébergement ne correspond</p>
            <p className="mt-1 text-sm text-[#6a6a6a]">Essayez d&apos;autres dates ou retirez un filtre.</p>
            {nbFiltres > 0 ? <button type="button" onClick={reinitialiser} className="mt-4 h-11 rounded-xl border border-[#222222] px-5 text-sm font-semibold">Retirer les filtres</button> : null}
          </div>
        ) : (
          <div className={`grid gap-x-5 gap-y-8 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${chargement ? "opacity-70" : ""}`}>
            {liste.map((h, k) => <Carte key={h.id} h={h} offre={datesOk ? offres?.[h.id] : undefined} chargement={chargement && datesOk} query={query} indice={k} />)}
          </div>
        )}
      </section>

      {feuille ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setFeuille(false)}>
          <div role="dialog" aria-modal="true" aria-label="Filtres" onClick={(e) => e.stopPropagation()} className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Filtres</h2>
              <button type="button" aria-label="Fermer" onClick={() => setFeuille(false)} className="inline-flex size-10 items-center justify-center rounded-full border border-[#dddddd]"><X className="size-4" /></button>
            </div>
            <div className="mt-5 space-y-6">
              <div>
                <p className="mb-2 text-sm font-semibold">Chambres minimum</p>
                <div className="flex gap-2">{[0, 1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={puce(chambres === n)} onClick={() => setChambres(n)}>{n === 0 ? "Toutes" : `${n}+`}</button>)}</div>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold">Options</p>
                <div className="flex flex-wrap gap-2">{OPTIONS_HEBERGEMENT.map((o) => <button key={o.id} type="button" className={puce(options.includes(o.id))} onClick={() => basculer(o.id)}>{o.libelle}</button>)}</div>
              </div>
              <label className="block text-sm font-semibold">Code promo (facultatif)<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" className={champ + " mt-2 font-normal"} /></label>
            </div>
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={reinitialiser} className="h-12 flex-1 rounded-xl border border-[#dddddd] text-sm font-semibold">Effacer</button>
              <button type="button" onClick={() => setFeuille(false)} className="h-12 flex-[2] rounded-xl bg-[#660033] text-base font-semibold text-white">Voir {liste.length} hébergement{liste.length > 1 ? "s" : ""}</button>
            </div>
          </div>
        </div>
      ) : null}
      <p className="sr-only">Remise directe {REMISE_DIRECT_POURCENTAGE} %</p>
    </>
  );
}
