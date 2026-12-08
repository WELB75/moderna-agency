import { eurDepuisMad } from "@/lib/services-catalogue";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("fr-FR").replace(/ /g, " ");

// Le même affichage de prix partout : le montant en dirhams en grand, l'équivalent en euros dessous.
// `eur` : pour un total, la somme des lignes arrondies (c'est ce qui est débité sur la carte).
export function Prix({ mad, eur = eurDepuisMad(mad), unite, droite = false, clair = false }: { mad: number; eur?: number; unite?: string; droite?: boolean; clair?: boolean }) {
  return (
    <span className={cn("block leading-tight tabular-nums", droite && "text-right")}>
      <span className="block whitespace-nowrap">
        <span className="text-[22px] font-semibold tracking-tight">{fmt(mad)}</span>
        <span className="ml-1 text-[12px] font-semibold">MAD</span>
      </span>
      <span className={cn("block whitespace-nowrap text-[12px]", clair ? "text-neutral-400" : "text-neutral-500")}>
        ≈ {fmt(eur)} €{unite ? ` ${unite}` : ""}
      </span>
    </span>
  );
}
