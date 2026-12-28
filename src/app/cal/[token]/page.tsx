import { AvisProprietaire } from "@/components/app/avis-proprietaire";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createHash } from "node:crypto";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { interventions, reservations } from "@/db/schema";
import { getTarification, type TarificationVilla } from "@/lib/pricelabs/sync";
import { CANAL_SEJOUR_PROPRIETAIRE, villaDuCalendrierToken } from "@/lib/calendrier-partage";
import { nowInMorocco } from "@/lib/now";
import { getBilanProprietaire } from "@/lib/bilan-proprietaire";
import { CalendrierMoisProprietaire } from "@/components/app/calendrier-mois-proprietaire";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { servicesDesSejours } from "@/lib/services-sejours";
import { ProprietaireReservation, type SejourProprietaire } from "@/components/app/proprietaire-reservation";
import { BilanProprietaire } from "@/components/app/bilan-proprietaire";
import { Logo } from "@/components/app/logo";
import { ReservesProprietaire, type ReserveProprietaire } from "@/components/app/reserves-proprietaire";
import { RelevesProprietaire } from "@/components/app/releves-proprietaire";

export const metadata: Metadata = {
  title: "Calendrier — Superhosts",
  robots: { index: false, follow: false },
};

// Ce qui part dans la page publique : le planning (prix, barres de réservation, nom du voyageur,
// canal, nombre de voyageurs), sans téléphone, montants, notes internes, journal ni identifiant
// Beds24 — retirés ICI, côté serveur, pour qu'ils ne transitent même pas dans le HTML envoyé au
// navigateur (le mode lectureSeule du composant ne fait que masquer l'affichage).
// Les montants des séjours (loyer total, part de chaque mois) sont en revanche bien envoyés plus
// bas, dans la liste des réservations à venir et dans le bilan mensuel : c'est la villa du
// propriétaire, et c'est précisément ce qu'il demande à voir.
function versionPublique(villa: TarificationVilla): TarificationVilla {
  return {
    ...villa,
    beds24RoomId: null,
    error: villa.error ? "Prix temporairement indisponibles" : null,
    reservations: villa.reservations.map((r) => ({
      ...r,
      guestPhone: null,
      montant: null,
      montantPaye: null,
      notes: null,
      ajouteeLe: null,
      ajouteePar: null,
      beds24Echec: false,
    })),
  };
}

function jjmm(jour: string): string {
  return `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)}`;
}

function montant(n: number, devise: string): string {
  const d = devise.trim().toUpperCase();
  const unite = d === "EUR" || d === "€" ? "€" : d === "MAD" || d === "DH" ? "DH" : d;
  return `${Math.round(n).toLocaleString("fr-FR")} ${unite}`;
}

