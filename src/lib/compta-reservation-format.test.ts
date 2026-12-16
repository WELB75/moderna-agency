import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reparerSejourConverti,
  TARIFS_PAR_DEFAUT,
  basculerOption,
  deviseDesExtras,
  estExtra,
  optionIncluse,
  prixFormuleCuisine,
  prixOption,
  changerQuantite,
  ajouterLigneLibre,
  convertir,
  modifierLigneIndex,
  retirerLigneIndex,
  formuleCuisine,
  libelleCuisine,
  modifierLigne,
  formaterMontant,
  lireNombre,
  montantLigne,
  noteContientUnMontant,
  suggererLignes,
  totalFacture,
  totalParCategorie,
  ventiler,
  totauxParDevise,
  formaterTotaux,
  deviseDeLigne,
  type CoutSejour,
  type LigneFacture,
} from "./compta-reservation-format.ts";

// Devis type de la comptable : 360 x 7 nuits + 60 ménage + cuisinière 30 x 6 + piscine 20 x 7
// + ménage journalier 20 x 5 = 3 000 EUR.
const DEVIS: LigneFacture[] = [
  { categorie: "sejour", libelle: "Villa", quantite: 7, prixUnitaire: 360 },
  { categorie: "menage", libelle: "Ménage fin de séjour", quantite: 1, prixUnitaire: 60 },
  { categorie: "cuisine", libelle: "Cuisinière", quantite: 6, prixUnitaire: 30 },
  { categorie: "piscine", libelle: "Piscine chauffée", quantite: 7, prixUnitaire: 20 },
  { categorie: "menage_journalier", libelle: "Ménage journalier", quantite: 5, prixUnitaire: 20 },
];

test("le devis détaillé fait 3 000 EUR", () => {
  assert.equal(totalFacture(DEVIS), 3000);
  assert.equal(montantLigne(DEVIS[0]), 2520);
});

test("totaux par catégorie, dans l'ordre du devis", () => {
  assert.deepEqual(
    totalParCategorie(DEVIS).map((t) => [t.categorie, t.montant]),
    [
      ["sejour", 2520],
      ["menage", 60],
      ["cuisine", 180],
      ["piscine", 140],
      ["menage_journalier", 100],
    ]
  );
});

test("lireNombre accepte virgule, espaces et vide", () => {
  assert.equal(lireNombre("1 200,50"), 1200.5);
  assert.equal(lireNombre(""), 0);
  assert.equal(lireNombre("abc"), 0);
  assert.equal(lireNombre(12), 12);
});

test("suggestion : le loyer est coupé en séjour + ménage", () => {
  const l = suggererLignes({ loyerTotal: 2520 + 60, fraisMenage: 60, nuits: 7 });
  assert.equal(l.length, 2);
  assert.equal(totalFacture(l), 2580);
  assert.equal(l[1].categorie, "menage");
});

test("suggestion : sans loyer ou sans ménage", () => {
  assert.deepEqual(suggererLignes({ loyerTotal: null, fraisMenage: 60, nuits: 3 }), []);
  const l = suggererLignes({ loyerTotal: 900, fraisMenage: null, nuits: 3 });
  assert.equal(l.length, 1);
  assert.equal(l[0].prixUnitaire, 300);
});

test("conversion MAD <-> EUR", () => {
  assert.equal(convertir(220, "MAD", "EUR", 11), 20);
  assert.equal(convertir(20, "EUR", "MAD", 11), 220);
  assert.equal(convertir(20, "EUR", "EUR", 11), 20);
  assert.equal(convertir(200, "DH", "MAD", 11), 200);
});

test("ventilation : encaissé, reste, coûts, solde", () => {
  const couts: CoutSejour[] = [
    { cle: "a", categorie: "menage", libelle: "Ménage", montant: 18.18, montantOrigine: 200, deviseOrigine: "MAD", reel: false, detail: null },
    { cle: "b", categorie: "cuisine", libelle: "Cuisine", montant: 90.91, montantOrigine: 1000, deviseOrigine: "MAD", reel: true, detail: null },
  ];
  const v = ventiler({ devise: "EUR", loyerTotal: 3000, montantPaye: 762, lignes: DEVIS, couts });
  assert.equal(v.facture, 3000);
  assert.equal(v.reste, 2238);
  assert.equal(v.ecartFacture, 0);
  assert.equal(v.totalCouts, 109.09);
  assert.equal(v.solde, 652.91);
});

