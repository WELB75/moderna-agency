"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Grid2x2, X } from "lucide-react";

// Photos d'une fiche (Kamel, 2026-12-23 : « il faut qu'il ait vraiment toutes les photos ») :
// carrousel bord à bord avec compteur, bouton « Toutes les photos » qui ouvre la grille, et chaque
// photo s'ouvre en plein écran, à faire défiler au doigt.

function fige() {
  const avant = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  return () => { document.body.style.overflow = avant; };
}

function PleinEcran({ photos, nom, depart, onFermer }: { photos: string[]; nom: string; depart: number; onFermer: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(depart);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = el.clientWidth * depart;
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
      if (e.key === "ArrowRight") ref.current?.scrollBy({ left: ref.current.clientWidth, behavior: "smooth" });
      if (e.key === "ArrowLeft") ref.current?.scrollBy({ left: -ref.current.clientWidth, behavior: "smooth" });
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [depart, onFermer]);
  const aller = (delta: number) => ref.current?.scrollBy({ left: delta * ref.current.clientWidth, behavior: "smooth" });
  return (
    <div className="fixed inset-0 z-[70] flex animate-[heb-voile_.18s_ease-out] flex-col bg-black" role="dialog" aria-modal="true" aria-label={`Photos de ${nom}`}>
      <div className="flex shrink-0 items-center justify-between px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <button type="button" aria-label="Fermer" onClick={onFermer} className="inline-flex size-11 items-center justify-center rounded-full bg-white/15 active:bg-white/25"><X className="size-5" /></button>
        <span className="text-sm font-medium tabular-nums">{i + 1} / {photos.length}</span>
        <span className="size-11" />
      </div>
      <div ref={ref} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {photos.map((u, k) => (
          <div key={u} className="flex size-full shrink-0 snap-center items-center justify-center">
            {Math.abs(k - i) <= 1 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={u} alt={`${nom}, photo ${k + 1}`} className="max-h-full max-w-full object-contain" draggable={false} />
            ) : null}
          </div>
        ))}
      </div>
      <div className="hidden shrink-0 justify-center gap-3 pb-5 pt-3 sm:flex">
        <button type="button" aria-label="Photo précédente" onClick={() => aller(-1)} disabled={i === 0} className="inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white disabled:opacity-30"><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Photo suivante" onClick={() => aller(1)} disabled={i === photos.length - 1} className="inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white disabled:opacity-30"><ChevronRight className="size-5" /></button>
      </div>
      <div className="h-[env(safe-area-inset-bottom)] shrink-0 sm:hidden" />
    </div>
  );
}

export function HebergementGalerie({ photos, nom }: { photos: string[]; nom: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [vues, setVues] = useState(2);
  const [grille, setGrille] = useState(false);
  const [plein, setPlein] = useState<number | null>(null);
  const ouvert = grille || plein != null;
  useEffect(() => (ouvert ? fige() : undefined), [ouvert]);

  if (photos.length === 0) return null;
  return (
    <>
      <div className="relative sm:px-4 sm:pt-4">
        <div
          ref={ref}
          onScroll={(e) => { const k = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); setI(k); setVues((v) => Math.max(v, k + 2)); }}
          className="flex aspect-[4/3] w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain bg-[#f1f1f1] [scrollbar-width:none] sm:aspect-[16/10] sm:rounded-2xl [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((u, k) => (
            <button key={u} type="button" onClick={() => setPlein(k)} aria-label={`Agrandir la photo ${k + 1}`} className="size-full shrink-0 snap-center">
              {k < vues ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={u} alt={k === 0 ? nom : ""} loading={k === 0 ? "eager" : "lazy"} decoding="async" draggable={false} className="size-full object-cover" />
              ) : null}
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium tabular-nums text-white sm:left-7 sm:top-7">{i + 1} / {photos.length}</span>
        {photos.length > 1 ? (
          <button type="button" onClick={() => setGrille(true)} className="absolute bottom-3 right-3 inline-flex h-10 items-center gap-2 rounded-full bg-white/95 px-4 text-sm font-semibold text-[#222222] shadow-md active:bg-white sm:bottom-7 sm:right-7">
            <Grid2x2 className="size-4" />{photos.length} photos
          </button>
        ) : null}
      </div>

      {grille ? (
        <div className="fixed inset-0 z-[60] flex animate-[heb-monte_.3s_cubic-bezier(.2,.8,.2,1)] flex-col bg-white" role="dialog" aria-modal="true" aria-label={`Toutes les photos de ${nom}`}>
          <div className="flex shrink-0 items-center gap-3 border-b border-[#ebebeb] px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button type="button" aria-label="Fermer" onClick={() => setGrille(false)} className="inline-flex size-11 items-center justify-center rounded-full bg-[#f4f4f4] active:bg-[#e9e9e9]"><X className="size-5" /></button>
            <p className="min-w-0 truncate text-base font-semibold text-[#222222]">{nom} <span className="font-normal text-[#6a6a6a]">· {photos.length} photos</span></p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto grid max-w-3xl grid-cols-2 gap-1.5 p-1.5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {photos.map((u, k) => (
                <button key={u} type="button" onClick={() => setPlein(k)} aria-label={`Agrandir la photo ${k + 1}`} className={`overflow-hidden rounded-lg bg-[#f1f1f1] ${k % 3 === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      {plein != null ? <PleinEcran photos={photos} nom={nom} depart={plein} onFermer={() => setPlein(null)} /> : null}
    </>
  );
}
