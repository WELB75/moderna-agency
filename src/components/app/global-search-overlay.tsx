"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "@/components/app/link";
import { useRouter } from "next/navigation";
import { Search, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { SearchResult } from "@/lib/actions/search";
import { Button } from "@/components/ui/button";
import { iconeEnteteClass, iconeEnteteTrait } from "@/components/app/entete-icone";

const TYPE_LABELS: Record<SearchResult["type"], string> = {
  logement: "Logement",
  reservation: "Réservation",
  intervention: "Travaux",
  maintenance: "Entretien",
  personnel: "Personnel",
};

// Recherche globale de l'en-tête : on tape directement dans la barre et les résultats s'affichent
// en dessous, au fil de la frappe — plus de fenêtre plein écran avec fond flouté (Kamel,
// 2026-11-03 : "ici je veux plus cet effet, je veux la recherche ajax direct ici").
// 2026-12-21, Kamel : « mets que l'icône loupe pour la recherche, et quand on clique dessus on a
// une animation fluide et smooth pour taper le nom, la villa ou autre ». Au repos il n'y a plus
// qu'une loupe dans l'en-tête. Au toucher, le champ se déploie en cercle depuis la loupe et
// recouvre l'en-tête (classe .recherche-entete, globals.css), le curseur déjà dedans : sur
// téléphone le clavier sort dans le même geste. La croix du champ, Échap, un toucher ailleurs ou
// la sortie du champ resté vide le replient.
// Clavier : ⌘K / Ctrl+K déploie le champ, ↑ ↓ choisissent un résultat, Entrée l'ouvre, Échap ferme
// la liste puis le champ.
export function GlobalSearchOverlay() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [deplie, setDeplie] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const boutonRef = useRef<HTMLButtonElement>(null);
  const panneauRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requete = useRef(0);
  const listId = useId();

  const q = query.trim();
  const assez = q.length >= 2;

  // Déploie le champ depuis la loupe. Le curseur est posé dans le même geste que le toucher
  // (flushSync rend le champ utilisable tout de suite) : c'est la condition pour que l'iPhone
  // sorte son clavier.
  const deplier = useCallback(() => {
    const bouton = boutonRef.current;
    const panneau = panneauRef.current;
    if (bouton && panneau) {
      const rb = bouton.getBoundingClientRect();
      const rp = panneau.getBoundingClientRect();
      panneau.style.setProperty("--origine", `${Math.round(rb.left + rb.width / 2 - rp.left)}px`);
    }
    flushSync(() => setDeplie(true));
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const replier = useCallback(() => {
    setDeplie(false);
    setOpen(false);
    setActive(-1);
    setQuery("");
    setResults([]);
    inputRef.current?.blur();
  }, []);

  // ⌘K / Ctrl+K : déploie le champ.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        deplier();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deplier]);

  // Toucher en dehors : replie le champ.
  useEffect(() => {
    if (!deplie) return;
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) replier();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [deplie, replier]);

  // Recherche en direct, avec un court délai. Le numéro de requête évite qu'une réponse lente
  // d'une frappe précédente écrase le résultat de la frappe en cours.
  useEffect(() => {
    if (!assez) return;
    const numero = ++requete.current;
    const timeout = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/recherche?q=${encodeURIComponent(q)}`);
        const r = res.ok ? ((await res.json()) as { resultats: SearchResult[] }).resultats : [];
        if (numero === requete.current) {
          setResults(r);
          setActive(-1);
        }
      } catch {
        if (numero === requete.current) setResults([]);
      } finally {
        if (numero === requete.current) setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timeout);
  }, [q, assez]);

  function fermer() {
    setOpen(false);
    setActive(-1);
  }

  function ouvrir(r: SearchResult) {
    replier();
    router.push(r.href);
  }

  // Sortie du champ (clavier refermé par « OK », par exemple) alors qu'il est vide : on replie.
  // Un instant plus tard, pour laisser « Effacer » ou « Annuler » reprendre la main.
  function onBlur() {
    window.setTimeout(() => {
      const actif = document.activeElement;
      if (inputRef.current?.value.trim() || (actif && containerRef.current?.contains(actif))) return;
      replier();
    }, 180);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      if (open && assez) fermer();
      else {
        replier();
        boutonRef.current?.focus();
      }
      return;
    }
    if (!assez || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      const cible = results[active >= 0 ? active : 0];
      if (cible) {
        e.preventDefault();
        ouvrir(cible);
      }
    }
  }

  const afficherListe = open && assez;
  const resultatsAJour = assez ? results : [];

  return (
    <div ref={containerRef} className="contents">
      <Button
        ref={boutonRef}
        type="button"
        variant="ghost"
        size="icon"
        className={iconeEnteteClass}
        onClick={deplier}
        aria-label="Rechercher un voyageur, une villa, un appartement, un numéro ou une intervention"
        aria-expanded={deplie}
        title="Rechercher (⌘K)"
      >
        <Search className="h-5 w-5" strokeWidth={iconeEnteteTrait} />
      </Button>

      {/* Le champ, posé sur la rangée de l'en-tête (le <header> est son repère). Toujours dans la
          page, pour pouvoir y poser le curseur dans le geste même du toucher ; replié, il est
          invisible et hors d'atteinte (inert). */}
      <div ref={panneauRef} className="recherche-entete absolute inset-x-0 bottom-0 z-10 flex h-14 items-center bg-background px-3 md:px-6" data-ouverte={deplie} inert={!deplie}>
        {/* 2026-12-21, Kamel, capture de la recherche d'Airbnb à l'appui (« comme ceci ») : une
            capsule blanche au contour net, la loupe, une phrase qui dit quoi chercher, et la croix
            à droite dans le champ. La croix efface ce qui est tapé, puis referme la recherche. */}
        <div className="recherche-entete-champ flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border-[1.5px] border-foreground bg-background pl-4 pr-1.5 text-sm">
          {loading && assez ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
          ) : (
            <Search className="h-5 w-5 shrink-0 text-foreground" strokeWidth={iconeEnteteTrait} aria-hidden />
          )}
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={afficherListe}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            aria-label="Rechercher un voyageur, une villa, un appartement, un numéro ou une intervention"
            autoComplete="off"
            enterKeyHint="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            // Une phrase courte qui dit quoi taper, et qui tient dans le champ sur téléphone.
            placeholder="Rechercher par nom ou logement"
            className="min-w-0 flex-1 text-ellipsis bg-transparent text-base outline-none placeholder:text-muted-foreground max-md:placeholder:text-[0.9375rem] md:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="button"
            aria-label={query ? "Effacer la recherche" : "Fermer la recherche"}
            title={query ? "Effacer" : "Fermer"}
            onClick={() => {
              if (!query) return replier();
              setQuery("");
              setResults([]);
              inputRef.current?.focus();
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/[0.07]"
          >
            <X className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} />
          </button>
        </div>
      </div>

      {afficherListe && deplie ? (
        <div
          id={listId}
          role="listbox"
          className="recherche-entete-liste absolute inset-x-3 top-full z-50 mt-1.5 max-h-[70dvh] overflow-y-auto rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg md:inset-x-6 md:max-h-96"
        >
          {resultatsAJour.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">{loading ? "Recherche…" : `Aucun résultat pour « ${q} ».`}</p>
          ) : (
            <ul>
              {resultatsAJour.map((r, i) => (
                <li
                  key={`${r.type}-${r.id}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className="border-b border-border/60 last:border-b-0"
                >
                  <Link
                    href={r.href}
                    onClick={replier}
                    onMouseEnter={() => setActive(i)}
                    className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${i === active ? "bg-muted" : "hover:bg-muted/60"}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.subtitle}</p>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {TYPE_LABELS[r.type]}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