test("ventilation : sans lignes, le reste se calcule sur le loyer enregistré", () => {
  const v = ventiler({ devise: "EUR", loyerTotal: 2090, montantPaye: 2090, lignes: [], couts: [] });
  assert.equal(v.reste, 0);
  assert.equal(v.ecartFacture, 0);
});

test("ventilation : écart quand les lignes ne collent pas au loyer", () => {
  const v = ventiler({ devise: "EUR", loyerTotal: 2900, montantPaye: 0, lignes: DEVIS, couts: [] });
  assert.equal(v.ecartFacture, 100);
});

test("format des montants", () => {
  assert.equal(formaterMontant(3000, "EUR").replace(/\s| /g, ""), "3000€");
  assert.equal(formaterMontant(200, "MAD").replace(/\s| /g, ""), "200MAD");
});

test("détection des montants dans une note libre", () => {
  assert.equal(noteContientUnMontant("500/ nuit.\nFrais de ménage de fin de séjour: 200dh"), true);
  assert.equal(noteContientUnMontant("acompte de 762 € en virement"), true);
  assert.equal(noteContientUnMontant("Total : 1200"), true);
  assert.equal(noteContientUnMontant("Lit bébé, draps propres pour le canapé"), false);
  assert.equal(noteContientUnMontant("Arrivée tardive : vers 23h"), false);
  assert.equal(noteContientUnMontant("Il y a 4 adultes"), false);
});

test("cocher une option sans détail crée d'abord la ligne séjour", () => {
  const ctx = { nuits: 7, fraisMenage: null, loyerTotal: 2090, tarifs: TARIFS_PAR_DEFAUT };
  const l = basculerOption([], "cuisine", ctx);
  assert.equal(l.length, 2);
  assert.equal(l[0].categorie, "sejour");
  assert.equal(totalFacture([l[0]]), 2090);
  assert.equal(l[1].categorie, "cuisine");
  assert.equal(l[1].quantite, 7);
  assert.equal(totalFacture(l), 2090 + 210);
  const piscine = basculerOption([], "piscine", ctx);
  assert.equal(piscine[1].prixUnitaire, 30);
});

test("décocher retire la ligne, recocher la remet", () => {
  const ctx = { nuits: 3, fraisMenage: null, loyerTotal: 900, tarifs: TARIFS_PAR_DEFAUT };
  const a = basculerOption([], "piscine", ctx);
  const b = basculerOption(a, "piscine", ctx);
  assert.equal(b.some((x) => x.categorie === "piscine"), false);
  assert.equal(basculerOption(b, "piscine", ctx).some((x) => x.categorie === "piscine"), true);
});

test("le ménage reprend les frais de la réservation et n'est pas doublé", () => {
  const ctx = { nuits: 2, fraisMenage: 80, loyerTotal: 500, tarifs: TARIFS_PAR_DEFAUT };
  const l = basculerOption([], "menage", ctx);
  assert.equal(l.filter((x) => x.categorie === "menage").length, 1);
  assert.equal(l.find((x) => x.categorie === "menage")?.prixUnitaire, 80);
  assert.equal(totalFacture(l), 500);
});

test("quantité : jamais en dessous de 1", () => {
  const ctx = { nuits: 2, fraisMenage: null, loyerTotal: 400, tarifs: TARIFS_PAR_DEFAUT };
  const l = basculerOption([], "cuisine", ctx);
  assert.equal(changerQuantite(l, "cuisine", -5).find((x) => x.categorie === "cuisine")?.quantite, 1);
  assert.equal(changerQuantite(l, "cuisine", 1).find((x) => x.categorie === "cuisine")?.quantite, 3);
});

