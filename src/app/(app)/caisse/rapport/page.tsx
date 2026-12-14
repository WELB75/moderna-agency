import { notFound } from "next/navigation";
import { caisseSeuleDuCompte } from "@/lib/caisses-perso-acces";
import { desc, eq, and, gte, lt } from "drizzle-orm";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { getDb } from "@/db";
import { cashEntries, villas, domaines, reservations } from "@/db/schema";
import { Logo } from "@/components/app/logo";
import { PrintButton } from "@/components/app/print-button";
import { domaineEstActif } from "@/lib/domaines-actifs";
import { periodeAncre, periodeBounds } from "@/lib/caisse-periode";
import { CATEGORIE_LABELS, TYPE_LABELS, type Entry } from "@/lib/caisse-labels";
import { chargerRapportCompta } from "@/lib/compta-rapport";

const MOYEN_LABELS: Record<string, string> = {
  especes: "Espèces",
  virement: "Virement bancaire",
  carte: "Carte bleue",
};

export default async function CaisseRapportPage({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string }>;
}) {
  // Rapports comptables : réservés à l'équipe complète, pas aux comptes limités à leur caisse.
  if (await caisseSeuleDuCompte()) notFound();
  const db = getDb();

  const { mois } = await searchParams;
  const moisAncre = periodeAncre(mois);
  const { debut: debutMois, finExclusive: finMoisExclusive, finAffichee } = periodeBounds(moisAncre);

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

  const entriesSociete = entries.filter((e) => e.caisse === "societe");
  const entriesBrahim = entries.filter((e) => e.caisse === "brahim");

  // Loyers réellement encaissés sur les réservations de la période (séjours terminés), en euros :
  // la comptable (2026-12-04) ne retrouvait pas dans le PDF le « montant total des loyers perçus ».
  // Les loyers de la caisse ne couvrent que ce qui est saisi à la main ; Airbnb, Booking et les
  // virements vivent dans les réservations.
  const rapportResa = await chargerRapportCompta(moisAncre).catch(() => null);

  // Cosmétique seulement (les bornes de la requête restent celles de la période comptable
  // complète, sans quoi une période en cours afficherait "jusqu'au 10" alors qu'on est le 3).
  const maintenant = new Date();
  const finPeriodeAffichee = finAffichee > maintenant ? maintenant : finAffichee;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 print:max-w-none print:p-0">
      <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>
      <div className="flex items-center justify-between print:hidden">
        <div>
          <p className="font-semibold">Rapport de caisse — comptabilité</p>
          <p className="text-sm text-muted-foreground">
            {format(debutMois, "d MMM", { locale: fr })} → {format(finPeriodeAffichee, "d MMM yyyy", { locale: fr })}
          </p>
        </div>
        <PrintButton />
      </div>

      <div className="hidden items-center justify-between print:flex">
        <Logo size={56} />
        <div className="text-right">
          <p className="text-lg font-semibold">Rapport de caisse</p>
          <p className="text-sm text-muted-foreground">
            Période du {format(debutMois, "d MMMM", { locale: fr })} au {format(finPeriodeAffichee, "d MMMM yyyy", { locale: fr })}
          </p>
          <p className="text-xs text-muted-foreground">Édité le {format(maintenant, "d MMMM yyyy", { locale: fr })}</p>
        </div>
      </div>

      <Synthese entries={entriesSociete} encaisseReservations={rapportResa ? { total: rapportResa.totaux.encaisse, facture: rapportResa.totaux.facture, reste: rapportResa.totaux.reste, nb: rapportResa.lignes.length } : null} />

      <RapportSection titre="Caisse société" entries={entriesSociete} />
      {entriesBrahim.length > 0 ? <RapportSection titre="Caisse Brahim" entries={entriesBrahim} /> : null}
    </div>
  );
}

function RapportSection({ titre, entries }: { titre: string; entries: Entry[] }) {
  const devises = entries.length > 0 ? Array.from(new Set(entries.map((e) => e.devise))).sort() : ["MAD"];

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">{titre}</h2>
      {devises.map((devise) => {
        const enDevise = entries.filter((e) => e.devise === devise);
        const moyens = Array.from(new Set(enDevise.map((e) => e.moyenPaiement)));

        return (
          <div key={devise} className="space-y-4">
            {moyens.map((moyen) => (
              <MoyenTable
                key={moyen}
                titre={`${MOYEN_LABELS[moyen] ?? moyen} (${devise})`}
                entries={enDevise.filter((e) => e.moyenPaiement === moyen)}
                devise={devise}
              />
            ))}
            <TotauxDevise entries={enDevise} devise={devise} />
          </div>
        );
      })}
    </div>
  );
}

