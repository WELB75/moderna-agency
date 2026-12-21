import { format } from "date-fns";
import { fr } from "date-fns/locale";

// Message de relance envoyé au voyageur quand la limite J-1 est dépassée et qu'il manque encore
// la fiche de police ou la signature des conditions (Kamel, 2026-12-21 : « quand une personne est
// en retard niveau fiche police, faut vraiment mettre l'urgence en valeur, faut qu'il relance le
// client »). Court, et un seul lien : celui de l'espace séjour, où tout se fait (pas le lien /g/
// de la fiche seule). Prérempli dans WhatsApp, l'équipe peut le retoucher avant de l'envoyer.
export function messageRelanceDocuments({
  guestName,
  checkIn,
  manquants,
  lien,
}: {
  guestName: string;
  // Heure marocaine stockée telle quelle en UTC, comme partout dans l'app (lib/now.ts).
  checkIn: Date;
  // "Fiche police", "Contrat" (lib/echeance-documents.ts).
  manquants: string[];
  lien: string;
}): string {
  const prenom = guestName.trim().split(/\s+/)[0] || "";
  const jour = format(new Date(checkIn.getUTCFullYear(), checkIn.getUTCMonth(), checkIn.getUTCDate()), "EEEE d MMMM", { locale: fr });
  const fiche = manquants.includes("Fiche police");
  const contrat = manquants.includes("Contrat");
  const quoi = fiche && contrat ? "la fiche de police et la signature des conditions de séjour" : contrat ? "la signature des conditions de séjour" : "la fiche de police";
  return [
    `Bonjour${prenom ? ` ${prenom}` : ""},`,
    `Votre arrivée approche (${jour}) et il nous manque encore ${quoi}. ${fiche ? "C'est obligatoire au Maroc pour chaque adulte, et cela" : "Cela"} prend 2 minutes depuis votre espace séjour :`,
    lien,
    "Merci d'avance !\nL'équipe Moderna Agency",
  ].join("\n\n");
}
