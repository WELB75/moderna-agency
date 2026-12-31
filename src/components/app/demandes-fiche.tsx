import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations, villas } from "@/db/schema";
import { petitDejOffert } from "@/lib/petit-dej-offert";
import { demandesServices } from "@/db/schema-services";
import { assurerColonnesExtras } from "@/lib/extras-paiement";
import { HEURE_FLEXIBLE } from "@/lib/services-catalogue";
import { DemandeServiceActions } from "@/components/app/demande-service-actions";
import { cn } from "@/lib/utils";

const jj = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const quand = (d: Date) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(d);

const PASTILLE = "rounded-full px-2 py-0.5 text-xs font-semibold";
const VERT = "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
const ROUGE = "bg-red-500/15 text-red-700 dark:text-red-400";
const AMBRE = "bg-amber-500/15 text-amber-800 dark:text-amber-300";

async function lire(reservationId: string) {
  try {
    await assurerColonnesExtras();
    return await getDb().select().from(demandesServices).where(eq(demandesServices.reservationId, reservationId)).orderBy(asc(demandesServices.jour), asc(demandesServices.heure));
  } catch (err) {
    console.error("Fiche : demandes du voyageur illisibles", err);
    return [];
  }
}

// Ce que le voyageur a demandé dans son espace, lisible d'un coup d'œil : service, jours, heure,
// personnes, détail en entier, prix et état du paiement. Rien à recopier.
export async function DemandesFiche({ reservationId }: { reservationId: string }) {
  const demandes = await lire(reservationId);
  if (demandes.length === 0) return null;
  const [villa] = await getDb()
    .select({ id: villas.id, repasInclus: villas.repasInclusDansLoyer })
    .from(reservations)
    .innerJoin(villas, eq(reservations.villaId, villas.id))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  // Cuisinière comprise dans le loyer, ou petit-déjeuner offert : rien à facturer.
  const sansFrais = (key: string) =>
    key.startsWith("cuisiniere") && villa?.repasInclus ? "Compris dans le loyer" : key === "cuisiniere-petit-dejeuner" && petitDejOffert(villa?.id ?? null) ? "Offert" : null;
  const groupes = new Map<string, typeof demandes>();
  for (const d of demandes) {
    const cle = `${d.serviceLabel}|${d.statut}|${d.paiementStatut}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), d]);
  }
  return (
    <section className="space-y-2">
      <p className="px-4 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Demandes du voyageur</p>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card text-sm">
        {[...groupes.entries()].map(([cle, l]) => {
          const d = l[0];
          const total = l.reduce((s, x) => s + (x.montantMad ?? 0), 0);
          const notes = [...new Set(l.map((x) => x.note?.trim()).filter(Boolean))];
          const heures = [...new Set(l.map((x) => x.heure).filter((h) => h !== HEURE_FLEXIBLE))];
          const gratuit = total === 0 ? sansFrais(d.serviceKey) : null;
          return (
            <li key={cle} className="space-y-1.5 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">{d.serviceLabel}</p>
                {total > 0 ? <p className="shrink-0 font-semibold tabular-nums">{total.toLocaleString("fr-FR")} MAD</p> : null}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {[...new Set(l.map((x) => jj(x.jour)))].join(" · ")}
                {heures.length > 0 ? ` · ${heures.join(", ")}` : ""} · {Math.max(...l.map((x) => x.nbPersonnes))} pers.
              </p>
              {notes.map((n) => (
                <p key={n} className="whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">{n}</p>
              ))}
              <div className="flex flex-wrap items-center gap-1.5">
                {d.statut === "demandee" ? <span className={cn(PASTILLE, AMBRE)}>À confirmer</span> : null}
                {d.statut === "refusee" ? <span className={cn(PASTILLE, "bg-muted text-muted-foreground")}>Indisponible</span> : null}
                {d.statut === "confirmee" || d.statut === "terminee" ? (
                  d.paiementStatut === "payee" ? (
                    <span className={cn(PASTILLE, VERT)}>Payé par carte (Stripe){d.payeeAt ? ` · ${quand(new Date(d.payeeAt))}` : ""}</span>
                  ) : d.paiementStatut === "a_payer" ? (
                    <span className={cn(PASTILLE, ROUGE)}>Non payé</span>
                  ) : total > 0 ? (
                    <span className={cn(PASTILLE, VERT)}>Encaissement sur place</span>
                  ) : gratuit ? (
                    <span className={cn(PASTILLE, VERT)}>{gratuit}</span>
                  ) : (
                    <span className={cn(PASTILLE, AMBRE)}>Prix à mettre</span>
                  )
                ) : null}
              </div>
              {d.statut === "demandee" || (d.statut === "confirmee" && total === 0 && !gratuit)
                ? l.map((x) => (
                    <div key={x.id} className="space-y-1">
                      {l.length > 1 ? <p className="text-xs text-muted-foreground">{jj(x.jour)}</p> : null}
                      <DemandeServiceActions id={x.id} statut={x.statut} paiement={x.paiementStatut} serviceKey={x.serviceKey} nbPersonnes={x.nbPersonnes} montantMad={x.montantMad} />
                    </div>
                  ))
                : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