test("prix par logement : villa 80 EUR, appartement 20 EUR, pas de cuisinière ni piscine en appartement", () => {
  const villaR1 = { ...TARIFS_PAR_DEFAUT, menage: 80 };
  const appart = { menage: 20, cuisine: null, cuisinePetitDej: null, cuisineDejeuner: null, cuisineIncluse: false, piscine: null, menageJournalier: 20, menageJournalierIncluse: false };
  assert.equal(prixOption("menage", villaR1, null), 80);
  assert.equal(prixOption("menage", appart, null), 20);
  assert.equal(prixOption("cuisine", appart, null), null);
  assert.equal(prixOption("piscine", appart, null), null);
  assert.equal(prixOption("piscine", villaR1, null), 30);
  // Les frais de ménage réellement facturés sur la réservation priment sur le tarif du logement.
  assert.equal(prixOption("menage", villaR1, 40), 40);
  const ctx = { nuits: 3, fraisMenage: null, loyerTotal: 300, tarifs: appart };
  assert.deepEqual(basculerOption([], "cuisine", ctx), []);
});

test("cuisinière incluse dans le loyer : non proposée", () => {
  const incluse = { ...TARIFS_PAR_DEFAUT, cuisineIncluse: true };
  assert.equal(prixOption("cuisine", incluse, null), null);
});

test("Villa Sofya : la femme de ménage est incluse, pas la cuisinière", () => {
  const sofya = { ...TARIFS_PAR_DEFAUT, menage: 80, menageJournalierIncluse: true };
  assert.equal(optionIncluse("menage_journalier", sofya), true);
  assert.equal(optionIncluse("cuisine", sofya), false);
  assert.equal(prixOption("menage_journalier", sofya, null), null);
  assert.equal(prixOption("cuisine", sofya, null), 30);
});

test("modifierLigne : jours, prix et libellé d'une seule catégorie", () => {
  const lignes: LigneFacture[] = [
    { categorie: "sejour", libelle: "Séjour", quantite: 5, prixUnitaire: 300 },
    { categorie: "piscine", libelle: "Piscine chauffée", quantite: 5, prixUnitaire: 30 },
  ];
  const apres = modifierLigne(lignes, "piscine", { quantite: 3, prixUnitaire: 25 });
  assert.equal(apres[0], lignes[0]);
  assert.equal(apres[1].quantite, 3);
  assert.equal(apres[1].prixUnitaire, 25);
  assert.equal(modifierLigne(lignes, "piscine", { quantite: 0 })[1].quantite, 1);
  assert.equal(modifierLigne(lignes, "piscine", { prixUnitaire: -4 })[1].prixUnitaire, 30);
});

test("formuleCuisine : reconnaît la formule dans le libellé", () => {
  assert.equal(formuleCuisine(libelleCuisine("Petit-déjeuner")), "Petit-déjeuner");
  assert.equal(formuleCuisine(libelleCuisine("Petit-déjeuner et déjeuner")), "Petit-déjeuner et déjeuner");
  assert.equal(formuleCuisine("Service cuisinière"), null);
  assert.equal(formuleCuisine("Petit déj + déjeuner"), "Petit-déjeuner et déjeuner");
  assert.equal(formuleCuisine(libelleCuisine("Déjeuner")), "Déjeuner");
});

test("ajouterLigneLibre : option libre ajoutée après la ligne séjour, saisie invalide refusée", () => {
  const ctx = { nuits: 2, fraisMenage: null, loyerTotal: 600 };
  const apres = ajouterLigneLibre([], { libelle: " Transfert aéroport ", quantite: 2, prixUnitaire: 40 }, ctx);
  assert.ok(apres);
  assert.equal(apres[0].categorie, "sejour");
  assert.deepEqual(apres[apres.length - 1], { categorie: "autre", libelle: "Transfert aéroport", quantite: 2, prixUnitaire: 40 });
  assert.equal(ajouterLigneLibre([], { libelle: "  ", quantite: 1, prixUnitaire: 5 }, ctx), null);
  assert.equal(ajouterLigneLibre([], { libelle: "x", quantite: 1, prixUnitaire: -1 }, ctx), null);
});