// Largeurs fixes en % (somme = 100) : évite que le tableau dépasse la largeur imprimable — sans
// ça, le conteneur "overflow-x-auto" (pensé pour le scroll à l'écran) coupe silencieusement les
// colonnes de droite à l'impression au lieu de les faire défiler, d'où les infos manquantes.
const COL_WIDTHS = ["8%", "16%", "15%", "10%", "24%", "12%", "15%"];

function MoyenTable({ titre, entries, devise }: { titre: string; entries: Entry[]; devise: string }) {
  if (entries.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium break-after-avoid">{titre}</p>
      <div className="overflow-x-auto rounded-md border print:overflow-visible print:rounded-none print:border-none">
        <table className="w-full table-fixed text-[11px] print:text-[9px]">
          <colgroup>
            {COL_WIDTHS.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b bg-muted/50 text-left print:bg-transparent">
              <th className="p-2 font-medium print:border-b print:border-black/40 print:p-1">Date</th>
              <th className="p-2 font-medium print:border-b print:border-black/40 print:p-1">Type</th>
              <th className="p-2 font-medium print:border-b print:border-black/40 print:p-1">Bien</th>
              <th className="p-2 font-medium print:border-b print:border-black/40 print:p-1">Client</th>
              <th className="p-2 font-medium print:border-b print:border-black/40 print:p-1">Description</th>
              <th className="p-2 font-medium print:border-b print:border-black/40 print:p-1">Responsable</th>
              <th className="p-2 text-right font-medium print:border-b print:border-black/40 print:p-1">Montant</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="break-inside-avoid border-b last:border-0">
                <td className="whitespace-nowrap p-2 print:p-1">{format(new Date(e.createdAt), "d MMM", { locale: fr })}</td>
                <td className="p-2 break-words print:p-1">
                  {TYPE_LABELS[e.type] ?? e.type}
                  {e.categorie ? ` · ${CATEGORIE_LABELS[e.categorie] ?? e.categorie}` : ""}
                </td>
                <td className="p-2 break-words print:p-1">
                  {e.villaNom ? `${e.villaNom} (n°${e.villaNumero})` : "—"}
                </td>
                <td className="p-2 break-words print:p-1">{e.guestName ?? "—"}</td>
                <td className="p-2 break-words print:p-1">{e.description ?? "—"}</td>
                <td className="p-2 break-words print:p-1">{e.responsable ?? "—"}</td>
                <td className="whitespace-nowrap p-2 text-right font-medium print:p-1">
                  {e.type === "remise" || e.type === "loyer" || e.type === "extra" ? "+" : "-"}
                  {Number(e.montant).toFixed(2)} {devise}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TotauxDevise({ entries, devise }: { entries: Entry[]; devise: string }) {
  const totalLoyer = entries.filter((e) => e.type === "loyer").reduce((s, e) => s + Number(e.montant), 0);
  const totalExtra = entries.filter((e) => e.type === "extra").reduce((s, e) => s + Number(e.montant), 0);
  const totalRemise = entries.filter((e) => e.type === "remise").reduce((s, e) => s + Number(e.montant), 0);
  const totalDepenseSociete = entries
    .filter((e) => e.type === "depense" && e.financePar === "societe")
    .reduce((s, e) => s + Number(e.montant), 0);
  const totalDepenseLoyers = entries
    .filter((e) => e.type === "depense" && e.financePar === "loyers_perso")
    .reduce((s, e) => s + Number(e.montant), 0);
  const totalRestitution = entries.filter((e) => e.type === "restitution").reduce((s, e) => s + Number(e.montant), 0);
  const solde = totalRemise - totalDepenseSociete - totalRestitution;

  const lignes = [
    ["Total loyers reçus", totalLoyer],
    ["Extras (petit-déj, options...)", totalExtra],
    ["Total confié (remise)", totalRemise],
    ["Total dépenses (financées société)", totalDepenseSociete],
    ["Total dépenses (financées loyers perso)", totalDepenseLoyers],
    ["Total restitué", totalRestitution],
    ["Solde", solde],
  ] as const;

  return (
    <div className="grid break-inside-avoid grid-cols-2 gap-x-6 gap-y-1 rounded-md border p-3 text-sm sm:grid-cols-4 print:grid-cols-4 print:p-2 print:text-xs">
      {lignes.map(([label, value]) => (
        <div key={label}>
          <p className="text-xs text-muted-foreground print:text-[9px]">{label}</p>
          <p className="font-semibold">
            {value.toFixed(2)} {devise}
          </p>
        </div>
      ))}
    </div>
  );
}


// Synthèse en tête du PDF : tous les totaux de la période réunis, par devise puis par moyen de
// paiement, avec en premier le montant total des loyers perçus (demande de la comptable, 2026-12-04).
function Synthese({
  entries,
  encaisseReservations,
}: {
  entries: Entry[];
  encaisseReservations: { total: number; facture: number; reste: number; nb: number } | null;
}) {
  const devises = entries.length > 0 ? Array.from(new Set(entries.map((e) => e.devise))).sort() : ["MAD"];
  const somme = (liste: Entry[], type: string, financePar?: string) =>
    liste.filter((e) => e.type === type && (!financePar || e.financePar === financePar)).reduce((s, e) => s + Number(e.montant), 0);
  const fmt = (v: number, d: string) => `${v.toFixed(2)} ${d}`;

  return (
    <div className="space-y-3 break-inside-avoid rounded-md border p-3 print:rounded-none print:p-2">
      <h2 className="text-base font-semibold">Synthèse de la période</h2>

      {encaisseReservations ? (
        <div>
          <p className="text-xs text-muted-foreground print:text-[9px]">
            Montant total des loyers perçus sur les réservations ({encaisseReservations.nb} séjours terminés dans la période)
          </p>
          <p className="text-lg font-semibold">{fmt(encaisseReservations.total, "EUR")}</p>
          <p className="text-xs text-muted-foreground print:text-[9px]">
            Total facturé {fmt(encaisseReservations.facture, "EUR")} · reste à encaisser {fmt(encaisseReservations.reste, "EUR")} (tous canaux, convertis en euros)
          </p>
        </div>
      ) : null}

      {devises.map((devise) => {
        const enDevise = entries.filter((e) => e.devise === devise);
        const moyens = ["especes", "virement", "carte"] as const;
        const ligne = (liste: Entry[]) => [
          somme(liste, "loyer"),
          somme(liste, "extra"),
          somme(liste, "remise"),
          somme(liste, "depense", "societe"),
          somme(liste, "depense", "loyers_perso"),
          somme(liste, "restitution"),
        ];
        const tot = ligne(enDevise);
        const solde = tot[2] - tot[3] - tot[5];
        const lignes = [
          ["Total loyers reçus (caisse)", tot[0]],
          ["Extras (petit-déj, options...)", tot[1]],
          ["Total confié (remise)", tot[2]],
          ["Dépenses (financées société)", tot[3]],
          ["Dépenses (financées loyers perso)", tot[4]],
          ["Total restitué", tot[5]],
          ["Solde de la période", solde],
        ] as const;
        return (
          <div key={devise} className="space-y-2">
            <p className="text-sm font-medium">{devise}</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4 print:grid-cols-4 print:text-xs">
              {lignes.map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground print:text-[9px]">{label}</p>
                  <p className="font-semibold">{fmt(value, devise)}</p>
                </div>
              ))}
            </div>
            <table className="w-full text-[11px] print:text-[9px]">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-1 font-medium">Moyen de paiement</th>
                  <th className="p-1 text-right font-medium">Loyers</th>
                  <th className="p-1 text-right font-medium">Extras</th>
                  <th className="p-1 text-right font-medium">Confié</th>
                  <th className="p-1 text-right font-medium">Dépenses société</th>
                  <th className="p-1 text-right font-medium">Dépenses loyers perso</th>
                  <th className="p-1 text-right font-medium">Restitué</th>
                </tr>
              </thead>
              <tbody>
                {moyens.map((m) => {
                  const l = ligne(enDevise.filter((e) => e.moyenPaiement === m));
                  if (l.every((v) => v === 0)) return null;
                  return (
                    <tr key={m} className="border-b last:border-0">
                      <td className="p-1">{MOYEN_LABELS[m]}</td>
                      {l.map((v, i) => (
                        <td key={i} className="p-1 text-right tabular-nums">
                          {v.toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
