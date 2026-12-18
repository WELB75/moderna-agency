import { normaliseCanal, type CanalKey } from "./canal.ts";

// Onglet « Data » (Kamel, 2026-12-18 : « un onglet data pour avoir toutes les infos des clients
// depuis le début, bien classé : villas ou appart, numéro de tel, email, pays, tout ce qui est
// intéressant »). Une ligne = un client, reconstitué à partir de toutes ses réservations :
// - deux réservations sont le même client si elles partagent le numéro (9 derniers chiffres) ou
//   l'e-mail ; à défaut des deux, le nom exact ;
// - l'e-mail n'est gardé que s'il est réel : les adresses relais des plateformes
//   (…@guest.booking.com, …@guest.airbnb.com) ne servent à rien pour recontacter quelqu'un ;
// - le pays vient de la plateforme (Booking / Airbnb via Beds24) quand elle le donne, sinon de
//   l'indicatif du numéro (« d'après le numéro ») — jamais des fiches de police, remplies pour la
//   gendarmerie et pas pour le fichier clients.
// Fonctions pures (aucun accès base), testées dans data-clients.test.ts.

export type SejourData = {
  reservationId: string;
  guestName: string;
  // Coordonnées de la réservation, et celles que le voyageur a lui-même données dans son espace.
  telephone: string | null;
  email: string | null;
  whatsappVoyageur: string | null;
  emailVoyageur: string | null;
  checkIn: string; // ISO
  checkOut: string; // ISO
  voyageurs: number | null;
  canal: string | null;
  logement: string | null;
  typeLogement: "villa" | "appartement" | null;
  paysPlateforme: string | null;
  langue: string | null;
  loyer: number | null;
  devise: string | null;
};

export type OriginePays = "plateforme" | "numero";
export type StatutClient = "sur-place" | "a-venir" | "ancien";
export type TypeData = "villa" | "appartement";

export type ClientData = {
  id: string; // réservation la plus récente : sert de lien vers la fiche
  nom: string;
  telephone: string | null;
  email: string | null;
  pays: string | null; // nom français, « Inconnu » absent
  paysCode: string | null; // ISO alpha-2 quand il est reconnu
  paysOrigine: OriginePays | null;
  langue: string | null;
  types: TypeData[]; // celui du séjour le plus récent en premier
  logements: string[];
  canaux: CanalKey[];
  nbSejours: number;
  nbNuits: number;
  voyageursMax: number | null;
  premierSejour: string; // ISO (arrivée)
  dernierSejour: string; // ISO (arrivée du séjour le plus récent, à venir compris)
  annees: number[];
  statut: StatutClient;
  totalEur: number;
  totalMad: number;
};

// ---------------------------------------------------------------------------------------------
// Coordonnées

const RELAIS_PLATEFORME = /@(guest\.booking\.com|guest\.airbnb\.com|reply\.airbnb\.com|m\.expediapartnercentral\.com|messages\.homeaway\.com|guest\.vrbo\.com)$/i;

export function emailReel(email: string | null | undefined): string | null {
  const e = (email ?? "").trim().toLowerCase();
  if (!e || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || RELAIS_PLATEFORME.test(e)) return null;
  return e;
}

// Clé de rapprochement d'un numéro : ses 9 derniers chiffres (« 0612345678 », « +33612345678 »
// et « 0033 6 12 34 56 78 » sont le même numéro), comme phonesMatch dans lib/phone.ts.
// Un numéro bouche-trou (« 0600000000 », « 123456789 ») ne compte pas : il relierait entre eux des
// clients qui n'ont rien à voir.
export function cleTelephone(tel: string | null | undefined): string | null {
  const chiffres = (tel ?? "").replace(/\D/g, "");
  if (chiffres.length < 9) return null;
  const cle = chiffres.slice(-9);
  if (new Set(cle).size <= 2 || "0123456789876543210".includes(cle)) return null;
  return cle;
}

export function telephoneReel(tel: string | null | undefined): string | null {
  const t = (tel ?? "").trim();
  if (!t) return null;
  return t.startsWith("@") || cleTelephone(t) ? t : null;
}