test("retirerLigneIndex et modifierLigneIndex agissent sur une seule ligne", () => {
  const lignes: LigneFacture[] = [
    { categorie: "autre", libelle: "A", quantite: 1, prixUnitaire: 10 },
    { categorie: "autre", libelle: "B", quantite: 1, prixUnitaire: 20 },
  ];
  assert.deepEqual(retirerLigneIndex(lignes, 0).map((l) => l.libelle), ["B"]);
  const m = modifierLigneIndex(lignes, 1, { quantite: 3 });
  assert.equal(m[0].quantite, 1);
  assert.equal(m[1].quantite, 3);
});

test("prixFormuleCuisine : 30 euros par jour, un repas ou les deux, rien si les repas sont inclus ou en appartement", () => {
  assert.equal(prixFormuleCuisine(TARIFS_PAR_DEFAUT, "Petit-déjeuner"), 30);
  assert.equal(prixFormuleCuisine(TARIFS_PAR_DEFAUT, "Déjeuner"), 30);
  assert.equal(prixFormuleCuisine(TARIFS_PAR_DEFAUT, "Petit-déjeuner et déjeuner"), 30);
  assert.equal(prixFormuleCuisine({ ...TARIFS_PAR_DEFAUT, cuisineIncluse: true }, "Déjeuner"), null);
  assert.equal(prixFormuleCuisine({ ...TARIFS_PAR_DEFAUT, cuisine: null, cuisinePetitDej: null, cuisineDejeuner: null }, "Petit-déjeuner"), null);
});

// ---- Devise par ligne (cas Julia Albertini, Villa Sofya) ----

const julia: LigneFacture[] = [
  { categorie: "sejour", libelle: "Séjour (7 nuits)", quantite: 1, prixUnitaire: 2495, devise: "EUR" },
  { categorie: "piscine", libelle: "Piscine chauffée", quantite: 6, prixUnitaire: 300, devise: "MAD" },
  { categorie: "cuisine", libelle: "Service cuisinière", quantite: 1, prixUnitaire: 300, devise: "MAD" },
  { categorie: "autre", libelle: "Dîner", quantite: 1, prixUnitaire: 200, devise: "MAD" },
  { categorie: "autre", libelle: "Petit Dej", quantite: 1, prixUnitaire: 200, devise: "MAD" },
];

test("devise par ligne : toutes les lignes en euros, comportement d'origine", () => {
  const lignes: LigneFacture[] = [
    { categorie: "sejour", libelle: "Séjour", quantite: 5, prixUnitaire: 300 },
    { categorie: "piscine", libelle: "Piscine", quantite: 5, prixUnitaire: 30, devise: "EUR" },
  ];
  assert.deepEqual(totauxParDevise(lignes, "EUR"), [{ devise: "EUR", montant: 1650 }]);
  const v = ventiler({ devise: "EUR", loyerTotal: 1650, montantPaye: 1000, lignes, couts: [] });
  assert.equal(v.facture, 1650);
  assert.equal(v.reste, 650);
  assert.equal(v.parDevise.length, 1);
  assert.equal(v.soldeManuel, false);
});

test("devise par ligne : toutes les lignes en dirhams", () => {
  const lignes: LigneFacture[] = [{ categorie: "sejour", libelle: "Séjour", quantite: 3, prixUnitaire: 1000 }];
  const v = ventiler({ devise: "MAD", loyerTotal: 3000, montantPaye: 1000, lignes, couts: [] });
  assert.deepEqual(v.parDevise, [{ devise: "MAD", facture: 3000, encaisse: 1000, reste: 2000 }]);
  assert.match(formaterTotaux(totauxParDevise(lignes, "MAD"), "MAD"), /^3\s000\sMAD$/);
});

