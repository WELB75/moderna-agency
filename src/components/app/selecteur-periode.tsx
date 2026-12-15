"use client";

import { useRouter } from "next/navigation";

export type OptionPeriode = { valeur: string; libelle: string };

// Choix direct d'une période (mois comptable du 11 au 10) sans passer mois par mois avec les
// flèches (Kamel, 2026-12-15). La valeur est « AAAA-MM », comme le paramètre ?mois= des pages.
export function SelecteurPeriode({ base, courant, options }: { base: string; courant: string; options: OptionPeriode[] }) {
  const router = useRouter();
  return (
    <select
      aria-label="Choisir la période"
      value={courant}
      onChange={(e) => router.push(`${base}?mois=${e.target.value}`)}
      className="min-w-36 cursor-pointer appearance-none bg-transparent px-1.5 text-center text-sm font-medium capitalize outline-none"
    >
      {options.map((o) => (
        <option key={o.valeur} value={o.valeur}>
          {o.libelle}
        </option>
      ))}
    </select>
  );
}
