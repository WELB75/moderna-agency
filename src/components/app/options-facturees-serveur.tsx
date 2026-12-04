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
  return <OptionsFacturees reservationId={reservationId} etat={etat} />;
}
