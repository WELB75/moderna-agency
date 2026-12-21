"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "@/components/app/link";
import { cn } from "@/lib/utils";
import { isNavItemActive, menuLateralPourRole, mobileLabels, type NavItem } from "@/components/app/nav-items";
import type { RoleAcces } from "@/lib/acces-roles";

// Menu complet du téléphone, en tiroir qui sort de la gauche. 2026-12-21, Kamel (capture de l'app
// ChatGPT à l'appui) : « les ... en bas à droite, j'aime pas les icônes avec texte, je préfère
// comme sur l'app ChatGPT : tu glisses vers la droite et ça te sort le menu total, fais exactement
// pareil ». La grille d'icônes de « Plus » est remplacée par ce tiroir :
// - on l'ouvre en glissant le doigt vers la droite n'importe où sur la page (il suit le doigt), ou
//   par le bouton menu de la barre du bas, ou par le logo en haut à gauche ;
// - on le referme en le glissant vers la gauche, en touchant la page à côté, ou par Échap ;
// - dedans : les pages du quotidien en grand, puis le reste par section — tout le menu, une page
//   par ligne.
// Le glissement ne démarre pas : à moins de 24 px du bord gauche (c'est le geste « retour » de
// l'iPhone), dans une zone qui défile de côté (calendrier, carrousels), sur une carte, dans un
// champ, ni quand une fenêtre est ouverte.
// Le tiroir reste dans la page, hors écran, pour pouvoir suivre le doigt dès le premier pixel ;
// fermé, il est inerte et n'a pas le rôle de fenêtre (TirerPourRecharger et ce fichier regardent
// s'il y a une fenêtre ouverte).

export const EVENEMENT_MENU = "sh:ouvrir-menu";

const BORD_SYSTEME = 24;

function glissementPermis(cible: EventTarget | null): boolean {
  let el = cible instanceof Element ? cible : null;
  if (el?.closest("input, textarea, select, [contenteditable='true'], .leaflet-container, [data-sans-tiroir]")) return false;
  while (el && el !== document.body) {
    if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 4) {
      const defilement = getComputedStyle(el).overflowX;
      if (defilement === "auto" || defilement === "scroll") return false;
    }
    el = el.parentElement;
  }
  return true;
}

