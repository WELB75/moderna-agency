import { chargerArriveesDocuments, progressionFiche } from "@/lib/arrivees-documents";
import { calculerEcheance } from "@/lib/echeance-documents";
import { villasSeulement } from "@/lib/vue-villas";
import { ListeEcheances } from "@/components/app/liste-echeances";

// « Prochaines échéances » — Fouad, 2026-10-31 : « je voulais un vrai compteur qu'on voit tout le
// temps. Par exemple pour la villa Sophia j'ai une réservation vendredi prochain et j'aimerais
// bien avoir un compteur. » Le compte à rebours des cartes d'agenda n'était visible que dans la
// semaine affichée, et celui du bloc « Fiche police, contrat et caution » seulement une fois le
// bloc déplié.
//
// Ici : une ligne par arrivée des 30 prochains jours dont les documents ne sont pas tous réglés
// (fiche police complète + contrat signé), toujours visible dès l'ouverture, avec le compteur
// jusqu'à la limite J-1 (24 h avant l'arrivée, lib/echeance-documents.ts) et ce qui manque :
// « Passeports 2/4 » (reçus / attendus, voir lib/arrivees-documents.ts) et « Contrat ». Les
// arrivées déjà en ordre n'apparaissent pas : c'est une liste de choses à surveiller, pas un agenda.
//
// 2026-11-01, Fouad : la fenêtre de 10 jours était trop courte pour anticiper ; il veut voir au
// moins 20 jours d'arrivées à venir, les 5 premières lignes restant visibles comme avant et le
// reste derrière « Voir plus » (liste-echeances.tsx).
//
// 2026-10-31, deuxième passe : la première version (une carte par arrivée, gros chiffre, fond
// rouge) faisait « des gros blocs » sur PC. Désormais un seul bloc, une ligne par arrivée sur PC
// (liste-echeances.tsx), de petites bulles qui défilent au doigt sur téléphone ; le chrono ne tourne
// à la seconde que sous 24 h / en retard (ligne-echeance.tsx). Liseré bordeaux = villa, vert
// d'eau = appartement.
//
// Gris : on a le temps. Orange : moins de 24 h avant la limite. Rouge : limite dépassée / arrivé
// sans papiers. Les retards passent en tête, puis par date d'arrivée.

// Kamel, 2026-11-01 : « Voir plus » doit montrer tout le mois, donc 30 jours (et non plus 20).
const NB_JOURS = 30;
const DOMAINES_SUIVIS = ["Domaine Moderna II", "Domaine Zaraba"];

// Caution : « aucune » si rien n'est demandé (Airbnb, ou montant à 0), « recue » une fois payée.
function statutCautionLigne(a: { caution: string | null; cautionPayee: boolean }): "recue" | "a_recevoir" | "aucune" {
  if (a.cautionPayee) return "recue";
  return Number(a.caution) > 0 ? "a_recevoir" : "aucune";
}

export async function EcheancesArrivees({ now }: { now: Date }) {
  const [arrivees, seulementVillas] = await Promise.all([chargerArriveesDocuments(now, NB_JOURS), villasSeulement()]);
  // Kamel, 2026-11-05 : pour lui et Mohamed, seulement les villas de Moderna 1 (Zaraba) et Moderna 2 (lib/vue-villas.ts).
  const aSurveiller = arrivees
    .filter((a) => !seulementVillas || (a.villaType !== "appartement" && a.domaineNom !== null && DOMAINES_SUIVIS.includes(a.domaineNom)))
    .map((a) => {
      const cautionStatut = statutCautionLigne(a);
      return { ...a, cautionStatut, echeance: calculerEcheance({ checkIn: a.checkIn, ficheStatut: a.ficheStatut, contratStatut: a.contratStatut, cautionStatut }, now) };
    })
    // Une caution encore à recevoir garde la ligne affichée (notée, sans chrono ni rouge).
    .filter((a) => a.echeance.etat !== "ok" || a.cautionStatut === "a_recevoir")
    // Les 5 premières lignes sont les arrivées les plus proches (Kamel, 2026-11-01) ; les retards
    // sont de toute façon les plus proches, puisque la limite J-1 précède l'arrivée.
    .sort((a, b) => a.checkIn.getTime() - b.checkIn.getTime());

  if (aSurveiller.length === 0) return null;

  return (
    <section aria-label="Prochaines échéances" className="space-y-2">
      {/* 2026-12-04 : un vrai titre, la règle dessous. L'ancien libellé en petites capitales
          (« PROCHAINES ÉCHÉANCES · FICHE POLICE, CONTRAT ET CAUTION AVANT J-1 · 14 ») prenait
          trois lignes sur téléphone. */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-1">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">
            À régler avant l&apos;arrivée
            <span className="ml-1.5 font-normal text-muted-foreground">· {aSurveiller.length}</span>
          </h2>
          <p className="text-xs text-muted-foreground">Fiche police, contrat et caution, au plus tard 24 h avant</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-[3px] rounded-full bg-primary" aria-hidden />Villa</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-[3px] rounded-full bg-teal-500/80" aria-hidden />Appartement</span>
        </div>
      </div>
      <ListeEcheances
        lignes={aSurveiller.map((a) => ({
          reservationId: a.id,
          villaNom: a.villaNom ?? "Logement",
          villaType: a.villaType,
          guestName: a.guestName,
          checkIn: a.checkIn,
          ficheStatut: a.ficheStatut,
          contratStatut: a.contratStatut,
          progressionFiche: progressionFiche(a.fiche),
          ficheId: a.fiche?.id ?? null,
          ficheEnvoyee: a.ficheEnvoyee,
          contratRequis: a.contratRequis,
          cautionStatut: a.cautionStatut,
          cautionMontant: Number(a.caution) > 0 ? Number(a.caution) : null,
          cautionDevise: a.devisePaiement,
        }))}
      />
    </section>
  );
}
