import { etatOptionsReservation, type EtatOptions } from "@/lib/compta-reservation";
import { OptionsFacturees } from "@/components/app/options-facturees";

async function lireEtat(reservationId: string): Promise<EtatOptions | null> {
  try {
    return await etatOptionsReservation(reservationId);
  } catch (err) {
    // Une erreur de lecture ne doit jamais casser la carte du tableau de bord : on n'affiche rien.
    console.error("Carte réservation : options facturées illisibles", err);
    return null;
  }
}

// Charge les lignes facturées, le canal et les tarifs du logement (dans la devise des extras), puis
// affiche les cases à cocher.
export async function OptionsFactureesServeur({ reservationId }: { reservationId: string }) {
  const etat = await lireEtat(reservationId);
  if (!etat) return null;
  // La clé reprend lignes et paiements : après une confirmation ou un paiement, le bloc repart des données à jour.
  return <OptionsFacturees key={JSON.stringify([etat.lignes, etat.paiementsExtras])} reservationId={reservationId} etat={etat} />;
}
