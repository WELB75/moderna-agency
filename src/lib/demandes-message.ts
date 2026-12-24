// Message prêt à copier-coller pour la cuisinière ou le coursier, à partir d'une demande de
// l'espace voyageur (Kamel, 2026-12-05 : « que Mohamed puisse copier-coller, ou même une
// traduction en dialecte marocain, et envoyer lui-même sur WhatsApp à la cuisinière ou à
// Brahim »). Français ici ; la darija est produite par l'IA (actions/demandes-message.ts).
// Fichier sans import, testable.

export type DemandePourMessage = {
  serviceKey: string;
  serviceLabel: string;
  jour: string; // AAAA-MM-JJ
  heure: string; // HH:MM ou "flexible"
  nbPersonnes: number;
  note: string | null;
};

export type ResaPourMessage = { guestName: string; villaNom: string | null; villaNumero: string | null; checkIn: string; checkOut: string };

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function jourLong(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}

function heureTexte(h: string): string {
  return h === "flexible" ? "heure à convenir" : `${h.replace(":", "h")}`;
}

// Découpe la note composée par l'espace voyageur ("Courses : … | Petit-déjeuner : … | Boissons : …").
export function partiesNote(note: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (note ?? "").split(" | ")) {
    const i = part.indexOf(" : ");
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 3).trim();
  }
  return out;
}

export function estCuisiniere(serviceKey: string): boolean {
  return serviceKey.startsWith("cuisiniere-") || serviceKey.startsWith("formule-");
}

export function coursesParCoursier(note: string | null): boolean {
  return /coursier/i.test(partiesNote(note).courses ?? "");
}

// Message pour la cuisinière (ou l'équipe) : où, quand, pour combien, quoi.
export function messageCuisiniere(d: DemandePourMessage, r: ResaPourMessage): string {
  const p = partiesNote(d.note);
  const villa = r.villaNom ? `${r.villaNom}${r.villaNumero ? ` (villa n°${r.villaNumero})` : ""}` : "la villa";
  const lignes: string[] = [`Bonjour, ${villa} — ${jourLong(d.jour)} à ${heureTexte(d.heure)}, pour ${d.nbPersonnes} personne${d.nbPersonnes > 1 ? "s" : ""} (${r.guestName}).`];
  if (p["petit-déjeuner"]) lignes.push(`Petit-déjeuner : ${p["petit-déjeuner"]}.`);
  if (p["déjeuner"]) lignes.push(`Déjeuner : ${p["déjeuner"]}.`);
  if (!p["petit-déjeuner"] && !p["déjeuner"]) lignes.push(`${d.serviceLabel}.`);
  if (p["boissons"]) lignes.push(`Boissons : ${p["boissons"]}.`);
  if (p["courses"]) lignes.push(`Courses : ${p["courses"].replace(/ \(courses \+ livraison à leur charge\)/, "")}.`);
  if (p["précision"]) lignes.push(`Précision du client : ${p["précision"]}.`);
  lignes.push("Merci de confirmer.");
  return lignes.join("\n");
}

// Message pour Brahim (coursier) : la liste à acheter, où et pour quand.
export function messageCoursier(d: DemandePourMessage, r: ResaPourMessage): string {
  const p = partiesNote(d.note);
  const villa = r.villaNom ? `${r.villaNom}${r.villaNumero ? ` (villa n°${r.villaNumero})` : ""}` : "la villa";
  const lignes: string[] = [`Bonjour Brahim, courses à livrer à ${villa} avant ${jourLong(d.jour)}${d.heure === "flexible" ? "" : ` ${heureTexte(d.heure)}`}, pour ${d.nbPersonnes} personne${d.nbPersonnes > 1 ? "s" : ""}.`];
  if (p["petit-déjeuner"]) lignes.push(`Pour le petit-déjeuner : ${p["petit-déjeuner"]}.`);
  if (p["déjeuner"]) lignes.push(`Pour le déjeuner : ${p["déjeuner"]}.`);
  if (p["boissons"]) lignes.push(`Boissons : ${p["boissons"]}.`);
  if (p["précision"]) lignes.push(`Précision : ${p["précision"]}.`);
  lignes.push(/petit-déjeuner offert/i.test(p["courses"] ?? "") ? "Petit-déjeuner offert : courses et essence payées par Moderna Agency, rien à demander au client ni au propriétaire. Merci de confirmer." : /comprises/i.test(p["courses"] ?? "") ? "Courses du petit-déjeuner comprises dans la formule : réglées par l'agence. Merci de confirmer." : "Le client règle les courses et la livraison. Merci de confirmer.");
  return lignes.join("\n");
}
