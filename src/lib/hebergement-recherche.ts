import { conflitsSejour, indisponibilites } from "@/lib/disponibilite";
import { ajouterJours, NUITS_MIN } from "@/lib/hebergement-calendrier";
import { calculerPrixPlateforme, calculerPrixSejour } from "@/lib/pricelabs/sejour";
import { calculerPrix, type PrixAffiche } from "@/lib/hebergement-regles";

export type Offre = { disponible: boolean; verifie: boolean; prix: PrixAffiche | null; nuits: number; tropCourt?: boolean };

// 2 nuits minimum, sauf la nuit isolée : libre alors que la veille et le lendemain sont pris
// (Kamel, 2026-12-23). On regarde donc une nuit de chaque côté du séjour demandé.
async function nuitIsoleeReelle(villaId: string, arrivee: string, depart: string): Promise<boolean> {
  const veille = ajouterJours(arrivee, -1);
  const { nuits } = await indisponibilites(villaId, veille, ajouterJours(depart, 1));
  return nuits.includes(veille) && nuits.includes(depart) && !nuits.includes(arrivee);
}

// Disponibilité en direct (réservations + Beds24 + PriceLabs) et prix d'un séjour. Si le calendrier
// ne répond pas, on n'affiche pas « disponible » : la demande reste possible, l'équipe confirme.
export async function offrePourSejour(villaId: string, arrivee: string, depart: string, nuits: number, promoPourcentage = 0): Promise<Offre> {
  try {
    if (nuits < NUITS_MIN && !(await nuitIsoleeReelle(villaId, arrivee, depart))) {
      return { disponible: false, verifie: true, prix: null, nuits, tropCourt: true };
    }
    const [dispo, plateforme, direct] = await Promise.all([
      conflitsSejour(villaId, arrivee, depart),
      calculerPrixPlateforme(villaId, arrivee, depart),
      calculerPrixSejour(villaId, arrivee, depart),
    ]);
    const disponible = dispo.conflits.length === 0;
    if (!plateforme.ok) return { disponible, verifie: dispo.tempsReel, prix: null, nuits };
    const fixe = direct.ok && Math.round(direct.total) !== Math.round(plateforme.total) ? direct.total : null;
    return { disponible, verifie: dispo.tempsReel, prix: calculerPrix(plateforme.total, { directFixe: fixe, promoPourcentage }), nuits };
  } catch (e) {
    console.error("[hebergement] offre impossible :", e instanceof Error ? e.message : e);
    return { disponible: false, verifie: false, prix: null, nuits };
  }
}
