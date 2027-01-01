import { petitDejOffert } from "@/lib/petit-dej-offert";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { personnel, personnelAffectations, reservations, villas } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { DemandeServiceActions } from "@/components/app/demande-service-actions";
import { DemandeMessageEquipe, SupprimerDemande } from "@/components/app/demande-message-equipe";
import { CopierLienServices } from "@/components/app/copier-lien-services";
import { DemandePhotoBagages } from "@/components/app/demande-photo-bagages";
import { EtapeBagages } from "@/components/app/etape-bagages";
import { codeRetrait, eurDepuisMad, HEURE_FLEXIBLE, montantEstime, SERVICES_BAGAGES, SERVICES_CONSIGNE } from "@/lib/services-catalogue";
import { assurerColonnesExtras } from "@/lib/extras-paiement";
import { coursesParCoursier, estCuisiniere, jourLong, messageCoursier, messageCuisiniere, partiesNote } from "@/lib/demandes-message";
import { nowInMorocco } from "@/lib/now";
import { joursFacturesSejour, piscineToutLeSejour } from "@/lib/piscine-sejour";

export const dynamic = "force-dynamic";

const LIBELLE = { demandee: "En attente", confirmee: "Confirmée", refusee: "Indisponible", terminee: "Terminée" } as const;
const CLASSE = {
  demandee: "bg-amber-100 text-amber-800",
  confirmee: "bg-emerald-100 text-emerald-800",
  refusee: "bg-red-100 text-red-800",
  terminee: "bg-muted text-muted-foreground",
} as const;

