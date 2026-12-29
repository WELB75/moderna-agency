import { typeVisible, type Perimetre } from "./perimetre-logements.ts";
import type { RoleAcces } from "./acces-roles.ts";

// Notifications de l'app (Kamel, 2026-12-18 : « on va attaquer les notifications sur l'app »).
// Choix arrêtés avec lui : sur le téléphone ET dans une cloche de l'app ; quatre familles
// d'évènements (espace voyageur, réservations, messages voyageurs, urgences du jour) ; chacun
// reçoit selon son rôle ; les alertes WhatsApp / Telegram existantes restent en place.
// Ce fichier : les règles, sans accès base (testé avec node --test). L'envoi est dans notifications.ts.

export type CategorieNotif = "espace-voyageur" | "reservation" | "message" | "urgence" | "annonce";

export const LIBELLE_CATEGORIE: Record<CategorieNotif, string> = {
  "espace-voyageur": "Espace voyageur",
  reservation: "Réservations",
  message: "Messages voyageurs",
  urgence: "Urgences du jour",
  annonce: "Annonces à l'équipe",
};

export type NotifAEnvoyer = {
  categorie: CategorieNotif;
  titre: string;
  corps: string;
  lien: string;
  typeLogement?: "villa" | "appartement" | null;
  reservationId?: string | null;
  // Même clé = même notification : elle n'est créée (et envoyée) qu'une fois.
  cle?: string | null;
  // Compte à l'origine de l'évènement : inutile de le prévenir de ce qu'il vient de faire.
  sauf?: string | null;
  // Son joué par l'app quand elle est ouverte à l'arrivée de la notification (lib/son-caisse.ts).
  son?: "caisse";
  // Sur le téléphone, une notification de même tag remplace la précédente (par défaut : sa clé).
  tag?: string;
};

// Qui reçoit quoi (« chacun selon son rôle ») :
// - administrateur : tout ;
// - manager : tout ce qui touche son périmètre (villas, appartements, ou les deux) ;
// - prestataire et propriétaire : rien pour l'instant — aucune des quatre familles ne les concerne
//   (elles parlent des voyageurs, des réservations et des documents).
export function peutRecevoir(role: RoleAcces | null, perimetre: Perimetre, n: { typeLogement?: string | null }): boolean {
  if (role === "admin") return true;
  if (role === "manager" || role === "membre") return n.typeLogement ? typeVisible(perimetre, n.typeLogement) : true;
  return false;
}

function court(logement: string | null | undefined): string {
  return (logement ?? "").replace(/^Villa\s+/i, "").trim();
}

function qui(resa: { guestName: string; villaNom: string | null }): string {
  const l = court(resa.villaNom);
  return l ? `${resa.guestName} · ${l}` : resa.guestName;
}

// Ce qu'un voyageur fait dans son espace et qui mérite une alerte : une demande de service (dont
// la cuisinière), une annulation ou modification de sa part, des extras payés en ligne, la fiche
// de police terminée. Le reste (coordonnées, code promo, propositions) reste dans le bloc
// « Espace voyageur » du tableau de bord, sans faire sonner le téléphone.
export function notifDepuisActivite(
  e: { reservationId: string; type: string; titre: string; detail?: string | null; cle?: string | null },
  resa: { guestName: string; villaNom: string | null; villaType: "villa" | "appartement" | null }
): NotifAEnvoyer | null {
  const base = { categorie: "espace-voyageur" as const, typeLogement: resa.villaType, reservationId: e.reservationId };
  if (e.type === "service") {
    const cuisine = /cuisini[èe]re/i.test(`${e.titre} ${e.detail ?? ""}`);
    const titre = /annul/i.test(e.titre) ? "Demande annulée par le voyageur" : /modifi/i.test(e.titre) ? "Demande modifiée par le voyageur" : cuisine ? "Commande cuisinière" : "Demande de service";
    return { ...base, titre, corps: [qui(resa), e.detail].filter(Boolean).join(" — "), lien: "/demandes" };
  }
  if (e.type === "paiement") {
    return { ...base, titre: "Extras payés en ligne", corps: [qui(resa), e.detail].filter(Boolean).join(" — "), lien: `/reservations/${e.reservationId}`, cle: e.cle ? `voyageur-${e.cle}` : null };
  }
  if (e.type === "fiche_police" && /termin/i.test(e.titre)) {
    return { ...base, titre: "Fiche de police terminée", corps: [qui(resa), e.detail].filter(Boolean).join(" — "), lien: `/reservations/${e.reservationId}`, cle: `fiche-terminee-${e.reservationId}` };
  }
  return null;
}

