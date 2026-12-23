import Link from "next/link";
import { BedDouble, Users } from "lucide-react";
import { OPTIONS_HEBERGEMENT, pourcentageEconomie, type PrixAffiche } from "@/lib/hebergement-regles";
import type { HebergementPublic } from "@/lib/hebergement-db";

const euro = (n: number) => `${n.toLocaleString("fr-FR")} €`;

export type EtatOffre = { disponible: boolean; verifie: boolean; prix: PrixAffiche | null; nuits: number } | null;

export function HebergementCarte({ h, offre, query }: { h: HebergementPublic; offre: EtatOffre; query: string }) {
  const libelles = h.options.map((o) => OPTIONS_HEBERGEMENT.find((x) => x.id === o)?.libelle).filter(Boolean).slice(0, 4);
  return (
    <Link href={`/hebergements/${h.id}${query}`} className="block overflow-hidden rounded-2xl border border-[#ebebeb] bg-white active:opacity-90">
      <div className="relative aspect-[4/3] w-full bg-[#f1f1f1]">
        {h.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={h.photo} alt={h.nom} className="size-full object-cover" loading="lazy" />
        ) : null}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#222222]">{h.type === "villa" ? "Villa" : "Appartement"}</span>
        {offre?.prix ? <span className="absolute right-3 top-3 rounded-full bg-[#660033] px-3 py-1 text-xs font-semibold text-white">-{pourcentageEconomie(offre.prix)} %</span> : null}
      </div>
      <div className="space-y-2 p-4">
        <h2 className="text-lg font-semibold leading-tight text-[#222222]">{h.nom}</h2>
        <p className="flex items-center gap-4 text-sm text-[#6a6a6a]">
          <span className="inline-flex items-center gap-1.5"><BedDouble className="size-4" />{h.chambres} chambre{h.chambres > 1 ? "s" : ""}</span>
          <span className="inline-flex items-center gap-1.5"><Users className="size-4" />{h.capacite} voyageurs</span>
        </p>
        {libelles.length > 0 ? <p className="text-sm text-[#6a6a6a]">{libelles.join(" · ")}</p> : null}
        {offre ? (
          offre.prix ? (
            <p className="pt-1 text-[#222222]">
              <span className="text-sm text-[#929292] line-through">{euro(offre.prix.plateforme)}</span>{" "}
              <span className="text-xl font-semibold">{euro(offre.prix.total)}</span>{" "}
              <span className="text-sm text-[#6a6a6a]">pour {offre.nuits} nuit{offre.nuits > 1 ? "s" : ""}</span>
              {!offre.verifie ? <span className="mt-1 block text-xs text-[#929292]">Disponibilité confirmée par l&apos;équipe</span> : null}
            </p>
          ) : (
            <p className="pt-1 text-sm text-[#6a6a6a]">Prix sur demande</p>
          )
        ) : (
          <p className="pt-1 text-sm font-medium text-[#660033]">Choisissez vos dates pour voir le prix</p>
        )}
      </div>
    </Link>
  );
}