export function MenuTiroir({ role, ouvert, onOuvert, pastilles }: { role: RoleAcces; ouvert: boolean; onOuvert: (ouvert: boolean) => void; pastilles: Record<string, number> }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tiroir = useRef<HTMLDivElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const etat = useRef(ouvert);
  const [enGlisse, setEnGlisse] = useState(false);
  useEffect(() => {
    etat.current = ouvert;
  }, [ouvert]);

  const { action, principales, secondaires } = menuLateralPourRole(role);

  // Position intermédiaire pendant le glissement (0 = fermé, 1 = ouvert), posée directement sur
  // les éléments : pas de rendu React à chaque mouvement du doigt.
  const poser = useCallback((part: number | null) => {
    const t = tiroir.current;
    const v = voile.current;
    if (!t || !v) return;
    if (part === null) {
      t.style.transition = "";
      t.style.transform = "";
      v.style.transition = "";
      v.style.opacity = "";
      return;
    }
    t.style.transition = "none";
    t.style.transform = `translate3d(${(part - 1) * 100}%, 0, 0)`;
    v.style.transition = "none";
    v.style.opacity = String(part);
  }, []);

  useEffect(() => {
    const telephone = window.matchMedia("(max-width: 767px)");
    let depart: { x: number; y: number; t: number; largeur: number; actif: boolean } | null = null;
    let part = 0;

    function debut(e: TouchEvent) {
      depart = null;
      if (!telephone.matches || e.touches.length !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      if (!etat.current) {
        if (x < BORD_SYSTEME) return;
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        if (!glissementPermis(e.target)) return;
      }
      depart = { x, y, t: e.timeStamp, largeur: tiroir.current?.offsetWidth || 320, actif: false };
    }
    function mouvement(e: TouchEvent) {
      const d = depart;
      if (!d) return;
      const dx = e.touches[0].clientX - d.x;
      const dy = e.touches[0].clientY - d.y;
      if (!d.actif) {
        // Geste plutôt vertical : c'est un défilement, on ne s'en mêle pas.
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          depart = null;
          return;
        }
        const versOuverture = !etat.current && dx > 14 && dx > 1.5 * Math.abs(dy);
        const versFermeture = etat.current && dx < -14 && -dx > 1.5 * Math.abs(dy);
        if (!versOuverture && !versFermeture) return;
        d.actif = true;
        setEnGlisse(true);
      }
      part = Math.min(1, Math.max(0, (etat.current ? 1 : 0) + dx / d.largeur));
      poser(part);
    }
    function fin(e: TouchEvent) {
      const d = depart;
      depart = null;
      if (!d?.actif) return;
      const dx = (e.changedTouches[0]?.clientX ?? d.x) - d.x;
      part = Math.min(1, Math.max(0, (etat.current ? 1 : 0) + dx / d.largeur));
      const vitesse = dx / Math.max(1, e.timeStamp - d.t); // px par ms, positif vers la droite
      const ouvrir = vitesse > 0.4 ? true : vitesse < -0.4 ? false : part > 0.4;
      poser(null);
      setEnGlisse(false);
      onOuvert(ouvrir);
    }
    function touche(e: KeyboardEvent) {
      if (e.key === "Escape" && etat.current) onOuvert(false);
    }
    const ouvrir = () => onOuvert(true);
    window.addEventListener("touchstart", debut, { passive: true });
    window.addEventListener("touchmove", mouvement, { passive: true });
    window.addEventListener("touchend", fin, { passive: true });
    window.addEventListener("touchcancel", fin, { passive: true });
    window.addEventListener("keydown", touche);
    window.addEventListener(EVENEMENT_MENU, ouvrir);
    return () => {
      window.removeEventListener("touchstart", debut);
      window.removeEventListener("touchmove", mouvement);
      window.removeEventListener("touchend", fin);
      window.removeEventListener("touchcancel", fin);
      window.removeEventListener("keydown", touche);
      window.removeEventListener(EVENEMENT_MENU, ouvrir);
    };
  }, [onOuvert, poser]);

  // À l'ouverture, le lecteur d'écran et le clavier entrent dans le tiroir.
  useEffect(() => {
    if (ouvert) tiroir.current?.focus({ preventScroll: true });
  }, [ouvert]);

  const fermer = () => onOuvert(false);

  function ligne(item: NavItem, grande: boolean) {
    const active = isNavItemActive(pathname, searchParams, item.href);
    const Icone = item.icon;
    const n = pastilles[item.href] ?? 0;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={fermer}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center rounded-2xl px-3 outline-none transition-colors active:bg-foreground/[0.07] focus-visible:ring-2 focus-visible:ring-ring/60 data-[pending=true]:bg-foreground/[0.07]",
            grande ? "h-[3.25rem] gap-4 text-[1.3125rem] font-medium tracking-tight" : "h-11 gap-3.5 text-[1.0625rem]",
            active ? "text-primary dark:text-pink-300" : "text-foreground"
          )}
        >
          <Icone className={cn("shrink-0", grande ? "h-[1.625rem] w-[1.625rem]" : "h-5 w-5 text-muted-foreground", active && "text-current")} strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 flex-1 truncate">{grande ? (mobileLabels[item.href] ?? item.label) : item.label}</span>
          {n > 0 ? <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold leading-none text-primary-foreground">{n}</span> : null}
        </Link>
      </li>
    );
  }

  return (
    <div className="md:hidden print:hidden">
      <div ref={voile} aria-hidden onClick={fermer} data-ouvert={ouvert || enGlisse} className="menu-tiroir-voile fixed inset-0 z-[60] touch-none bg-black/50" />
      <div
        ref={tiroir}
        role={ouvert ? "dialog" : undefined}
        aria-modal={ouvert ? true : undefined}
        aria-label="Menu"
        tabIndex={-1}
        inert={!ouvert}
        data-ouvert={ouvert}
        data-visible={ouvert || enGlisse}
        className="menu-tiroir fixed inset-y-0 left-0 z-[61] flex w-[min(86vw,23rem)] flex-col bg-background outline-none"
      >
        <nav aria-label="Toutes les pages" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-28 pt-safe-plus-2">
          <ul className="pt-3">{principales.map((i) => ligne(i, true))}</ul>
          {secondaires.map((g) => (
            <div key={g.label} className="mt-6">
              <p className="px-3 pb-1 text-[0.9375rem] font-medium text-muted-foreground">{g.label}</p>
              <ul>{g.items.map((i) => ligne(i, false))}</ul>
            </div>
          ))}
        </nav>
        {/* Le geste de création, en pastille flottante en bas du tiroir. */}
        {action ? (
          <div className="pb-barre pointer-events-none absolute inset-x-0 bottom-0 flex px-5">
            <Link
              href={action.href}
              onClick={fermer}
              className="pointer-events-auto inline-flex h-12 items-center gap-2.5 rounded-full bg-primary px-5 text-[0.9375rem] font-semibold text-primary-foreground shadow-[0_8px_24px_-6px_rgba(102,0,51,0.55)] transition-transform active:scale-95"
            >
              <action.icon className="h-5 w-5" strokeWidth={2} aria-hidden />
              {action.label}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
