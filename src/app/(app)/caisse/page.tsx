import { cn } from "@/lib/utils";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { statutAcces } from "@/lib/acces";
import { estAdmin, normaliserRole } from "@/lib/acces-roles";
import { formaterMontant } from "@/lib/compta-reservation-format";
import { desc, eq, ne, gte, lt, and } from "drizzle-orm";
import { subDays, subMonths, addMonths, format } from "date-fns";
import { fr } from "date-fns/locale";
import Link from "@/components/app/link";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { getDb } from "@/db";
import { cashEntries, caisseReconciliations, villas, domaines, reservations } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AddCashEntryDialog } from "@/components/app/add-cash-entry-dialog";
import { BrahimCashActions } from "@/components/app/brahim-cash-actions";
import { VersementsProprietairesVue } from "@/components/app/versements-proprietaires-vue";
import { versementsPeriode } from "@/lib/versements-proprietaire-db";
import { CaisseMouvementsList } from "@/components/app/caisse-mouvements-list";
import { CaisseStats } from "@/components/app/caisse-stats";
import { CaisseReconciliationButton } from "@/components/app/caisse-reconciliation-button";
import { domaineEstActif, logementEstIntegre } from "@/lib/domaines-actifs";
import { MOIS_TOUT, boundsToutHistorique, estToutHistorique, moisHref, optionsPeriodes, periodeAncre, periodeBounds } from "@/lib/caisse-periode";
import { SelecteurPeriode } from "@/components/app/selecteur-periode";
import { CAISSES_PERSO, type CaissePerso } from "@/lib/caisses-perso";
import { caisseSeuleDuCompte } from "@/lib/caisses-perso-acces";
import { inArray } from "drizzle-orm";
import { AlertesCaisse, CompterCaisse, CorbeilleCaisse } from "@/components/app/caisse-controle";
import { alertesCaisse, corbeilleCaisse, derniersComptages } from "@/lib/caisses-controle-db";
import type { Entry } from "@/lib/caisse-labels";

