"use client";

import { useSyncExternalStore } from "react";
import { ALargeSmall, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { iconeEnteteClass, iconeEnteteTrait } from "@/components/app/entete-icone";

// Kamel, 2026-12-17 : « il faut la possibilité d'augmenter un peu la taille des fonts
// manuellement ». Trois tailles, retenues sur l'appareil (localStorage) : chacun règle son
// téléphone et son ordinateur. La taille agit sur la taille de base de la page (<html>) : tout ce
// qui est en rem (textes, marges, boutons) grandit ensemble, comme un zoom de lecture. Le script
// de layout.tsx pose l'attribut avant l'affichage, pour éviter un saut au chargement.
export const CLE_TAILLE_TEXTE = "sh-taille-texte";

const TAILLES = [
  { valeur: "normal", libelle: "Normal", apercu: "text-sm" },
  { valeur: "grand", libelle: "Grand", apercu: "text-base" },
  { valeur: "tres-grand", libelle: "Très grand", apercu: "text-lg" },
] as const;
type Taille = (typeof TAILLES)[number]["valeur"];

const abonnes = new Set<() => void>();
function abonner(cb: () => void) {
  abonnes.add(cb);
  return () => abonnes.delete(cb);
}
function lire(): Taille {
  const v = document.documentElement.dataset.tailleTexte;
  return v === "grand" || v === "tres-grand" ? v : "normal";
}

function appliquer(t: Taille) {
  if (t === "normal") delete document.documentElement.dataset.tailleTexte;
  else document.documentElement.dataset.tailleTexte = t;
  try {
    if (t === "normal") localStorage.removeItem(CLE_TAILLE_TEXTE);
    else localStorage.setItem(CLE_TAILLE_TEXTE, t);
  } catch {
    // Navigation privée ou stockage bloqué : la taille vaut pour cette visite seulement.
  }
  abonnes.forEach((cb) => cb());
}

export function TailleTexteToggle() {
  const taille = useSyncExternalStore(abonner, lire, () => "normal" as Taille);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={iconeEnteteClass}
          aria-label="Taille du texte"
          title="Taille du texte"
        >
          <ALargeSmall className="h-5 w-5" strokeWidth={iconeEnteteTrait} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Taille du texte</DropdownMenuLabel>
        {TAILLES.map((t) => (
          <DropdownMenuItem key={t.valeur} onSelect={() => appliquer(t.valeur)} className="justify-between">
            <span className={cn(t.apercu, taille === t.valeur && "font-semibold")}>{t.libelle}</span>
            {taille === t.valeur ? <Check className="h-4 w-4 text-primary" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