test("devise par ligne : mixte, jamais de somme entre devises", () => {
  assert.deepEqual(totauxParDevise(julia, "EUR"), [
    { devise: "EUR", montant: 2495 },
    { devise: "MAD", montant: 2500 },
  ]);
  const texte = formaterTotaux(totauxParDevise(julia, "EUR"), "EUR");
  assert.match(texte, /2\s?495 € \+ 2\s?500 MAD/);
  const v = ventiler({ devise: "EUR", loyerTotal: 2495, montantPaye: 2495, lignes: julia, couts: [] });
  // Euros réglés ; les extras en dirhams restent à encaisser tant qu'aucun solde n'est posé.
  assert.deepEqual(v.parDevise, [
    { devise: "EUR", facture: 2495, encaisse: 2495, reste: 0 },
    { devise: "MAD", facture: 2500, encaisse: 0, reste: 2500 },
  ]);
  assert.equal(v.ecartFacture, 0);
});

test("devise par ligne : total unique converti seulement avec le taux (rapports)", () => {
  const sans = ventiler({ devise: "EUR", loyerTotal: 2495, montantPaye: 2495, lignes: julia, couts: [] });
  const avec = ventiler({ devise: "EUR", loyerTotal: 2495, montantPaye: 2495, lignes: julia, couts: [], madParEur: 10 });
  assert.equal(avec.facture, 2745); // 2 495 € + 2 500 MAD / 10
  assert.equal(avec.reste, 250);
  assert.notEqual(sans.facture, 2745);
});

test("virement reçu ou envoyé au propriétaire : « soldé » met le reste à zéro", () => {
  const v = ventiler({ devise: "EUR", loyerTotal: 2495, montantPaye: 2495, lignes: julia, couts: [], soldeManuel: true });
  assert.equal(v.reste, 0);
  assert.equal(v.soldeManuel, true);
  assert.ok(v.parDevise.every((p) => p.reste === 0));
  const mad = v.parDevise.find((p) => p.devise === "MAD");
  assert.equal(mad?.encaisse, 2500);
});

test("une ligne sans devise suit la devise de la réservation, DH vaut MAD", () => {
  assert.equal(deviseDeLigne({ devise: null }, "MAD"), "MAD");
  assert.equal(deviseDeLigne({}, "eur"), "EUR");
  assert.equal(deviseDeLigne({ devise: "DH" }, "EUR"), "MAD");
});

// Kamel, 2026-12-04 : sur Airbnb / Booking, le loyer est encaissé par la plateforme ; seuls les
// extras (cuisinière, chauffeur...) restent à encaisser sur place, dans leur propre devise.
const sofya: LigneFacture[] = [
  { categorie: "sejour", libelle: "Séjour (4 nuits)", quantite: 1, prixUnitaire: 1537 },
  { categorie: "cuisine", libelle: "Petit-déjeuner et déjeuner", quantite: 4, prixUnitaire: 3000, devise: "MAD" },
  { categorie: "autre", libelle: "Chauffeur Privé", quantite: 1, prixUnitaire: 6750, devise: "MAD" },
];

test("plateforme : le loyer ne reste jamais « à encaisser », seuls les extras le sont", () => {
  // montantPaye à 0 : le virement Airbnb n'est pas encore arrivé, ça ne change rien à ce qu'on encaisse sur place.
  const v = ventiler({ devise: "EUR", loyerTotal: 1537, montantPaye: 0, lignes: sofya, couts: [], plateforme: true });
  assert.deepEqual(v.extras, [{ devise: "MAD", montant: 18750 }]);
  assert.deepEqual(v.parDevise, [
    { devise: "EUR", facture: 1537, encaisse: 1537, reste: 0 },
    { devise: "MAD", facture: 18750, encaisse: 0, reste: 18750 },
  ]);
  // Extras encaissés sur place : plus rien à encaisser.
  const solde = ventiler({ devise: "EUR", loyerTotal: 1537, montantPaye: 0, lignes: sofya, couts: [], plateforme: true, soldeManuel: true });
  assert.ok(solde.parDevise.every((p) => p.reste === 0));
  assert.equal(solde.parDevise.find((p) => p.devise === "MAD")?.encaisse, 18750);
  // Sans ligne détaillée : le loyer compte comme encaissé, rien à encaisser.
  const brut = ventiler({ devise: "EUR", loyerTotal: 1537, montantPaye: 0, lignes: [], couts: [], plateforme: true });
  assert.equal(brut.reste, 0);
  assert.equal(brut.encaisse, 1537);
});

