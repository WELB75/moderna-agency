"use client";

import { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { LANG_LABELS, type GendarmerieLang } from "@/lib/gendarmerie-i18n";

// Langue du voyageur : celle choisie dans son espace, sinon celle du téléphone, sinon le français.
export function useLangueVoyageur() {
  const [lang, setLang] = useState<GendarmerieLang>("fr");
  useEffect(() => {
    const id = setTimeout(() => {
      let memo: string | null = null;
      try {
        memo = localStorage.getItem("sejour-langue");
      } catch {}
      const l = memo ?? navigator.language?.slice(0, 2).toLowerCase();
      if (l && l in LANG_LABELS) setLang(l as GendarmerieLang);
    }, 0);
    return () => clearTimeout(id);
  }, []);
  return [lang, setLang] as const;
}

export function ChoixLangue({ lang, onChange }: { lang: GendarmerieLang; onChange: (l: GendarmerieLang) => void }) {
  return (
    <div className="flex justify-end">
      <label className="flex items-center gap-1.5 rounded-full border bg-background py-1.5 pl-3 pr-2 text-sm">
        <Globe className="h-4 w-4 text-muted-foreground" />
        <select value={lang} onChange={(e) => onChange(e.target.value as GendarmerieLang)} aria-label="Language" className="bg-transparent outline-none">
          {(Object.keys(LANG_LABELS) as GendarmerieLang[]).map((l) => (
            <option key={l} value={l}>
              {LANG_LABELS[l]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