// Demandes de services et d'activités faites par les voyageurs depuis leur espace : à confirmer
// (disponibilité, prix) puis à transmettre. 2026-12-05 (Kamel) : page refaite plus propre — par
// voyageur, les demandes du jour classées par date, la composition des repas lisible, et sous
// chaque demande le message prêt pour la cuisinière / Brahim (FR ou darija, copier ou WhatsApp).
// Les demandes dont la date est passée vont dans « Passées », repliées, pour ne pas encombrer.
export default async function DemandesPage() {
  await assurerColonnesExtras();
  const db = getDb();
  const rows = await db
    .select({
      id: demandesServices.id,
      reservationId: demandesServices.reservationId,
      serviceKey: demandesServices.serviceKey,
      label: demandesServices.serviceLabel,
      jour: demandesServices.jour,
      heure: demandesServices.heure,
      nb: demandesServices.nbPersonnes,
      note: demandesServices.note,
      statut: demandesServices.statut,
      montantMad: demandesServices.montantMad,
      photoUrl: demandesServices.photoUrl,
      bagageEtape: demandesServices.bagageEtape,
      paiement: demandesServices.paiementStatut,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      villaId: villas.id,
      villaNom: villas.nom,
      villaNumero: villas.numero,
      cuisiniereIncluse: villas.repasInclusDansLoyer,
    })
    .from(demandesServices)
    .innerJoin(reservations, eq(demandesServices.reservationId, reservations.id))
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(ne(reservations.status, "annulee"))
    .orderBy(asc(demandesServices.jour), asc(demandesServices.heure), desc(demandesServices.createdAt));

  // Cuisinière affectée à chaque réservation (nom + téléphone), pour le bouton WhatsApp direct.
  const resaIds = [...new Set(rows.map((r) => r.reservationId))];
  const cuisinieres =
    resaIds.length > 0
      ? await db
          .select({ reservationId: personnelAffectations.reservationId, nom: personnel.nom, telephone: personnel.telephone })
          .from(personnelAffectations)
          .innerJoin(personnel, eq(personnelAffectations.personnelId, personnel.id))
          .where(and(inArray(personnelAffectations.reservationId, resaIds), eq(personnel.role, "cuisine")))
      : [];
  const cuisiniereParResa = new Map(cuisinieres.map((c) => [c.reservationId, c]));

  const aujourdhui = nowInMorocco().toISOString().slice(0, 10);
  const aVenir = rows.filter((r) => r.jour >= aujourdhui);
  const passees = rows.filter((r) => r.jour < aujourdhui);
  const enAttente = aVenir.filter((r) => r.statut === "demandee");
  const traitees = aVenir.filter((r) => r.statut !== "demandee");

  // Bagages actuellement au bureau, quelle que soit la date de la demande.
  const enConsigne = rows.filter((r) => r.bagageEtape === "pris");

  const parResa = (liste: typeof rows) => {
    const m = new Map<string, typeof rows>();
    for (const r of liste) m.set(r.reservationId, [...(m.get(r.reservationId) ?? []), r]);
    return [...m.values()];
  };

  const ligne = (r: (typeof rows)[number], compact = false) => {
    const p = partiesNote(r.note);
    const cuisine = estCuisiniere(r.serviceKey);
    // Villa Azur : petit-déjeuner offert, rien à faire payer au voyageur.
    const offert = r.serviceKey === "cuisiniere-petit-dejeuner" && petitDejOffert(r.villaId);
    // 30 € par jour pour tout le groupe, un repas ou les deux : si l'autre repas du même jour porte
    // déjà le prix, celui-ci n'en a pas (2027-01-01, commande comptée deux fois).
    const dejaCompte = cuisine && rows.some((x) => x.id !== r.id && x.reservationId === r.reservationId && x.jour === r.jour && estCuisiniere(x.serviceKey) && x.statut !== "refusee" && (x.montantMad ?? 0) > 0);
    const resa = { guestName: r.guestName, villaNom: r.villaNom, villaNumero: r.villaNumero, checkIn: String(r.checkIn), checkOut: String(r.checkOut) };
    const cuisiniere = cuisiniereParResa.get(r.reservationId);
    const jours = piscineToutLeSejour(r.serviceKey, r.note) ? joursFacturesSejour(r.checkIn, r.checkOut) : undefined;
    const prixJourMad = jours ? montantEstime(r.serviceKey, r.nb) : null;
    const prixJour = prixJourMad !== null ? eurDepuisMad(prixJourMad) : null;
    return (
      <li key={r.id} className="px-3 py-3 sm:px-4">
        {/* Le texte garde toute la largeur et les actions passent dessous : côte à côte, le formulaire de
            prix écrasait le texte jusqu'à un mot par ligne (2026-12-22). */}
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex min-h-9 flex-wrap items-center gap-2 text-sm font-semibold">
              {r.label}
              <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${CLASSE[r.statut]}`}>{LIBELLE[r.statut]}</span>
              {offert ? <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Offert · frais Moderna</span> : null}
              {dejaCompte && !r.montantMad ? <span className="shrink-0 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Compris dans le tarif du jour</span> : null}
              {r.montantMad ? (
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.paiement === "payee" ? "bg-emerald-100 text-emerald-800" : r.paiement === "a_payer" ? "bg-sky-100 text-sky-800" : "bg-muted text-muted-foreground"}`}>
                  {eurDepuisMad(r.montantMad).toLocaleString("fr-FR")} € · {r.paiement === "payee" ? "payé en ligne" : r.paiement === "a_payer" ? "à payer en ligne" : "sur place"}
                </span>
              ) : null}
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground capitalize">{jourLong(r.jour)}</span> · {jours ? "" : `${r.heure === HEURE_FLEXIBLE ? "heure à convenir" : r.heure.replace(":", "h")} · `}{r.nb} personne{r.nb > 1 ? "s" : ""}
            </p>
            {cuisine && Object.keys(p).length > 0 ? (
              <ul className="space-y-0.5 text-sm">
                {(["petit-déjeuner", "déjeuner", "boissons", "courses", "précision"] as const)
                  .filter((k) => p[k])
                  .map((k) => (
                    <li key={k}>
                      <span className="font-medium capitalize">{k}</span>
                      <span className="text-muted-foreground"> · </span>
                      {p[k]}
                    </li>
                  ))}
              </ul>
            ) : r.note ? (
              <p className="text-sm text-amber-700 dark:text-amber-400">{r.note}</p>
            ) : null}
            {jours && prixJour && r.statut === "demandee" ? (
              <p className="text-sm tabular-nums">
                <span className="font-semibold">{(jours * prixJour).toLocaleString("fr-FR")} €</span>
                <span className="text-muted-foreground"> · {jours} jour{jours > 1 ? "s" : ""} × {prixJour.toLocaleString("fr-FR")} €</span>
              </p>
            ) : null}
            {SERVICES_BAGAGES.has(r.serviceKey) && !compact ? <DemandePhotoBagages id={r.id} photoUrl={r.photoUrl} /> : null}
            {SERVICES_CONSIGNE.has(r.serviceKey) && r.statut !== "refusee" && (!compact || r.bagageEtape === "pris") ? <EtapeBagages id={r.id} etape={r.bagageEtape} code={codeRetrait(r.id)} /> : null}
          </div>
          <div className="shrink-0">
            <SupprimerDemande id={r.id} libelle={`${r.label} — ${r.guestName}`} />
          </div>
        </div>
        {!compact ? (
          <div className="mt-2">
            <DemandeServiceActions id={r.id} statut={r.statut} paiement={r.paiement} serviceKey={r.serviceKey} nbPersonnes={r.nb} montantMad={r.montantMad} inclus={(Boolean(r.cuisiniereIncluse) && cuisine) || offert || dejaCompte} aide={dejaCompte ? "Déjà compté ce jour-là : la cuisinière coûte 30 € par jour, un repas ou les deux. Laisse vide." : undefined} jours={jours} />
          </div>
        ) : null}
        {!compact && cuisine ? (
          <DemandeMessageEquipe
            messageCuisiniere={messageCuisiniere({ serviceKey: r.serviceKey, serviceLabel: r.label, jour: r.jour, heure: r.heure, nbPersonnes: r.nb, note: r.note }, resa)}
            cuisinierePhone={cuisiniere?.telephone ?? null}
            cuisiniereNom={cuisiniere?.nom ?? null}
            messageCoursier={coursesParCoursier(r.note) ? messageCoursier({ serviceKey: r.serviceKey, serviceLabel: r.label, jour: r.jour, heure: r.heure, nbPersonnes: r.nb, note: r.note }, resa) : null}
          />
        ) : null}
      </li>
    );
  };

  const bloc = (groupe: typeof rows, compact = false) => (
    <div key={groupe[0].reservationId} className="rounded-2xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-3 py-3 sm:px-4">
        <div className="min-w-0">
          <p className="truncate font-semibold">{groupe[0].guestName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {groupe[0].villaNom ?? "Logement non renseigné"}
            {groupe[0].villaNumero ? ` · n°${groupe[0].villaNumero}` : ""}
            {cuisiniereParResa.get(groupe[0].reservationId)?.nom ? ` · cuisinière : ${cuisiniereParResa.get(groupe[0].reservationId)?.nom}` : ""}
          </p>
        </div>
        <CopierLienServices reservationId={groupe[0].reservationId} />
      </div>
      <ul className="divide-y">{groupe.map((r) => ligne(r, compact))}</ul>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Demandes voyageurs</h1>
        <p className="text-sm text-muted-foreground">
          Ce que les voyageurs ont demandé depuis leur espace. Confirme, puis envoie le message prêt à la cuisinière ou à Brahim (français ou darija).
        </p>
      </div>
      {enConsigne.length > 0 ? (
        <section className="rounded-2xl border border-amber-500/50 bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Bagages au bureau · {enConsigne.length}</h2>
          <ul className="divide-y">
            {enConsigne.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <p className="text-sm font-semibold">
                  {r.guestName} <span className="font-normal text-muted-foreground">· {r.villaNom} · {r.label}</span>
                </p>
                {r.note ? <p className="text-xs text-muted-foreground">{r.note}</p> : null}
                <EtapeBagages id={r.id} etape="pris" code={codeRetrait(r.id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">À traiter · {enAttente.length}</h2>
        {enAttente.length === 0 ? <p className="text-sm text-muted-foreground">Aucune demande en attente.</p> : parResa(enAttente).map((g) => bloc(g))}
      </section>
      {traitees.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Confirmées et à venir · {traitees.length}</h2>
          {parResa(traitees).map((g) => bloc(g))}
        </section>
      ) : null}
      {passees.length > 0 ? (
        <details className="group rounded-2xl border bg-muted/30">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold">
            Passées · {passees.length} <span className="font-normal text-muted-foreground">— dates dépassées, à supprimer si c&apos;étaient des tests</span>
          </summary>
          <div className="space-y-3 border-t p-3">{parResa(passees).map((g) => bloc(g, true))}</div>
        </details>
      ) : null}
    </div>
  );
}