test("plateforme : le ménage de fin de séjour est facturé par la plateforme, pas un extra", () => {
  const menage: LigneFacture = { categorie: "menage", libelle: "Frais de ménage", quantite: 1, prixUnitaire: 60 };
  assert.equal(estExtra(menage, true), false);
  assert.equal(estExtra(menage, false), true);
  assert.equal(estExtra({ categorie: "sejour" }, false), false);
  assert.equal(estExtra({ categorie: "cuisine" }, true), true);
});

test("devise des extras : celle des extras saisis, sinon le dirham (réglés sur place)", () => {
  assert.equal(deviseDesExtras(sofya, "EUR", true), "MAD");
  assert.equal(deviseDesExtras([sofya[0]], "EUR", true), "MAD");
  assert.equal(deviseDesExtras([{ ...sofya[1], devise: "EUR" }], "EUR", true), "EUR");
  assert.equal(deviseDesExtras([], "EUR", false), "MAD");
  // La ligne créée depuis la carte porte la devise des extras, le séjour garde celle du loyer.
  const apres = basculerOption([sofya[0]], "piscine", { nuits: 4, fraisMenage: null, loyerTotal: 1537, tarifs: { ...TARIFS_PAR_DEFAUT, piscine: 300 } }, "MAD");
  assert.equal(apres[0].devise ?? null, null);
  assert.deepEqual(apres[1], { categorie: "piscine", libelle: "Piscine chauffée", quantite: 4, prixUnitaire: 300, devise: "MAD" });
});

test("séjour converti deux fois en dirhams : ramené au loyer enregistré", () => {
  // Jeremy Oreilly, Villa Sofya : 4 × 38 425 « € » pour un loyer Airbnb de 1 537 €.
  const lignes = [
    { categorie: "sejour" as const, libelle: "Séjour", quantite: 4, prixUnitaire: 38425 },
    { categorie: "cuisine" as const, libelle: "Cuisinière", quantite: 4, prixUnitaire: 300, devise: "MAD" },
  ];
  const r = reparerSejourConverti(lignes, 1537, "EUR");
  assert.equal(r[0].prixUnitaire, 384.25);
  assert.equal(r[1].prixUnitaire, 300); // les extras ne bougent pas
  // Une seule conversion (×10), avec un ménage de départ compté dans le loyer.
  const avecMenage = reparerSejourConverti(
    [
      { categorie: "sejour" as const, libelle: "Séjour", quantite: 2, prixUnitaire: 2000 },
      { categorie: "menage" as const, libelle: "Ménage", quantite: 1, prixUnitaire: 60 },
    ],
    460,
    "EUR"
  );
  assert.equal(avecMenage[0].prixUnitaire, 200);
});

test("séjour qui diffère du loyer sans rapport ×10 ou ×100 : jamais touché", () => {
  const lignes = [{ categorie: "sejour" as const, libelle: "Séjour", quantite: 4, prixUnitaire: 400 }];
  assert.deepEqual(reparerSejourConverti(lignes, 1537, "EUR"), lignes);
  assert.deepEqual(reparerSejourConverti(lignes, null, "EUR"), lignes);
  assert.deepEqual(reparerSejourConverti(lignes, 1600, "EUR"), lignes);
});