// Vol en retard : une alerte à partir de 30 min, puis seulement quand le retard change de palier
// (30 min, 1 h, 2 h, 3 h…), pas à chaque nouvelle estimation.
export function palierRetardVol(minutes: number | null): number | null {
  if (minutes === null || minutes < 30) return null;
  if (minutes < 60) return 30;
  return Math.floor(minutes / 60) * 60;
}

// Conversations qui attendent une réponse : celles qui sont nouvelles, ou où le voyageur a réécrit
// depuis le dernier relevé.
export type AttenteMessage = { key: string; lastAt: number; channel: string; nom?: string | null; logement?: string | null };

export function nouveauxMessages(avant: AttenteMessage[], apres: AttenteMessage[]): AttenteMessage[] {
  const connus = new Map(avant.map((a) => [a.key, a.lastAt]));
  return apres.filter((a) => a.lastAt > (connus.get(a.key) ?? 0));
}

const LIBELLE_CANAL_MESSAGE: Record<string, string> = { airbnb: "Airbnb", booking: "Booking.com", whatsapp: "WhatsApp" };

export function notifDepuisMessage(m: AttenteMessage): NotifAEnvoyer {
  const canal = LIBELLE_CANAL_MESSAGE[m.channel] ?? "Message";
  return {
    categorie: "message",
    titre: `Message ${canal} à répondre`,
    corps: [m.nom?.trim() || "Un voyageur", court(m.logement)].filter(Boolean).join(" · "),
    lien: "/chat",
    // La boîte de réception ne dit pas si c'est une villa ou un appartement : toute l'équipe le voit.
    typeLogement: null,
    cle: `message-${m.key}-${m.lastAt}`,
  };
}

// Annonce à toute l'équipe, écrite par un administrateur depuis la cloche (Kamel, 2026-12-19 :
// « envoie une notif test à tous les utilisateurs »). Sans logement : toute l'équipe la reçoit,
// son auteur compris (c'est sa confirmation que l'envoi est bien parti). null si le texte est vide.
export const LONGUEUR_MAX_ANNONCE = 200;

export function notifAnnonce(texte: string, auteur?: string | null): NotifAEnvoyer | null {
  const corps = (texte ?? "").replace(/\s+/g, " ").trim().slice(0, LONGUEUR_MAX_ANNONCE);
  if (!corps) return null;
  const prenom = (auteur ?? "").trim().split(/\s+/)[0] ?? "";
  return { categorie: "annonce", titre: prenom ? `Annonce de ${prenom}` : "Annonce à l'équipe", corps, lien: "/dashboard", typeLogement: null };
}

// Heure compacte d'une notification dans la cloche : « 16:12 » aujourd'hui, « hier 23:59 », « 16/12 » avant.
export function quandNotif(iso: string, maintenant: Date = new Date()): string {
  const fuseau = "Africa/Casablanca";
  const jour = (d: Date) => new Intl.DateTimeFormat("fr-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const d = new Date(iso);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, hour: "2-digit", minute: "2-digit" }).format(d);
  if (jour(d) === jour(maintenant)) return heure;
  if (jour(d) === jour(new Date(maintenant.getTime() - 86_400_000))) return `hier ${heure}`;
  return new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, day: "2-digit", month: "2-digit" }).format(d);
}
