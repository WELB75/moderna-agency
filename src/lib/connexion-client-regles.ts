// Espace d'accueil des futurs clients de l'app (vente de l'app à d'autres loueurs) : le client
// décrit ses annonces, l'équipe fait la liaison avec les plateformes en coulisses. Règles pures,
// testées dans connexion-client-regles.test.ts. Kamel, 2026-12-23 : le client ne doit jamais
// savoir que Beds24 est derrière, ni créer de compte chez eux : aucun texte ici ne le nomme.

export type Plateforme = "airbnb" | "booking" | "manuel";

export type EtapeAnnonce = "a_ajouter" | "attente_client" | "chez_nous" | "connectee";

export const ETAPES: { id: EtapeAnnonce; libelle: string; detail: string }[] = [
  { id: "a_ajouter", libelle: "Annonce reçue", detail: "Nous avons bien votre annonce." },
  { id: "attente_client", libelle: "À faire par vous", detail: "Une autorisation est nécessaire de votre côté." },
  { id: "chez_nous", libelle: "En cours chez nous", detail: "Notre équipe termine la liaison." },
  { id: "connectee", libelle: "Connectée", detail: "Votre calendrier est synchronisé." },
];

export function rangEtape(e: EtapeAnnonce): number {
  return ETAPES.findIndex((x) => x.id === e);
}

export function etapeValide(v: unknown): v is EtapeAnnonce {
  return ETAPES.some((e) => e.id === v);
}

export type AnnonceLue = { ok: true; plateforme: Plateforme; url: string | null; reference: string | null } | { ok: false; raison: "vide" | "inconnue" };

// Reconnaît un lien Airbnb ou Booking.com, sans jamais ouvrir la page : on ne garde que l'adresse
// et un identifiant. Un lien d'une autre origine est refusé (pas de redirection, pas de requête).
export function lireAnnonce(saisie: string): AnnonceLue {
  const brut = String(saisie ?? "").trim();
  if (!brut) return { ok: false, raison: "vide" };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(brut) ? brut : `https://${brut}`);
  } catch {
    return { ok: false, raison: "inconnue" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, raison: "inconnue" };
  const h = u.hostname.toLowerCase().replace(/^www\./, "");
  if (/(^|\.)airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)) {
    const m = u.pathname.match(/\/rooms\/(?:plus\/)?(\d{5,})/);
    if (!m) return { ok: false, raison: "inconnue" };
    return { ok: true, plateforme: "airbnb", url: `https://www.airbnb.com/rooms/${m[1]}`, reference: m[1] };
  }
  if (/(^|\.)booking\.com$/.test(h)) {
    const m = u.pathname.match(/\/hotel\/[a-z]{2}\/([a-z0-9-]+)/i);
    if (!m) return { ok: false, raison: "inconnue" };
    return { ok: true, plateforme: "booking", url: `https://www.booking.com${u.pathname.replace(/\.[a-z-]+\.html$/i, ".html")}`, reference: m[1] };
  }
  return { ok: false, raison: "inconnue" };
}

export type ClientSaisi = { nom: string; societe: string; email: string; telephone: string };

export function verifierClient(d: Partial<Record<keyof ClientSaisi, unknown>>): { ok: true; valeur: ClientSaisi } | { ok: false; champ: keyof ClientSaisi } {
  const nom = String(d.nom ?? "").trim().slice(0, 120);
  const societe = String(d.societe ?? "").trim().slice(0, 120);
  const email = String(d.email ?? "").trim().toLowerCase().slice(0, 200);
  const telephone = String(d.telephone ?? "").trim().slice(0, 40);
  if (nom.length < 2) return { ok: false, champ: "nom" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, champ: "email" };
  if (telephone.replace(/\D/g, "").length < 8) return { ok: false, champ: "telephone" };
  return { ok: true, valeur: { nom, societe, email, telephone } };
}

// Ce que le client doit faire, selon la plateforme et l'étape. Texte neutre : aucune marque tierce.
export function consigneClient(plateforme: Plateforme, etape: EtapeAnnonce): string {
  if (etape === "connectee") return "Rien à faire : tout est synchronisé.";
  if (etape === "chez_nous") return "Nous finalisons la liaison. Rien à faire de votre côté.";
  if (etape === "a_ajouter") return "Nous revenons vers vous pour la suite.";
  if (plateforme === "airbnb") return "Connectez-vous à votre compte Airbnb et autorisez la connexion quand nous vous envoyons le lien, ou réservez un appel de 10 minutes avec nous.";
  if (plateforme === "booking") return "Dans votre espace Booking.com, autorisez notre connexion et envoyez-nous le numéro de votre établissement. Nous vous guidons pas à pas.";
  return "Envoyez-nous les dates et tarifs de votre logement : nous le saisissons pour vous.";
}

export function avancement(annonces: { etape: EtapeAnnonce }[]): { total: number; connectees: number; pourcentage: number } {
  const total = annonces.length;
  const connectees = annonces.filter((a) => a.etape === "connectee").length;
  return { total, connectees, pourcentage: total === 0 ? 0 : Math.round((connectees / total) * 100) };
}