test("extras encaissés un par un : chaque paiement reste dans sa devise, sans conversion", async () => {
  const { extrasRecusParDevise, recuSurLigne, cleLigneExtra, paiementsHorsDevise } = await import("./compta-reservation-format.ts");
  // Jeremy Oreilly, Airbnb : cuisinière 1 200 MAD + chauffeur 6 750 MAD.
  const lignes = [
    { categorie: "sejour" as const, libelle: "Séjour", quantite: 4, prixUnitaire: 384.25 },
    { categorie: "cuisine" as const, libelle: "Service cuisinière", quantite: 4, prixUnitaire: 300, devise: "MAD" },
    { categorie: "autre" as const, libelle: "Chauffeur Privé", quantite: 1, prixUnitaire: 6750, devise: "MAD" },
  ];
  const paiement = (cle: string, montant: number, devise: string) => ({ id: cle + montant + devise, cle, montant, devise, moyen: "especes", compte: montant, deviseCompte: devise, par: null, le: "" });
  // 1. La cuisinière est réglée en espèces, en dirhams.
  const p1 = [paiement("cuisine", 1200, "MAD")];
  let v = ventiler({ devise: "EUR", loyerTotal: 1537, montantPaye: 1537, lignes, couts: [], plateforme: true, extrasRecus: extrasRecusParDevise(lignes, p1, "EUR", true) });
  assert.deepEqual(v.parDevise.find((p) => p.devise === "MAD")?.reste, 6750);
  // 2. Le chauffeur est payé 675 € alors que sa ligne est en dirhams : le paiement reste affiché en
  // euros mais ne solde pas la ligne (aucune conversion).
  const p2 = [...p1, paiement(cleLigneExtra(lignes[2]), 675, "EUR")];
  assert.equal(recuSurLigne(lignes[2], p2, "EUR"), 0);
  assert.equal(paiementsHorsDevise(lignes[2], p2, "EUR").length, 1);
  v = ventiler({ devise: "EUR", loyerTotal: 1537, montantPaye: 1537, lignes, couts: [], plateforme: true, extrasRecus: extrasRecusParDevise(lignes, p2, "EUR", true) });
  assert.equal(v.parDevise.find((p) => p.devise === "MAD")?.reste, 6750);
  // 3. On passe la ligne en euros à la main (prix inchangé), puis le paiement en euros la solde.
  const apres = modifierLigneIndex(lignes, 2, { devise: "EUR", prixUnitaire: 675 });
  assert.equal(apres[2].devise, "EUR");
  assert.equal(recuSurLigne(apres[2], p2, "EUR"), 675);
  // Un trop-perçu sur une ligne ne solde pas l'autre.
  const trop = [paiement("cuisine", 5000, "MAD")];
  assert.deepEqual(extrasRecusParDevise(lignes, trop, "EUR", true), [{ devise: "MAD", montant: 1200 }]);
});

test("changer la devise d'une ligne ne change jamais son prix", () => {
  const lignes: LigneFacture[] = [{ categorie: "autre", libelle: "Navette aéroport", quantite: 1, prixUnitaire: 400, devise: "MAD" }];
  const [l] = modifierLigne(lignes, "autre", { devise: "EUR" });
  assert.equal(l.prixUnitaire, 400);
  assert.equal(l.devise, "EUR");
  // Devise inconnue : ignorée.
  assert.equal(modifierLigne(lignes, "autre", { devise: "USD" })[0].devise, "MAD");
});

test("ventilation sans taux : jamais de somme euros + dirhams", () => {
  const lignes: LigneFacture[] = [
    { categorie: "sejour", libelle: "Séjour", quantite: 4, prixUnitaire: 388.75 },
    { categorie: "autre", libelle: "Navette", quantite: 1, prixUnitaire: 400, devise: "MAD" },
  ];
  const v = ventiler({ devise: "EUR", loyerTotal: 1555, montantPaye: 1555, lignes, couts: [], plateforme: true });
  assert.equal(v.facture, 1555);
  assert.deepEqual(v.parDevise.map((p) => [p.devise, p.facture]), [["EUR", 1555], ["MAD", 400]]);
});

test("tarifs fixes en dirhams : un prix saisi pour chaque tarif en euros des logements", async () => {
  const { PRIX_MAD } = await import("./compta-reservation-format.ts");
  const { VILLAS } = await import("./whatsapp-agent/villas.ts");
  for (const v of VILLAS) assert.ok(PRIX_MAD[v.menage] !== undefined, `${v.nom} : ménage ${v.menage} € sans prix en dirhams`);
  for (const eur of [TARIFS_PAR_DEFAUT.cuisine, TARIFS_PAR_DEFAUT.piscine, TARIFS_PAR_DEFAUT.menageJournalier]) assert.ok(eur !== null && PRIX_MAD[eur] !== undefined);
  assert.deepEqual([PRIX_MAD[20], PRIX_MAD[30], PRIX_MAD[60], PRIX_MAD[80]], [200, 300, 600, 800]);
});
