import Link from "next/link";
import { formaterMontant } from "@/lib/compta-reservation-format";
import type { VersementPeriode } from "@/lib/versements-proprietaire-db";

const jour = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const moyenLibelle = (m: "virement" | "especes") => (m === "virement" ? "Virement" : "Espèces");

function totaux(lignes: { montant: number; devise: string }[]): string {
  const m = new Map<string, number>();
  for (const l of lignes) m.set(l.devise, Math.round(((m.get(l.devise) ?? 0) + l.montant) * 100) / 100);
  return m.size === 0 ? "—" : Array.from(m.entries()).map(([d, v]) => formaterMontant(v, d)).join(" + ");
}

// Onglet « Versements proprio » de la Caisse : tout ce qui est parti chez les propriétaires sur la
// période, groupé par propriétaire, avec le détail (réservation, prestation, qui a encaissé, moyen).
// Aucune conversion : les totaux sont toujours séparés par devise.
export function VersementsProprietairesVue({ versements }: { versements: VersementPeriode[] }) {
  if (versements.length === 0) {
    return <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Aucun versement aux propriétaires sur cette période.</p>;
  }
  const parProprio = new Map<string, VersementPeriode[]>();
  for (const v of versements) {
    const k = v.proprietaire?.trim() || "Propriétaire non renseigné";
    parProprio.set(k, [...(parProprio.get(k) ?? []), v]);
  }
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Total versé</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{totaux(versements)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Par virement</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{totaux(versements.filter((v) => v.moyen === "virement"))}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">En espèces</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{totaux(versements.filter((v) => v.moyen === "especes"))}</p>
        </div>
      </div>

      {Array.from(parProprio.entries()).map(([nom, liste]) => (
        <section key={nom} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold">{nom}</h3>
            <span className="text-sm font-medium tabular-nums">{totaux(liste)}</span>
          </div>
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {liste.map((v) => (
              <li key={v.cle} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium">
                    <Link href={`/reservations/${v.reservationId}`} className="hover:underline">
                      {v.client}
                    </Link>
                    <span className="font-normal text-muted-foreground">
                      {v.logement ? ` · ${v.logement}` : ""} · {v.sejour}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {v.type === "extra" ? `Extra reversé : ${v.detail}` : v.detail ? `Versement : ${v.detail}` : "Versement"}
                    {v.encaissePar ? ` · encaissé par ${v.encaissePar}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {moyenLibelle(v.moyen)} · {jour(v.date)}
                    {v.par ? ` · saisi par ${v.par}` : ""}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">{formaterMontant(v.montant, v.devise)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
