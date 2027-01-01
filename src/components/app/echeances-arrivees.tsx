import { chargerArriveesDocuments, progressionFiche } from "@/lib/arrivees-documents";
import { calculerEcheance } from "@/lib/echeance-documents";
import { perimetreDuCompte, typeVisible } from "@/lib/vue-villas";
import { ListeEcheances } from "@/components/app/liste-echeances";
import { echeancesMasquees } from "@/lib/echeances-masquees";
import { reservationsAvecExtras } from "@/lib/actualite";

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
  const [arrivees, perimetre, masquees] = await Promise.all([chargerArriveesDocuments(now, NB_JOURS), perimetreDuCompte(), echeancesMasquees()]);
  // Kamel, 2026-11-05 : pour lui et Mohamed, seulement les villas de Moderna 1 (Zaraba) et Moderna 2 (lib/vue-villas.ts).
  const dansLePerimetre = arrivees
    // Séjour du propriétaire du logement : rien à lui réclamer (Kamel, 2026-12-09).
    .filter((a) => !a.sejourProprietaire)
    .filter((a) => typeVisible(perimetre, a.villaType))
    // Mohamed : seulement les villas de Moderna 1 (Zaraba) et Moderna 2 (lib/perimetre-logements.ts).
    .filter((a) => perimetre !== "villas" || (a.domaineNom !== null && DOMAINES_SUIVIS.includes(a.domaineNom)));
  // Extras : qui en a choisi, et le score du mois à venir (toutes les arrivées, papiers faits ou non).
  const avecExtras = await reservationsAvecExtras(dansLePerimetre.map((a) => a.id));
  const aSurveiller = dansLePerimetre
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

  // 2026-12-20 (Kamel : « ça prend trop de place, trop d'espace vide » et « pouvoir supprimer ceux
  // qu'on souhaite ») : le titre, le nombre et le bouton « Retirer » sont dessinés par la liste
  // (liste-echeances.tsx), qui connaît le mode en cours. Les arrivées retirées à la main
  // (lib/echeances-masquees.ts) restent envoyées, marquées, pour pouvoir être remises.
  return (
    <ListeEcheances
      extrasScore={{ avec: dansLePerimetre.filter((a) => avecExtras.has(a.id)).length, total: dansLePerimetre.length }}
      lignes={aSurveiller.map((a) => ({
        reservationId: a.id,
        villaNom: a.villaNom ?? "Logement",
        villaType: a.villaType,
        guestName: a.guestName,
        canal: a.canal,
        checkIn: a.checkIn,
        ficheStatut: a.ficheStatut,
        contratStatut: a.contratStatut,
        progressionFiche: progressionFiche(a.fiche),
        nomsRecus: a.fiche && a.ficheStatut !== "complete" ? a.fiche.noms : [],
        ficheId: a.fiche?.id ?? null,
        ficheEnvoyee: a.ficheEnvoyee,
        numeroManquant: a.numeroManquant,
        guestPhone: a.guestPhone,
        enRetard: a.echeance.etat === "retard" || a.echeance.etat === "arrive",
        contratRequis: a.contratRequis,
        cautionStatut: a.cautionStatut,
        cautionMontant: Number(a.caution) > 0 ? Number(a.caution) : null,
        cautionDevise: a.devisePaiement,
        extras: avecExtras.has(a.id),
        masquee: masquees.has(a.id),
      }))}
    />
  );
}
