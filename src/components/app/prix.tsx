import { eurDepuisMad } from "@/lib/services-catalogue";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("fr-FR").replace(/ /g, " ");

// Le même affichage de prix partout : l'euro (la référence) en grand, les dirhams dessous.
// `eur` : pour un total, la somme des lignes (c'est ce qui est débité sur la carte).
export function Prix({ mad, eur = eurDepuisMad(mad), unite, droite = false, clair = false }: { mad: number; eur?: number; unite?: string; droite?: boolean; clair?: boolean }) {
  return (
    <span className={cn("block leading-tight tabular-nums", droite && "text-right")}>
      <span className="block whitespace-nowrap text-[1.375rem] font-semibold tracking-tight">{fmt(eur)} €</span>
      <span className={cn("block whitespace-nowrap text-[0.75rem]", clair ? "text-neutral-400" : "text-neutral-500")}>
        {fmt(mad)} MAD{unite ? ` ${unite}` : ""}
      </span>
    </span>
  );
}