// Lien public "calendrier seul" d'un logement — voir lib/calendrier-partage.ts. Le propriétaire
// peut aussi y réserver (et annuler) ses propres séjours, voir actions/calendrier-proprietaire.ts.
export default async function CalendrierPartagePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const villa = await villaDuCalendrierToken(token);
  if (!villa) notFound();

  // Bilan mensuel (loyers par canal, dépenses, solde) en parallèle des prix : deux requêtes
  // indépendantes, pas la peine de les enchaîner.
  const [tarifsBruts, bilan] = await Promise.all([
    getTarification({ villaId: villa.id }),
    getBilanProprietaire(villa.id, { proprietaireNom: villa.proprietaireNom }),
  ]);
  const tarifs = tarifsBruts.map(versionPublique);

  // Séjours propriétaire pas encore commencés : les seuls annulables depuis ce lien (même règle
  // que annulerSejourProprietaire).
  const demain = nowInMorocco();
  demain.setUTCHours(0, 0, 0, 0);
  demain.setUTCDate(demain.getUTCDate() + 1);
  const sejours: SejourProprietaire[] = (
    await getDb()
      .select({ id: reservations.id, nom: reservations.guestName, checkIn: reservations.checkIn, checkOut: reservations.checkOut })
      .from(reservations)
      .where(
        and(
          eq(reservations.villaId, villa.id),
          eq(reservations.source, "manuel"),
          eq(reservations.canal, CANAL_SEJOUR_PROPRIETAIRE),
          gt(reservations.checkIn, demain)
        )
      )
      .orderBy(asc(reservations.checkIn))
  ).map((s) => ({
    id: s.id,
    nom: s.nom,
    arrivee: new Date(s.checkIn).toISOString().slice(0, 10),
    depart: new Date(s.checkOut).toISOString().slice(0, 10),
  }));

  const aujourdhui = nowInMorocco().toISOString().slice(0, 10);

  // Réserves du propriétaire : ses demandes (origine "proprietaire"), les plus anciennes d'abord,
  // les terminées en dernier.
  const reserves: ReserveProprietaire[] = (
    await getDb()
      .select({ id: interventions.id, titre: interventions.titre, etape: interventions.etape })
      .from(interventions)
      .where(and(eq(interventions.villaId, villa.id), eq(interventions.origine, "proprietaire")))
      .orderBy(asc(interventions.signaleAt))
  ).sort((a, b) => Number(a.etape === "termine") - Number(b.etape === "termine"));

  // Clé de la grille : la recrée quand les réservations changent (après une réservation ou une
  // annulation, router.refresh() renvoie de nouvelles données mais le composant garde son état).
  const cleGrille = createHash("sha1")
    .update(tarifs.flatMap((v) => v.reservations.map((r) => `${r.id}:${r.checkIn}:${r.checkOut}`)).join("|"))
    .digest("hex");

  // Réservations à venir (ou en cours), une ligne chacune : nom, dates, nuits, voyageurs, canal.
  // Rien d'autre (ni montants ni téléphone) — déjà retirés par versionPublique.
  const aVenir = tarifs
    .flatMap((v) => v.reservations)
    .filter((r) => (r.enCours || r.checkIn >= aujourdhui) && !sejourSansVoyageur(r))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));

  // Infos financières et services des seules réservations listées (voir versionPublique : le
  // planning, lui, reste sans montants). Demande de la propriétaire de Villa Lila, 2026-10-19 :
  // prix de la nuitée, acompte ou totalité versée, prix total, cuisinière / ménage.
  const ids = aVenir.map((r) => r.id);
  const db = getDb();
  const finances = new Map(
    (ids.length
      ? await db
          .select({ id: reservations.id, total: reservations.loyerTotal, paye: reservations.montantPaye, devise: reservations.devisePaiement })
          .from(reservations)
          .where(inArray(reservations.id, ids))
      : []
    ).map((f) => [f.id, f])
  );
  const services = await servicesDesSejours(ids);

  const ligneResa = (r: (typeof aVenir)[number]) => {
    const nuits = Math.round((Date.parse(r.checkOut) - Date.parse(r.checkIn)) / 86400000);
    const f = finances.get(r.id);
    const total = f?.total ? Number(f.total) : 0;
    const paye = f?.paye ? Number(f.paye) : 0;
    const devise = f?.devise ?? "EUR";
    const pris = services.get(r.id)?.join(" · ");
    return (
      <li key={r.id} className="px-3 py-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-medium">{r.guestName}</span>
          {total > 0 ? <span className="shrink-0 font-semibold tabular-nums">{montant(total, devise)}</span> : null}
        </div>
        <p className="flex justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {jjmm(r.checkIn).slice(0, 5)} → {jjmm(r.checkOut).slice(0, 5)} · {nuits} nuit{nuits > 1 ? "s" : ""}
            {r.canal ? ` · ${r.canal}` : ""}
            {r.enCours ? <span className="font-medium text-emerald-700"> · en cours</span> : null}
          </span>
          {total > 0 ? <span className="shrink-0">{paye >= total ? "payé" : paye > 0 ? `reste ${montant(total - paye, devise)}` : "à payer"}</span> : null}
        </p>
        {pris ? <p className="text-xs text-muted-foreground">A pris : {pris}</p> : null}
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-3 sm:p-8">
      <div className="flex items-center justify-between gap-2">
        <Logo size={28} />
        <ProprietaireReservation token={token} nomParDefaut={villa.proprietaireNom || "Propriétaire"} sejours={sejours} />
      </div>
      <h1 className="text-xl font-semibold tracking-tight">{villa.nom}</h1>
      {tarifs[0] ? <CalendrierMoisProprietaire key={cleGrille} villa={tarifs[0]} aujourdhui={aujourdhui} /> : null}
      <section className="space-y-1.5">
        <h2 className="text-sm font-semibold">En cours et à venir</h2>
        {aVenir.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune réservation à venir.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card text-sm">
            <ul className="divide-y">{aVenir.slice(0, 3).map(ligneResa)}</ul>
            {aVenir.length > 3 ? (
              <details className="group border-t">
                <summary className="cursor-pointer list-none px-3 py-2.5 text-center text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Voir plus ({aVenir.length - 3})</span>
                  <span className="hidden group-open:inline">Voir moins</span>
                </summary>
                <ul className="divide-y border-t">{aVenir.slice(3).map(ligneResa)}</ul>
              </details>
            ) : null}
          </div>
        )}
      </section>
      <section className="space-y-1.5">
        <h2 className="text-sm font-semibold">Bilan</h2>
        <BilanProprietaire mois={bilan.mois} />
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Comment c&apos;est calculé</summary>
          <p className="mt-1">
            Loyers des séjours et dépenses engagées pour votre logement, mois par mois. Un séjour à cheval sur deux mois est réparti au
            prorata des nuits. Montants en euros
            {bilan.aDesDirhams ? `, les dépenses en dirhams étant converties au taux du jour (1 € ≈ ${bilan.madParEur.toFixed(2).replace(".", ",")} DH)` : ""}.
          </p>
        </details>
      </section>
      <RelevesProprietaire villaId={villa.id} />
      <AvisProprietaire villaId={villa.id} />
      <ReservesProprietaire token={token} reserves={reserves} />
    </div>
  );
}