export default async function CaissePage({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string }>;
}) {
  const db = getDb();
  // Mohamed et Imane ne voient que leur propre caisse (Kamel, 2026-12-11).
  const caisseSeule = await caisseSeuleDuCompte();
  // Caisse de la société et rapports : administrateurs seulement (Kamel, 2026-12-12). Un autre compte
  // sans caisse personnelle n'a rien à y faire.
  if (!caisseSeule) {
    const { userId } = await auth();
    const acces = userId ? await statutAcces(userId).catch(() => null) : null;
    if (!acces || !estAdmin(normaliserRole(acces.role))) redirect("/dashboard");
  }

  const { mois } = await searchParams;
  const moisAncre = periodeAncre(mois);
  const toutHistorique = estToutHistorique(mois);
  const bornes = periodeBounds(moisAncre);
  const { debut: debutMois, finExclusive: finMoisExclusive } = toutHistorique ? boundsToutHistorique() : bornes;
  const finAffichee = bornes.finAffichee;

  const entries = (
    await db
      .select({
        id: cashEntries.id,
        type: cashEntries.type,
        categorie: cashEntries.categorie,
        caisse: cashEntries.caisse,
        financePar: cashEntries.financePar,
        moyenPaiement: cashEntries.moyenPaiement,
        montant: cashEntries.montant,
        devise: cashEntries.devise,
        description: cashEntries.description,
        responsable: cashEntries.responsable,
        photoUrls: cashEntries.photoUrls,
        createdByName: cashEntries.createdByName,
        createdAt: cashEntries.createdAt,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
        villaType: villas.type,
        villaBeds24RoomId: villas.beds24RoomId,
        guestName: reservations.guestName,
      })
      .from(cashEntries)
      .leftJoin(villas, eq(cashEntries.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .leftJoin(reservations, eq(cashEntries.reservationId, reservations.id))
      .where(and(gte(cashEntries.createdAt, debutMois), lt(cashEntries.createdAt, finMoisExclusive)))
      .orderBy(desc(cashEntries.createdAt))
  ).filter(
    // Un appartement relié à Beds24 reste visible même dans un domaine masqué (Noria) : sinon une
    // dépense d'Imane sur Nina cosy disparaissait de la liste tout en comptant dans le solde
    // (Fouad, 2026-12-14 : « Imane a ajouté la facture mais on ne la voit pas »).
    (e) => (e.villaType === "appartement" && e.villaBeds24RoomId ? true : domaineEstActif(e.domaineNom))
  );

  const allVillas = (
    await db
      .select({
        id: villas.id,
        nom: villas.nom,
        numero: villas.numero,
        type: villas.type,
        beds24RoomId: villas.beds24RoomId,
        domaineNom: domaines.nom,
      })
      .from(villas)
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
  )
    // Mêmes logements que dans Hébergements (villas + appartements Noria reliés à Beds24) :
    // sinon les appartements manquaient au sélecteur de la caisse.
    .filter((v) => logementEstIntegre(v));
  const idsLogements = new Set(allVillas.map((v) => v.id));

  // Pour le sélecteur "Client" du formulaire manuel : les séjours récents/en cours suffisent,
  // pas besoin de remonter tout l'historique.
  const recentReservations = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        villaId: reservations.villaId,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
        checkIn: reservations.checkIn,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkOut, subDays(new Date(), 30))))
      .orderBy(desc(reservations.checkIn))
  ).filter((r) => r.villaId !== null && idsLogements.has(r.villaId));

  // La caisse Brahim est un onglet à part entière (avance perso, pas mêlée à la caisse
  // société) — elle ne doit apparaître nulle part ailleurs, y compris dans les Statistiques.
  const entriesSociete = entries.filter((e) => e.caisse === "societe");
  const personnesVisibles = caisseSeule ? CAISSES_PERSO.filter((c) => c.code === caisseSeule) : CAISSES_PERSO;
  const entriesParPersonne = (code: CaissePerso) => entries.filter((e) => e.caisse === code);

  // Contrairement à la caisse société (qui se lit mois par mois), l'avance de Brahim est un
  // solde qui court sans jamais se remettre à zéro au changement de mois — Kamel, 2026-09-09 :
  // avait donné 2000 MAD fin juillet, et le solde affiché en septembre l'ignorait complètement
  // parce que les totaux étaient calculés uniquement sur les mouvements du mois sélectionné.
  // Les cartes de résumé portent donc sur tout l'historique ; seule la liste "Mouvements"
  // reste filtrée par mois pour rester lisible.
  const entriesPersonnesTout = await db
    .select({
      id: cashEntries.id,
      caisse: cashEntries.caisse,
      type: cashEntries.type,
      montant: cashEntries.montant,
      devise: cashEntries.devise,
      createdAt: cashEntries.createdAt,
    })
    .from(cashEntries)
    .where(inArray(cashEntries.caisse, personnesVisibles.map((c) => c.code)));

  // Même logique que ci-dessus, mais pour la caisse société : le solde ("Solde société", "Total
  // confié", "Total restitué") doit courir depuis la dernière réconciliation ("on repart de
  // zéro"), pas depuis le début du mois affiché — voir reconcilierCaisseSociete. Kamel,
  // 2026-09-16 : après un vrai règlement avec le boss, un mois sans nouvelle remise affichait
  // quand même un déficit à cause des dépenses du mois, alors qu'il ne devait plus rien.
  const entriesSocieteTout = await db
    .select({
      type: cashEntries.type,
      financePar: cashEntries.financePar,
      moyenPaiement: cashEntries.moyenPaiement,
      montant: cashEntries.montant,
      devise: cashEntries.devise,
      createdAt: cashEntries.createdAt,
    })
    .from(cashEntries)
    .where(eq(cashEntries.caisse, "societe"));

  const dernieresReconciliations = await db
    .select({ moyenPaiement: caisseReconciliations.moyenPaiement, resetAt: caisseReconciliations.resetAt })
    .from(caisseReconciliations)
    .orderBy(desc(caisseReconciliations.resetAt));
  const resetAtParMoyen: Record<string, Date> = {};
  for (const r of dernieresReconciliations) {
    if (!resetAtParMoyen[r.moyenPaiement]) resetAtParMoyen[r.moyenPaiement] = r.resetAt;
  }

  const toutesAlertes = await alertesCaisse();
  const comptages = await derniersComptages();
  const corbeille = caisseSeule ? [] : await corbeilleCaisse();

  const panneauPersonne = (code: CaissePerso, nom: string) => (
    <PersonnePanel
      personne={code}
      nom={nom}
      peutConfier={!caisseSeule}
      entries={entriesParPersonne(code)}
      allEntries={entriesPersonnesTout.filter((e) => e.caisse === code)}
      debut={debutMois}
      finExclusive={finMoisExclusive}
      alertes={toutesAlertes.filter((a) => a.personne === code)}
      comptages={comptages.filter((c) => c.personne === code)}
      villas={allVillas}
    />
  );

  // Compte limité à sa caisse : une seule page, la sienne, sans société ni rapports.
  if (caisseSeule) {
    const moi = CAISSES_PERSO.find((c) => c.code === caisseSeule)!;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Ma caisse</h1>
          <p className="text-sm text-muted-foreground">Argent confié, dépenses et restitutions</p>
        </div>
        {panneauPersonne(moi.code, moi.nom)}
      </div>
    );
  }

  const versementsProprio = await versementsPeriode(debutMois, finMoisExclusive).catch(() => []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Caisse</h1>
          <p className="text-sm text-muted-foreground">Argent confié, dépenses et restitutions</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border bg-card p-0.5">
              {toutHistorique ? null : (
              <Link
                href={moisHref("/caisse", subMonths(moisAncre, 1))}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Période précédente"
                title="Période précédente"
              >
                <ChevronLeft className="h-4 w-4" />
              </Link>
              )}
<SelecteurPeriode
  base="/caisse"
  courant={toutHistorique ? MOIS_TOUT : format(moisAncre, "yyyy-MM")}
  options={[
    { valeur: MOIS_TOUT, libelle: "Tout l'historique" },
    ...optionsPeriodes(moisAncre, (d) => format(d, "MMMM yyyy", { locale: fr })),
  ]}
/>
              {toutHistorique ? null : (
              <Link
                href={moisHref("/caisse", addMonths(moisAncre, 1))}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Période suivante"
                title="Période suivante"
              >
                <ChevronRight className="h-4 w-4" />
              </Link>
              )}
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={moisHref("/caisse/rapport", moisAncre)}>
                <FileText className="h-4 w-4" />
                Rapport PDF
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={moisHref("/caisse/rapport/reservations", moisAncre)}>
                <FileText className="h-4 w-4" />
                Par réservation
              </Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {toutHistorique
              ? "Tous les mouvements, depuis le début"
              : `${format(debutMois, "d MMM", { locale: fr })} → ${format(finAffichee, "d MMM yyyy", { locale: fr })}`}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Contrôle de l&apos;équipe</p>
        {/* 2026-12-15 (Kamel : « plus minimaliste et épuré ») : dès deux alertes, une seule ligne
            dépliable au lieu d'une pastille par alerte. */}
        <AlertesCaisse alertes={toutesAlertes} repliable />
        <CorbeilleCaisse items={corbeille} />
      </div>


      <Tabs defaultValue="societe">
        <TabsList className="w-full flex-nowrap justify-start overflow-x-auto">
          <TabsTrigger value="societe" className="shrink-0">Société</TabsTrigger>
          {CAISSES_PERSO.map((c) => (
            <TabsTrigger key={c.code} value={c.code} className="shrink-0">
              {c.nom}
            </TabsTrigger>
          ))}
          <TabsTrigger value="proprios" className="shrink-0">Versements proprio</TabsTrigger>
          <TabsTrigger value="stats" className="shrink-0">Statistiques</TabsTrigger>
        </TabsList>
        <TabsContent value="societe" className="space-y-10 pt-2">
          {/* Espèces toujours ; virement et carte seulement s'ils ont déjà servi (une ligne chacun). */}
          {(["especes", "virement", "carte"] as const)
            .filter((m) => m === "especes" || entriesSocieteTout.some((e) => e.moyenPaiement === m))
            .map((m) => (
              <div key={m} className="space-y-2">
                <p className="text-sm font-semibold">{{ especes: "Espèces", virement: "Virement bancaire", carte: "Carte bleue" }[m]}</p>
                <CaissePanel
                  entries={entriesSociete.filter((e) => e.moyenPaiement === m)}
                  entriesRunningSociete={entriesSocieteTout.filter((e) => e.moyenPaiement === m)}
                  resetAt={resetAtParMoyen[m] ?? null}
                  villas={allVillas}
                  reservations={recentReservations}
                  moyenPaiement={m}
                />
              </div>
            ))}
        </TabsContent>
        {CAISSES_PERSO.map((c) => (
          <TabsContent key={c.code} value={c.code} className="pt-2">
            {panneauPersonne(c.code, c.nom)}
          </TabsContent>
        ))}
        <TabsContent value="proprios" className="pt-2">
          <VersementsProprietairesVue versements={versementsProprio} />
        </TabsContent>
        <TabsContent value="stats" className="pt-2">
          <CaisseStats entries={entriesSociete} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CaissePanel({
  entries,
  entriesRunningSociete,
  resetAt,
  villas,
  reservations,
  moyenPaiement,
}: {
  entries: Entry[];
  // Tout l'historique société de ce moyen de paiement (pas juste le mois affiché), pour calculer
  // le solde depuis la dernière réconciliation — voir commentaire sur caisseReconciliations.
  entriesRunningSociete: { type: string; financePar: string; montant: string; devise: string; createdAt: Date }[];
  resetAt: Date | null;
  villas: { id: string; nom: string; numero: string }[];
  reservations: { id: string; guestName: string; villaId: string | null; villaNom: string | null; villaNumero: string | null }[];
  moyenPaiement: "especes" | "virement" | "carte";
}) {
  // Des montants dans des devises différentes ne doivent jamais être additionnés ensemble
  // (ex. 13000 MAD + 6400 EUR n'a aucun sens) : un jeu de totaux par devise présente. Si la
  // période n'a aucun mouvement, on affiche quand même les cartes à 0 (par défaut en MAD) —
  // sinon la section entière disparaît, ce qui donne l'impression que la page est cassée.
  const devises = entries.length > 0 ? Array.from(new Set(entries.map((e) => e.devise))).sort() : ["MAD"];
  const depuisReconciliation = resetAt ? entriesRunningSociete.filter((e) => e.createdAt >= resetAt) : entriesRunningSociete;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <AddCashEntryDialog villas={villas} reservations={reservations} moyenPaiement={moyenPaiement} />
      </div>

      {devises.map((devise) => {
        const enDevise = entries.filter((e) => e.devise === devise);
        // Deux étages bien séparés : les loyers reçus des clients (aucun rapport avec les
        // dépenses) d'un côté, et l'argent confié par la société + ce qui en a été dépensé
        // de l'autre. Les extras (petit-déj, options...) sont des recettes clients aussi,
        // mais distinctes du loyer pur — donc jamais additionnées dans "Total loyers reçus".
        const totalLoyer = enDevise.filter((e) => e.type === "loyer").reduce((s, e) => s + Number(e.montant), 0);
        const totalDepenseLoyers = enDevise
          .filter((e) => e.type === "depense" && e.financePar === "loyers_perso")
          .reduce((s, e) => s + Number(e.montant), 0);

        // Solde société : calculé depuis la dernière réconciliation ("on repart de zéro"), pas
        // depuis le début du mois affiché — sinon un mois sans nouvelle remise affiche un déficit
        // même quand tout a déjà été réglé avec le boss. Kamel, 2026-09-16.
        const enDeviseReconcilie = depuisReconciliation.filter((e) => e.devise === devise);
        const totalRemise = enDeviseReconcilie.filter((e) => e.type === "remise").reduce((s, e) => s + Number(e.montant), 0);
        // Seules les dépenses financées par l'avance société comptent contre le solde société —
        // une dépense payée avec les loyers personnels de Kamel n'est pas une dette de la société
        // envers lui (voir cashFinanceParEnum dans db/schema.ts), donc exclue de ce calcul.
        const totalDepenseSociete = enDeviseReconcilie
          .filter((e) => e.type === "depense" && e.financePar === "societe")
          .reduce((s, e) => s + Number(e.montant), 0);
        const totalRestitution = enDeviseReconcilie
          .filter((e) => e.type === "restitution")
          .reduce((s, e) => s + Number(e.montant), 0);
        const soldeSociete = totalRemise - totalDepenseSociete - totalRestitution;

        return (
          <div key={devise} className="space-y-4">
            {devises.length > 1 ? <p className="text-sm font-medium text-muted-foreground">{devise}</p> : null}

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Loyers perçus (clients)
              </p>
              <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card">
                <SummaryCard label="Loyers reçus" value={totalLoyer} devise={devise} highlight />
                <SummaryCard label="Dépenses sur mes loyers" value={totalDepenseLoyers} devise={devise} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Société (confié / dépenses){" "}
                  {resetAt ? (
                    <span className="normal-case text-muted-foreground/80">
                      · depuis le {format(resetAt, "d MMM yyyy", { locale: fr })}
                    </span>
                  ) : null}
                </p>
                <CaisseReconciliationButton moyenPaiement={moyenPaiement} />
              </div>
              <div className={BANDEAU}>
                <SummaryCard label="Solde société" value={soldeSociete} devise={devise} highlight />
                <SummaryCard label="Confié" value={totalRemise} devise={devise} />
                <SummaryCard label="Restitué" value={totalRestitution} devise={devise} />
              </div>
            </div>
          </div>
        );
      })}

      <CaisseMouvementsList entries={entries} />
    </div>
  );
}

