import { chargerArriveesDocuments, progressionFiche } from "@/lib/arrivees-documents";
import { calculerEcheance } from "@/lib/echeance-documents";
import { perimetreDuCompte, typeVisible } from "@/lib/vue-villas";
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
  const [arrivees, perimetre] = await Promise.all([chargerArriveesDocuments(now, NB_JOURS), perimetreDuCompte()]);
  // Kamel, 2026-11-05 : pour lui et Mohamed, seulement les villas de Moderna 1 (Zaraba) et Moderna 2 (lib/vue-villas.ts).
  const aSurveiller = arrivees
    // Séjour du propriétaire du logement : rien à lui réclamer (Kamel, 2026-12-09).
    .filter((a) => !a.sejourProprietaire)
    .filter((a) => typeVisible(perimetre, a.villaType))
    // Mohamed : seulement les villas de Moderna 1 (Zaraba) et Moderna 2 (lib/perimetre-logements.ts).
    .filter((a) => perimetre !== "villas" || (a.domaineNom !== null && DOMAINES_SUIVIS.includes(a.domaineNom)))
    .map((a) => {
      const cautionStatut = statutCautionLigne(a);
      return { ...a, cautionStatut, echeance: calculerEcheance({ checkIn: a.checkIn, ficheStatut: a.ficheStatut, contratStatut: a.contratStatut, cautionStatut }, now) };
    })
    // Kamel, 2026-12-09, devant une ligne « documents prêts » restée pour sa caution : « tant que
    // fiche police et contrat sont ok, on doit plus les voir ». Seuls les documents décident : ni
    // une caution à recevoir, ni un numéro WhatsApp manquant ne gardent une arrivée dans la liste
    // (le rappel du numéro reste sur les lignes affichées et sur les cartes de l'agenda).
    .filter((a) => a.echeance.etat !== "ok")
    // Les 5 premières lignes sont les arrivées les plus proches (Kamel, 2026-11-01) ; les retards
    // sont de toute façon les plus proches, puisque la limite J-1 précède l'arrivée.
    .sort((a, b) => a.checkIn.getTime() - b.checkIn.getTime());

  if (aSurveiller.length === 0) return null;

  return (
    <section aria-label="Prochaines échéances" className="space-y-2">
      {/* 2026-12-04 (Kamel) : une seule ligne discrète, titre + nombre. La phrase d'explication et
          la légende « Villa / Appartement » sont retirées (« c'est bon, on a compris ») : la
          couleur du liseré suffit. */}
      {/* 2026-12-09 : même gabarit que « Sur place maintenant » et les jours de l'agenda (15 px
          gras, nombre en gris, calé à gauche) — avant, ce titre était plus petit, gris et décalé. */}
      <div className="flex items-baseline gap-2">
        <h2 className="text-[0.9375rem] font-semibold">À régler avant l&apos;arrivée</h2>
        <span className="text-sm tabular-nums text-muted-foreground">· {aSurveiller.length}</span>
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
          nomsRecus: a.fiche && a.ficheStatut !== "complete" ? a.fiche.noms : [],
          ficheId: a.fiche?.id ?? null,
          ficheEnvoyee: a.ficheEnvoyee,
          numeroManquant: a.numeroManquant,
          contratRequis: a.contratRequis,
          cautionStatut: a.cautionStatut,
          cautionMontant: Number(a.caution) > 0 ? Number(a.caution) : null,
          cautionDevise: a.devisePaiement,
        }))}
      />
    </section>
  );
}
