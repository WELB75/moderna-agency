import Link from "next/link";
import { Smartphone } from "lucide-react";
import type { ActiviteVoyageur } from "@/lib/activite-voyageur";
import { formatHeureMaroc } from "@/lib/journal-format";
import { MarquerActiviteVue } from "@/components/app/marquer-activite-vue";

type Nouveaute = ActiviteVoyageur & { guestName: string; villaNom: string | null; checkIn: string };

// Tableau de bord : ce que les voyageurs ont fait dans leur espace depuis la dernière fois (non
// vu), regroupé par client, avec un lien vers sa fiche (Kamel, 2026-12-17).
export function NouveautesVoyageur({ nouveautes }: { nouveautes: Nouveaute[] }) {
  if (nouveautes.length === 0) return null;
  const parResa = new Map<string, Nouveaute[]>();
  for (const n of nouveautes) parResa.set(n.reservationId, [...(parResa.get(n.reservationId) ?? []), n]);
  return (
    <section className="space-y-2 rounded-xl border border-emerald-600/40 bg-emerald-50/50 p-4 dark:bg-emerald-950/20" aria-label="Nouveautés espace voyageur">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Smartphone className="h-4 w-4" />
          Espace voyageur · {nouveautes.length} nouveauté{nouveautes.length > 1 ? "s" : ""}
        </h2>
        <MarquerActiviteVue reservationId={null} label="Tout marquer comme vu" />
      </div>
      <ul className="space-y-2">
        {[...parResa.entries()].slice(0, 12).map(([id, items]) => (
          <li key={id} className="text-sm">
            <Link href={`/reservations/${id}`} className="font-medium underline-offset-4 hover:underline">
              {items[0].guestName}
              {items[0].villaNom ? ` · ${items[0].villaNom}` : ""}
            </Link>
            <ul className="mt-0.5 space-y-0.5 text-xs text-muted-foreground">
              {items.slice(0, 5).map((i) => (
                <li key={i.id}>
                  {i.titre}
                  {i.detail ? ` — ${i.detail}` : ""} <span className="opacity-70">· {formatHeureMaroc(i.createdAt)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