// Caisse personnelle (Mohamed, Imane, Kamel, Brahim) : sa propre avance, jamais mêlée à la caisse
// société — demande du patron pour Brahim (2026-08-12), étendue à toute l'équipe (2026-12-11).
// Un seul chiffre : l'avance en main (confié − dépensé − restitué).
function PersonnePanel({
  personne,
  nom,
  peutConfier,
  entries,
  allEntries,
  debut,
  finExclusive,
  alertes,
  comptages,
  villas,
}: {
  personne: CaissePerso;
  nom: string;
  peutConfier: boolean;
  entries: Entry[];
  allEntries: { id: string; type: string; montant: string; devise: string; createdAt: Date }[];
  debut: Date;
  finExclusive: Date;
  alertes: Awaited<ReturnType<typeof alertesCaisse>>;
  comptages: Awaited<ReturnType<typeof derniersComptages>>;
  villas: { id: string; nom: string; numero: string }[];
}) {
  // Toujours au moins les cartes en MAD, même sans mouvement — pour ne pas ressembler à un onglet cassé.
  const devises = Array.from(new Set(allEntries.map((e) => e.devise))).sort();
  if (devises.length === 0) devises.push("MAD");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <BrahimCashActions personne={personne} nom={nom} peutConfier={peutConfier} villas={villas} />
      </div>

      {devises.map((devise) => {
        // Caisse et Dépense = ce qui s'est passé pendant la période affichée ; Reste = solde cumulé à
        // la fin de cette période (report des périodes précédentes compris), car l'avance court sans
        // jamais se remettre à zéro (Kamel, 2026-09-09). Pour la période en cours, c'est le solde actuel.
        const enDeviseTout = allEntries.filter((e) => e.devise === devise);
        const dansPeriode = enDeviseTout.filter((e) => e.createdAt >= debut && e.createdAt < finExclusive);
        const jusquaFin = enDeviseTout.filter((e) => e.createdAt < finExclusive);
        const somme = (l: typeof enDeviseTout, t: string) => l.filter((e) => e.type === t).reduce((s, e) => s + Number(e.montant), 0);
        const totalRemise = somme(dansPeriode, "remise");
        const totalDepense = somme(dansPeriode, "depense");
        const totalRestitution = somme(dansPeriode, "restitution");
        const avance = somme(jusquaFin, "remise") - somme(jusquaFin, "depense") - somme(jusquaFin, "restitution");

        return (
          <div key={devise} className="space-y-2">
            {devises.length > 1 ? <p className="text-sm font-medium text-muted-foreground">{devise}</p> : null}
            {/* Les extras ne passent plus par la caisse (Kamel, 2026-12-15) : leur suivi (qui a encaissé,
                reversé au propriétaire ou non) est dans la fiche de la réservation et la compta. */}
            {/* Argent confié, dépensé, puis ce qu'il reste en main : le montant confié reste visible
                même une fois dépensé (Kamel, 2026-12-15 : « on ne voit plus les 3000 MAD d'Imane »). */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-border bg-card px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Caisse</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formaterMontant(totalRemise, devise)}</p>
                <p className="text-xs text-muted-foreground">reçu pour dépenser</p>
              </div>
              <div className="rounded-2xl border border-border bg-card px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dépense</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formaterMontant(totalDepense + totalRestitution, devise)}</p>
                <p className="text-xs text-muted-foreground">{totalRestitution > 0 ? "dépenses + restitué" : "dépenses"}</p>
              </div>
              <div className="rounded-2xl border border-sky-500/40 bg-sky-500/5 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-400">Reste</p>
                <p className={cn("mt-1 text-xl font-semibold tabular-nums", avance < 0 && "text-destructive")}>{formaterMontant(avance, devise)}</p>
                <p className="text-xs text-muted-foreground">en main à la fin de la période</p>
              </div>
            </div>
          </div>
        );
      })}

      <AlertesCaisse alertes={alertes} />
      <CompterCaisse personne={personne} nom={nom} devises={devises} dernier={comptages} />

      <CaisseMouvementsList entries={entries} />
    </div>
  );
}

// 2026-12-04 : un bandeau à trois cases séparées par un filet (comme « Arrivées / Départs / Sur
// place » sur l'accueil) à la place de trois grosses cartes — six cartes à « 0.00 MAD »
// repoussaient les mouvements, qui sont l'essentiel de la page, sous l'écran. Un zéro est grisé.
const BANDEAU = "grid grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card";

function SummaryCard({
  label,
  value,
  devise,
  highlight,
}: {
  label: string;
  value: number;
  devise: string;
  highlight?: boolean;
}) {
  return (
    <div className="min-w-0 px-3 py-2.5 sm:px-4 sm:py-3">
      <p className={cn("text-base font-semibold leading-tight tabular-nums sm:text-xl", value === 0 ? "text-muted-foreground/50" : highlight ? "text-primary" : "")}>
        {formaterMontant(value, devise)}
      </p>
      <p className="mt-0.5 text-xs leading-snug text-muted-foreground sm:text-sm">{label}</p>
    </div>
  );
}