function cleNom(nom: string): string {
  return nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// ---------------------------------------------------------------------------------------------
// Pays

// Indicatif téléphonique → pays (ISO alpha-2). Le plus long indicatif reconnu gagne.
const INDICATIFS: Record<string, string> = {
  "1": "US", "7": "RU", "20": "EG", "27": "ZA", "30": "GR", "31": "NL", "32": "BE", "33": "FR", "34": "ES", "36": "HU", "39": "IT",
  "40": "RO", "41": "CH", "43": "AT", "44": "GB", "45": "DK", "46": "SE", "47": "NO", "48": "PL", "49": "DE", "52": "MX", "54": "AR",
  "55": "BR", "56": "CL", "57": "CO", "60": "MY", "61": "AU", "62": "ID", "63": "PH", "64": "NZ", "65": "SG", "66": "TH", "81": "JP",
  "82": "KR", "84": "VN", "86": "CN", "90": "TR", "91": "IN", "92": "PK", "93": "AF", "94": "LK", "98": "IR",
  "211": "SS", "212": "MA", "213": "DZ", "216": "TN", "218": "LY", "220": "GM", "221": "SN", "222": "MR", "223": "ML", "224": "GN",
  "225": "CI", "226": "BF", "227": "NE", "228": "TG", "229": "BJ", "230": "MU", "233": "GH", "234": "NG", "237": "CM", "241": "GA",
  "242": "CG", "243": "CD", "249": "SD", "250": "RW", "251": "ET", "254": "KE", "255": "TZ", "261": "MG", "262": "RE", "269": "KM",
  "351": "PT", "352": "LU", "353": "IE", "354": "IS", "356": "MT", "357": "CY", "358": "FI", "359": "BG", "370": "LT", "371": "LV",
  "372": "EE", "377": "MC", "380": "UA", "381": "RS", "385": "HR", "386": "SI", "420": "CZ", "421": "SK", "590": "GP", "594": "GF",
  "596": "MQ", "852": "HK", "880": "BD", "886": "TW", "961": "LB", "962": "JO", "963": "SY", "964": "IQ", "965": "KW", "966": "SA",
  "968": "OM", "970": "PS", "971": "AE", "972": "IL", "973": "BH", "974": "QA", "994": "AZ", "995": "GE",
};

const NOMS_PAYS = new Intl.DisplayNames(["fr"], { type: "region" });
const NOMS_PAYS_EN = new Intl.DisplayNames(["en"], { type: "region" });

export function nomPays(code: string): string {
  // L'indicatif +1 couvre les deux pays : on ne tranche pas.
  if (code === "US-CA") return "États-Unis / Canada";
  try {
    return NOMS_PAYS.of(code) ?? code;
  } catch {
    return code;
  }
}

// Nom de pays (français ou anglais) → code, pour les plateformes qui écrivent « France » en toutes lettres.
const CODE_PAR_NOM = new Map<string, string>();
for (const code of new Set(Object.values(INDICATIFS))) {
  for (const noms of [NOMS_PAYS, NOMS_PAYS_EN]) {
    const nom = noms.of(code);
    if (nom) CODE_PAR_NOM.set(cleNom(nom), code);
  }
}

// Pays écrit par la plateforme : « fr », « FR », « France » → { code: "FR", nom: "France" }.
export function paysDepuisPlateforme(valeur: string | null | undefined): { code: string | null; nom: string } | null {
  const v = (valeur ?? "").trim();
  if (!v || /^(xx|zz|unknown|n\/a|-)$/i.test(v)) return null;
  if (/^[a-z]{2}$/i.test(v)) {
    const code = v.toUpperCase() === "UK" ? "GB" : v.toUpperCase();
    const nom = nomPays(code);
    return nom === code ? null : { code, nom };
  }
  const code = CODE_PAR_NOM.get(cleNom(v));
  return code ? { code, nom: nomPays(code) } : { code: null, nom: v.charAt(0).toUpperCase() + v.slice(1) };
}

// Pays déduit de l'indicatif — seulement pour un numéro écrit à l'international (+33…, 0033…, ou
// plus de 10 chiffres sans 0 devant). Un « 06 12 34 56 78 » peut être marocain ou français : rien.
export function paysDepuisTelephone(tel: string | null | undefined): { code: string; nom: string } | null {
  const brut = (tel ?? "").trim();
  if (!brut || brut.startsWith("@")) return null;
  let chiffres = brut.replace(/\D/g, "");
  if (brut.startsWith("+")) {
    // déjà international
  } else if (chiffres.startsWith("00")) {
    chiffres = chiffres.slice(2);
  } else if (chiffres.startsWith("0") || chiffres.length <= 10) {
    return null;
  }
  if (chiffres.length < 8) return null;
  for (const longueur of [3, 2, 1]) {
    const code = INDICATIFS[chiffres.slice(0, longueur)];
    if (code) return code === "US" ? { code: "US-CA", nom: nomPays("US-CA") } : { code, nom: nomPays(code) };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Regroupement des séjours en clients

function nuits(s: SejourData): number {
  const n = Math.round((Date.parse(s.checkOut.slice(0, 10)) - Date.parse(s.checkIn.slice(0, 10))) / 86_400_000);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function deviseEstMad(devise: string | null): boolean {
  const d = (devise ?? "EUR").trim().toUpperCase();
  return d === "MAD" || d === "DH" || d === "DHS";
}

export function regrouperClients(sejours: SejourData[], maintenant: Date = new Date()): ClientData[] {
  // Union-find : un séjour rejoint le groupe de toute clé (numéro, e-mail, nom seul) déjà vue.
  const parent = new Map<number, number>();
  const racine = (i: number): number => {
    let r = i;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(i, r);
    return r;
  };
  const parCle = new Map<string, number>();
  sejours.forEach((s, i) => {
    parent.set(i, i);
    const tel = cleTelephone(s.whatsappVoyageur) ?? cleTelephone(s.telephone);
    const telResa = cleTelephone(s.telephone);
    const cles = [tel ? `t:${tel}` : null, telResa ? `t:${telResa}` : null, ...[emailReel(s.emailVoyageur), emailReel(s.email)].map((e) => (e ? `e:${e}` : null))].filter((c): c is string => c !== null);
    // Sans numéro ni e-mail : le nom exact, faute de mieux.
    if (cles.length === 0) cles.push(`n:${cleNom(s.guestName)}`);
    for (const cle of cles) {
      const deja = parCle.get(cle);
      if (deja === undefined) parCle.set(cle, i);
      else parent.set(racine(i), racine(deja));
    }
  });

  const groupes = new Map<number, SejourData[]>();
  sejours.forEach((s, i) => {
    const r = racine(i);
    groupes.set(r, [...(groupes.get(r) ?? []), s]);
  });

  const t = maintenant.getTime();
  const clients: ClientData[] = [];
  for (const groupe of groupes.values()) {
    // Du plus récent au plus ancien : les coordonnées les plus fraîches priment.
    const recents = [...groupe].sort((a, b) => b.checkIn.localeCompare(a.checkIn));
    const premier = <T,>(f: (s: SejourData) => T | null | undefined): T | null => {
      for (const s of recents) {
        const v = f(s);
        if (v !== null && v !== undefined && v !== "") return v;
      }
      return null;
    };
    const telephone = premier((s) => telephoneReel(s.whatsappVoyageur) ?? telephoneReel(s.telephone));
    const email = premier((s) => emailReel(s.emailVoyageur) ?? emailReel(s.email));
    const plateforme = premier((s) => paysDepuisPlateforme(s.paysPlateforme));
    const parNumero = plateforme ? null : premier((s) => paysDepuisTelephone(s.whatsappVoyageur) ?? paysDepuisTelephone(s.telephone));
    const pays = plateforme ?? parNumero;
    const voyageurs = recents.map((s) => s.voyageurs).filter((n): n is number => typeof n === "number" && n > 0);
    const enCours = recents.some((s) => Date.parse(s.checkIn) <= t && Date.parse(s.checkOut) > t);
    const aVenir = recents.some((s) => Date.parse(s.checkIn) > t);
    const somme = (mad: boolean) => Math.round(recents.filter((s) => deviseEstMad(s.devise) === mad).reduce((a, s) => a + (s.loyer ?? 0), 0));
    clients.push({
      id: recents[0].reservationId,
      nom: recents[0].guestName.trim(),
      telephone,
      email,
      pays: pays?.nom ?? null,
      paysCode: pays?.code ?? null,
      paysOrigine: plateforme ? "plateforme" : parNumero ? "numero" : null,
      langue: premier((s) => s.langue?.trim().toLowerCase()),
      types: [...new Set(recents.map((s) => s.typeLogement).filter((x): x is TypeData => x !== null))],
      logements: [...new Set(recents.map((s) => s.logement).filter((x): x is string => Boolean(x)))],
      canaux: [...new Set(recents.map((s) => normaliseCanal(s.canal)))],
      nbSejours: recents.length,
      nbNuits: recents.reduce((a, s) => a + nuits(s), 0),
      voyageursMax: voyageurs.length ? Math.max(...voyageurs) : null,
      premierSejour: recents[recents.length - 1].checkIn,
      dernierSejour: recents[0].checkIn,
      annees: [...new Set(recents.map((s) => Number(s.checkIn.slice(0, 4))))].sort((a, b) => b - a),
      statut: enCours ? "sur-place" : aVenir ? "a-venir" : "ancien",
      totalEur: somme(false),
      totalMad: somme(true),
    });
  }
  return clients.sort((a, b) => b.dernierSejour.localeCompare(a.dernierSejour));
}

// ---------------------------------------------------------------------------------------------
// Filtres, tri, synthèse

export type TriData = "recent" | "sejours" | "nom";

export type FiltresData = {
  type: TypeData | null;
  canal: CanalKey | null;
  pays: string | null; // nom du pays, ou « inconnu »
  annee: number | null;
  contact: "email" | "telephone" | "sans-telephone" | null;
  fideles: boolean;
  q: string;
  tri: TriData;
};

const CANAUX_FILTRE: CanalKey[] = ["airbnb", "booking", "direct", "autre"];

export function lireFiltres(p: Record<string, string | string[] | undefined>): FiltresData {
  const v = (k: string) => (Array.isArray(p[k]) ? p[k]![0] : p[k])?.toString().trim() ?? "";
  const annee = Number(v("annee"));
  return {
    type: v("type") === "villa" || v("type") === "appartement" ? (v("type") as TypeData) : null,
    canal: CANAUX_FILTRE.includes(v("canal") as CanalKey) ? (v("canal") as CanalKey) : null,
    pays: v("pays") || null,
    annee: Number.isInteger(annee) && annee > 2000 && annee < 2100 ? annee : null,
    contact: v("contact") === "email" || v("contact") === "telephone" || v("contact") === "sans-telephone" ? (v("contact") as FiltresData["contact"]) : null,
    fideles: v("fideles") === "1",
    q: v("q").slice(0, 80),
    tri: v("tri") === "sejours" || v("tri") === "nom" ? (v("tri") as TriData) : "recent",
  };
}

// Adresse de la page (ou de l'export) pour ces filtres ; les valeurs par défaut ne s'écrivent pas.
export function lienData(f: Partial<FiltresData> & { page?: number }, base = "/data"): string {
  const s = new URLSearchParams();
  if (f.type) s.set("type", f.type);
  if (f.canal) s.set("canal", f.canal);
  if (f.pays) s.set("pays", f.pays);
  if (f.annee) s.set("annee", String(f.annee));
  if (f.contact) s.set("contact", f.contact);
  if (f.fideles) s.set("fideles", "1");
  if (f.q) s.set("q", f.q);
  if (f.tri && f.tri !== "recent") s.set("tri", f.tri);
  if (f.page && f.page > 1) s.set("page", String(f.page));
  const qs = s.toString();
  return qs ? `${base}?${qs}` : base;
}

export const PAYS_INCONNU = "inconnu";

export function filtrerClients(clients: ClientData[], f: FiltresData): ClientData[] {
  const q = cleNom(f.q);
  const qChiffres = f.q.replace(/\D/g, "");
  const filtres = clients.filter((c) => {
    if (f.type && !c.types.includes(f.type)) return false;
    if (f.canal && !c.canaux.includes(f.canal)) return false;
    if (f.pays && (f.pays === PAYS_INCONNU ? c.pays !== null : c.pays !== f.pays)) return false;
    if (f.annee && !c.annees.includes(f.annee)) return false;
    if (f.contact === "email" && !c.email) return false;
    if (f.contact === "telephone" && !c.telephone) return false;
    if (f.contact === "sans-telephone" && c.telephone) return false;
    if (f.fideles && c.nbSejours < 2) return false;
    if (q || qChiffres) {
      const texte = cleNom(`${c.nom} ${c.email ?? ""} ${c.pays ?? ""} ${c.logements.join(" ")}`);
      const numero = (c.telephone ?? "").replace(/\D/g, "");
      const parTexte = q.length > 0 && texte.includes(q);
      const parNumero = qChiffres.length >= 4 && numero.includes(qChiffres.replace(/^0+/, ""));
      if (!parTexte && !parNumero) return false;
    }
    return true;
  });
  if (f.tri === "nom") return [...filtres].sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  if (f.tri === "sejours") return [...filtres].sort((a, b) => b.nbSejours - a.nbSejours || b.nbNuits - a.nbNuits || b.dernierSejour.localeCompare(a.dernierSejour));
  return filtres;
}

export type SyntheseData = {
  clients: number;
  sejours: number;
  nuits: number;
  avecTelephone: number;
  avecEmail: number;
  fideles: number;
  villas: number;
  appartements: number;
  pays: { nom: string; clients: number }[]; // du plus représenté au moins représenté
  paysInconnu: number;
  canaux: { canal: CanalKey; clients: number }[];
  annees: number[];
};

export function synthese(clients: ClientData[]): SyntheseData {
  const pays = new Map<string, number>();
  const canaux = new Map<CanalKey, number>();
  const annees = new Set<number>();
  for (const c of clients) {
    if (c.pays) pays.set(c.pays, (pays.get(c.pays) ?? 0) + 1);
    for (const k of c.canaux) canaux.set(k, (canaux.get(k) ?? 0) + 1);
    for (const a of c.annees) annees.add(a);
  }
  return {
    clients: clients.length,
    sejours: clients.reduce((a, c) => a + c.nbSejours, 0),
    nuits: clients.reduce((a, c) => a + c.nbNuits, 0),
    avecTelephone: clients.filter((c) => c.telephone).length,
    avecEmail: clients.filter((c) => c.email).length,
    fideles: clients.filter((c) => c.nbSejours >= 2).length,
    villas: clients.filter((c) => c.types.includes("villa")).length,
    appartements: clients.filter((c) => c.types.includes("appartement")).length,
    pays: [...pays.entries()].map(([nom, n]) => ({ nom, clients: n })).sort((a, b) => b.clients - a.clients || a.nom.localeCompare(b.nom, "fr")),
    paysInconnu: clients.filter((c) => !c.pays).length,
    canaux: CANAUX_FILTRE.map((canal) => ({ canal, clients: canaux.get(canal) ?? 0 })).filter((x) => x.clients > 0),
    annees: [...annees].sort((a, b) => b - a),
  };
}

// ---------------------------------------------------------------------------------------------
// Export Excel (CSV, point-virgule, comme le rapport de comptabilité)

const LIBELLE_CANAL: Record<CanalKey, string> = { airbnb: "Airbnb", booking: "Booking.com", direct: "En direct", autre: "Autre", bloque: "Blocage" };
const LIBELLE_STATUT: Record<StatutClient, string> = { "sur-place": "Sur place", "a-venir": "À venir", ancien: "Ancien client" };

function cellule(v: string | number | null): string {
  let t = v === null ? "" : String(v);
  // Un nom ou une note qui commence par = + - @ serait lu comme une formule par Excel.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

// Numéro tel qu'un outil d'envoi (Brevo, WhatsApp) l'attend : « +33612345678 », sans espaces. Que
// des chiffres et un « + » : rien qu'Excel puisse exécuter, donc pas d'apostrophe devant.
function telephoneCsv(tel: string | null): string {
  const t = (tel ?? "").trim();
  if (!t) return "";
  if (t.startsWith("@")) return cellule(t);
  const chiffres = t.replace(/\D/g, "");
  return t.startsWith("+") ? `+${chiffres}` : chiffres.startsWith("00") ? `+${chiffres.slice(2)}` : chiffres;
}

export function clientsEnCsv(clients: ClientData[]): string {
  const entetes = ["Nom", "Téléphone / WhatsApp", "E-mail", "Pays", "Origine du pays", "Langue", "Villa ou appartement", "Logements", "Canaux", "Séjours", "Nuits", "Voyageurs (max)", "Premier séjour", "Dernier séjour", "Statut", "Loyers (EUR)", "Loyers (MAD)"];
  const lignes = clients.map((c) => [
    c.nom,
    { brut: telephoneCsv(c.telephone) },
    c.email,
    c.pays,
    c.paysOrigine === "plateforme" ? "Plateforme" : c.paysOrigine === "numero" ? "Indicatif du numéro" : "",
    c.langue,
    c.types.map((t) => (t === "villa" ? "Villa" : "Appartement")).join(" + "),
    c.logements.join(", "),
    c.canaux.map((k) => LIBELLE_CANAL[k]).join(", "),
    c.nbSejours,
    c.nbNuits,
    c.voyageursMax,
    c.premierSejour.slice(0, 10),
    c.dernierSejour.slice(0, 10),
    LIBELLE_STATUT[c.statut],
    c.totalEur || "",
    c.totalMad || "",
  ]);
  // BOM : Excel lit alors les accents en UTF-8.
  return "\ufeff" + [entetes, ...lignes].map((l) => l.map((v) => (v !== null && typeof v === "object" ? v.brut : cellule(v))).join(";")).join("\r\n") + "\r\n";
}
