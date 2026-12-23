// Pays et indicatifs téléphoniques du formulaire de demande (espace hébergements public).
// Les premiers de la liste sont les pays d'où viennent le plus souvent les voyageurs de l'agence.

export type Pays = { iso: string; nom: string; indicatif: string };

const FREQUENTS = "FR|France|33;MA|Maroc|212;BE|Belgique|32;CH|Suisse|41;GB|Royaume-Uni|44;ES|Espagne|34;NL|Pays-Bas|31;DE|Allemagne|49;IT|Italie|39;US|États-Unis|1;CA|Canada|1;AE|Émirats arabes unis|971";

const AUTRES =
  "ZA|Afrique du Sud|27;AL|Albanie|355;DZ|Algérie|213;AD|Andorre|376;AO|Angola|244;SA|Arabie saoudite|966;AR|Argentine|54;AM|Arménie|374;AU|Australie|61;AT|Autriche|43;AZ|Azerbaïdjan|994;BH|Bahreïn|973;BD|Bangladesh|880;BY|Biélorussie|375;BJ|Bénin|229;BO|Bolivie|591;BA|Bosnie-Herzégovine|387;BR|Brésil|55;BG|Bulgarie|359;BF|Burkina Faso|226;KH|Cambodge|855;CM|Cameroun|237;CV|Cap-Vert|238;CL|Chili|56;CN|Chine|86;CY|Chypre|357;CO|Colombie|57;KM|Comores|269;CG|Congo|242;CD|Congo (RDC)|243;KR|Corée du Sud|82;CR|Costa Rica|506;CI|Côte d'Ivoire|225;HR|Croatie|385;DK|Danemark|45;DJ|Djibouti|253;EG|Égypte|20;EC|Équateur|593;EE|Estonie|372;ET|Éthiopie|251;FI|Finlande|358;GA|Gabon|241;GM|Gambie|220;GE|Géorgie|995;GH|Ghana|233;GI|Gibraltar|350;GR|Grèce|30;GP|Guadeloupe|590;GN|Guinée|224;GF|Guyane|594;HK|Hong Kong|852;HU|Hongrie|36;IN|Inde|91;ID|Indonésie|62;IQ|Irak|964;IE|Irlande|353;IS|Islande|354;IL|Israël|972;JP|Japon|81;JO|Jordanie|962;KZ|Kazakhstan|7;KE|Kenya|254;KW|Koweït|965;RE|La Réunion|262;LV|Lettonie|371;LB|Liban|961;LY|Libye|218;LI|Liechtenstein|423;LT|Lituanie|370;LU|Luxembourg|352;MK|Macédoine du Nord|389;MG|Madagascar|261;MY|Malaisie|60;ML|Mali|223;MT|Malte|356;MQ|Martinique|596;MU|Maurice|230;MR|Mauritanie|222;YT|Mayotte|262;MX|Mexique|52;MD|Moldavie|373;MC|Monaco|377;ME|Monténégro|382;NE|Niger|227;NG|Nigeria|234;NO|Norvège|47;NC|Nouvelle-Calédonie|687;NZ|Nouvelle-Zélande|64;OM|Oman|968;PK|Pakistan|92;PS|Palestine|970;PA|Panama|507;PE|Pérou|51;PH|Philippines|63;PL|Pologne|48;PF|Polynésie française|689;PT|Portugal|351;QA|Qatar|974;CZ|République tchèque|420;RO|Roumanie|40;RU|Russie|7;RW|Rwanda|250;SN|Sénégal|221;RS|Serbie|381;SG|Singapour|65;SK|Slovaquie|421;SI|Slovénie|386;SE|Suède|46;TW|Taïwan|886;TZ|Tanzanie|255;TD|Tchad|235;TH|Thaïlande|66;TG|Togo|228;TN|Tunisie|216;TR|Turquie|90;UA|Ukraine|380;UY|Uruguay|598;VE|Venezuela|58;VN|Viêt Nam|84";

const lire = (s: string): Pays[] => s.split(";").map((e) => { const [iso, nom, indicatif] = e.split("|"); return { iso, nom, indicatif }; });

export const PAYS_FREQUENTS: Pays[] = lire(FREQUENTS);
export const PAYS_AUTRES: Pays[] = lire(AUTRES);
export const PAYS: Pays[] = [...PAYS_FREQUENTS, ...PAYS_AUTRES];

// Drapeau en emoji à partir du code ISO (lettres « indicateur régional »).
export function drapeau(iso: string): string {
  return iso.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65));
}

export function paysParIso(iso: string | null | undefined): Pays | undefined {
  const code = (iso ?? "").toUpperCase();
  return PAYS.find((p) => p.iso === code);
}

// Pays probable d'après la langue du téléphone (« fr-BE » → Belgique), sinon la France.
export function paysParLangue(langues: readonly string[]): Pays {
  for (const l of langues) {
    const region = l.split("-")[1];
    const p = paysParIso(region);
    if (p) return p;
  }
  return PAYS[0];
}

// Numéro complet : indicatif + numéro sans le 0 de tête ni les séparateurs. Un numéro déjà saisi
// avec son indicatif (« +44… » ou « 0044… ») est gardé tel quel.
export function numeroComplet(indicatif: string, saisie: string): string {
  const brut = saisie.trim();
  if (!brut) return "";
  if (brut.startsWith("+")) return `+${brut.replace(/\D/g, "")}`;
  if (brut.startsWith("00")) return `+${brut.slice(2).replace(/\D/g, "")}`;
  return `+${indicatif}${brut.replace(/\D/g, "").replace(/^0+/, "")}`;
}

// Un numéro international plausible : « + » suivi de 8 à 15 chiffres.
export function numeroValide(numero: string): boolean {
  return /^\+\d{8,15}$/.test(numero);
}
