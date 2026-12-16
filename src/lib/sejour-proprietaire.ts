import { phonesMatch } from "@/lib/phone";

// Séjour du propriétaire du logement (Kamel, 2026-12-09, devant une ligne de « À régler avant
// l'arrivée » : « ça c'est pas une résa, c'est le propriétaire, donc pas besoin d'être ici »).
// Reconnu quand la réservation porte le numéro du propriétaire ou son nom, tels qu'ils sont
// enregistrés sur la fiche du logement — plus seulement pour un nom écrit en dur dans le code.
// Module pur (pas d'accès base) : partagé entre serveur et client.

const TITRES = new Set(["maitre", "me", "mr", "m", "mme", "mlle", "dr", "monsieur", "madame"]);

function motsDuNom(nom: string | null | undefined): string[] {
  return (nom ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((m) => m && !TITRES.has(m));
}

// « Yassine Yakouti » correspond à « Maître Yassine YAKOUTI » : au moins deux mots, tous présents
// dans le nom du propriétaire (un prénom seul ne suffit pas, trop de voyageurs le partagent).
export function nomsCorrespondent(guestName: string | null | undefined, proprietaireNom: string | null | undefined): boolean {
  const voyageur = motsDuNom(guestName);
  const proprietaire = new Set(motsDuNom(proprietaireNom));
  return voyageur.length >= 2 && proprietaire.size >= 2 && voyageur.every((m) => proprietaire.has(m));
}

export function estProprietaireDuLogement(r: {
  guestName: string | null;
  guestPhone: string | null;
  proprietaireNom?: string | null;
  proprietaireTelephone?: string | null;
}): boolean {
  return phonesMatch(r.guestPhone, r.proprietaireTelephone ?? null) || nomsCorrespondent(r.guestName, r.proprietaireNom);
}
