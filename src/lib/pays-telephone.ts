// Pays et indicatifs pour la saisie du numéro WhatsApp du voyageur (Kamel, 2026-12-18 : « on tape
// France, ça met +33 »). Drapeau = émoji construit depuis le code ISO. Sans import : utilisable
// côté client.
export type PaysTel = { iso: string; fr: string; en: string; indicatif: string };

const L: [string, string, string, string][] = [
  ["FR", "France", "France", "33"], ["MA", "Maroc", "Morocco", "212"], ["BE", "Belgique", "Belgium", "32"], ["CH", "Suisse", "Switzerland", "41"],
  ["GB", "Royaume-Uni", "United Kingdom", "44"], ["ES", "Espagne", "Spain", "34"], ["DE", "Allemagne", "Germany", "49"], ["IT", "Italie", "Italy", "39"],
  ["NL", "Pays-Bas", "Netherlands", "31"], ["PT", "Portugal", "Portugal", "351"], ["LU", "Luxembourg", "Luxembourg", "352"], ["IE", "Irlande", "Ireland", "353"],
  ["US", "États-Unis", "United States", "1"], ["CA", "Canada", "Canada", "1"], ["DZ", "Algérie", "Algeria", "213"], ["TN", "Tunisie", "Tunisia", "216"],
  ["EG", "Égypte", "Egypt", "20"], ["SA", "Arabie saoudite", "Saudi Arabia", "966"], ["AE", "Émirats arabes unis", "United Arab Emirates", "971"], ["QA", "Qatar", "Qatar", "974"],
  ["KW", "Koweït", "Kuwait", "965"], ["BH", "Bahreïn", "Bahrain", "973"], ["OM", "Oman", "Oman", "968"], ["JO", "Jordanie", "Jordan", "962"],
  ["LB", "Liban", "Lebanon", "961"], ["TR", "Turquie", "Turkey", "90"], ["IL", "Israël", "Israel", "972"], ["SE", "Suède", "Sweden", "46"],
  ["NO", "Norvège", "Norway", "47"], ["DK", "Danemark", "Denmark", "45"], ["FI", "Finlande", "Finland", "358"], ["IS", "Islande", "Iceland", "354"],
  ["AT", "Autriche", "Austria", "43"], ["PL", "Pologne", "Poland", "48"], ["CZ", "Tchéquie", "Czechia", "420"], ["SK", "Slovaquie", "Slovakia", "421"],
  ["HU", "Hongrie", "Hungary", "36"], ["RO", "Roumanie", "Romania", "40"], ["BG", "Bulgarie", "Bulgaria", "359"], ["GR", "Grèce", "Greece", "30"],
  ["HR", "Croatie", "Croatia", "385"], ["SI", "Slovénie", "Slovenia", "386"], ["RS", "Serbie", "Serbia", "381"], ["UA", "Ukraine", "Ukraine", "380"],
  ["RU", "Russie", "Russia", "7"], ["EE", "Estonie", "Estonia", "372"], ["LV", "Lettonie", "Latvia", "371"], ["LT", "Lituanie", "Lithuania", "370"],
  ["MT", "Malte", "Malta", "356"], ["CY", "Chypre", "Cyprus", "357"], ["MC", "Monaco", "Monaco", "377"], ["AD", "Andorre", "Andorra", "376"],
  ["BR", "Brésil", "Brazil", "55"], ["AR", "Argentine", "Argentina", "54"], ["MX", "Mexique", "Mexico", "52"], ["CL", "Chili", "Chile", "56"],
  ["CO", "Colombie", "Colombia", "57"], ["PE", "Pérou", "Peru", "51"], ["AU", "Australie", "Australia", "61"], ["NZ", "Nouvelle-Zélande", "New Zealand", "64"],
  ["JP", "Japon", "Japan", "81"], ["KR", "Corée du Sud", "South Korea", "82"], ["CN", "Chine", "China", "86"], ["HK", "Hong Kong", "Hong Kong", "852"],
  ["SG", "Singapour", "Singapore", "65"], ["IN", "Inde", "India", "91"], ["PK", "Pakistan", "Pakistan", "92"], ["TH", "Thaïlande", "Thailand", "66"],
  ["MY", "Malaisie", "Malaysia", "60"], ["ID", "Indonésie", "Indonesia", "62"], ["PH", "Philippines", "Philippines", "63"], ["VN", "Viêt Nam", "Vietnam", "84"],
  ["ZA", "Afrique du Sud", "South Africa", "27"], ["SN", "Sénégal", "Senegal", "221"], ["CI", "Côte d'Ivoire", "Ivory Coast", "225"], ["CM", "Cameroun", "Cameroon", "237"],
  ["ML", "Mali", "Mali", "223"], ["MR", "Mauritanie", "Mauritania", "222"], ["NG", "Nigeria", "Nigeria", "234"], ["GH", "Ghana", "Ghana", "233"],
  ["KE", "Kenya", "Kenya", "254"], ["LY", "Libye", "Libya", "218"], ["IQ", "Irak", "Iraq", "964"], ["MU", "Maurice", "Mauritius", "230"],
  ["RE", "La Réunion", "Réunion", "262"], ["GP", "Guadeloupe", "Guadeloupe", "590"], ["MQ", "Martinique", "Martinique", "596"],
];

export const PAYS_TEL: PaysTel[] = L.map(([iso, fr, en, indicatif]) => ({ iso, fr, en, indicatif }));

export function drapeau(iso: string): string {
  return [...iso.toUpperCase()].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join("");
}

export function paysParIso(iso: string | null | undefined): PaysTel {
  return PAYS_TEL.find((p) => p.iso === (iso ?? "").toUpperCase()) ?? PAYS_TEL[0];
}

// Pays le plus probable d'après la langue du navigateur (« fr-FR » donne FR), sinon la France.
export function paysDuNavigateur(locale: string | null | undefined): PaysTel {
  const region = /[-_]([A-Za-z]{2})\b/.exec(locale ?? "")?.[1];
  return region ? PAYS_TEL.find((p) => p.iso === region.toUpperCase()) ?? PAYS_TEL[0] : PAYS_TEL[0];
}

function sansAccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Recherche par nom (français ou anglais) ou indicatif (« 33 », « +33 »).
export function chercherPays(requete: string): PaysTel[] {
  const q = sansAccent(requete.trim().replace(/^\+/, ""));
  if (!q) return PAYS_TEL;
  return PAYS_TEL.filter((p) => sansAccent(p.fr).includes(q) || sansAccent(p.en).includes(q) || p.indicatif.startsWith(q) || p.iso.toLowerCase() === q);
}

// Découpe un numéro international (« +33612345678 ») en pays + numéro national, par le plus long
// indicatif qui correspond. Les pays partageant un indicatif (+1, +7) tombent sur le premier.
export function decouperNumero(numero: string): { pays: PaysTel; national: string } | null {
  const n = numero.replace(/[^\d+]/g, "");
  if (!n.startsWith("+")) return null;
  const chiffres = n.slice(1);
  const candidats = PAYS_TEL.filter((p) => chiffres.startsWith(p.indicatif)).sort((a, b) => b.indicatif.length - a.indicatif.length);
  const pays = candidats[0];
  return pays ? { pays, national: chiffres.slice(pays.indicatif.length) } : null;
}

// Numéro final envoyé au serveur : « +33 » + numéro national sans le 0 initial.
export function numeroInternational(pays: PaysTel, saisie: string): string {
  const chiffres = saisie.replace(/\D/g, "").replace(/^0+/, "");
  return chiffres ? `+${pays.indicatif}${chiffres}` : "";
}
