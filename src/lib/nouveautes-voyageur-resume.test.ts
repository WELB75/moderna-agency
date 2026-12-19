import test from "node:test";
import assert from "node:assert/strict";
import { reperesDuVoyageur, resumerCommandeCuisine, plageDeJours, rubriquesNote, quandCourt, concerneCuisiniere, type EvenementVoyageur, type LigneCuisine } from "./nouveautes-voyageur-resume.ts";

const evt = (e: Partial<EvenementVoyageur>): EvenementVoyageur => ({ type: "service", cle: null, titre: "", detail: null, createdAt: "2026-12-18T16:12:00Z", ...e });

test("cinq phrases deviennent trois repères courts, les oui d'abord, les refus à la fin", () => {
  const r = reperesDuVoyageur([
    evt({ type: "proposition", cle: "proposition-piscine-chauffee", titre: "Piscine chauffée : intéressé", detail: "Le voyageur a répondu oui à la proposition (il choisit ensuite les jours dans Extras)." }),
    evt({ type: "proposition", cle: "proposition-bagages-arrivee", titre: "Bagages livrés avant l'heure d'arrivée : refusé", detail: "Le voyageur a répondu non merci." }),
    evt({ type: "proposition", cle: "proposition-transfert-aeroport", titre: "Transfert depuis l'aéroport : refusé", detail: "Le voyageur a répondu non merci." }),
    evt({ type: "avantage", cle: "code-promo", titre: "Code promo -5 % remis", detail: "SH5-MQ7P (envoyé à l'écran du voyageur, e-mail a@b.c)" }),
    evt({ type: "avantage", cle: "avantage", titre: "Souhaite une réduction", detail: "Un service de mon choix — e-mail a@b.c" }),
  ]);
  assert.deepEqual(r.map((x) => [x.texte, x.ton]), [
    ["Piscine chauffée", "oui"],
    ["−5 % · un service", "info"],
    ["Bagages", "non"],
    ["Transfert", "non"],
  ]);
  assert.ok(!r.some((x) => x.texte.includes("@")), "pas d'e-mail dans les repères");
});

test("coordonnées : seul le numéro WhatsApp, cliquable", () => {
  const [r] = reperesDuVoyageur([evt({ type: "coordonnees", cle: "coordonnees", titre: "Coordonnées renseignées", detail: "WhatsApp +33652338287, e-mail k.jaiel@free.fr" })]);
  assert.equal(r.texte, "+33652338287");
  assert.equal(r.whatsapp, "+33652338287");
  const [sansMail] = reperesDuVoyageur([evt({ type: "coordonnees", cle: "coordonnees", titre: "Coordonnées renseignées", detail: "WhatsApp +212 6 61 75 72 46, pas d'e-mail" })]);
  assert.equal(sansMail.whatsapp, "+212 6 61 75 72 46");
});

test("réduction en anglais, fiche police, horaires, paiement", () => {
  const r = reperesDuVoyageur([
    evt({ type: "avantage", cle: "code-promo", titre: "Code promo -10 % remis", detail: "SH10-8F8D (envoyé…)" }),
    evt({ type: "avantage", cle: "avantage", titre: "Souhaite une réduction", detail: "My next stay — e-mail x@y.z" }),
    evt({ type: "fiche_police", cle: "fiche_police", titre: "Fiche de police en cours", detail: "3 / 10 voyageurs enregistrés" }),
    evt({ type: "horaires", cle: "horaires", titre: "Horaires choisis", detail: "Arrivée 16h00, départ 10h00" }),
    evt({ type: "paiement", cle: "paiement-x", titre: "Extras réglés en ligne", detail: "2 prestations payées par carte (600 MAD)" }),
  ]);
  assert.deepEqual(r.map((x) => x.texte), ["Payé en ligne · 600 MAD", "Fiche police 3/10", "Arrivée 16h00 · départ 10h00", "−10 % · prochain séjour"]);
});

test("« pas de réduction demandée » ne fait pas de repère", () => {
  assert.deepEqual(reperesDuVoyageur([evt({ type: "avantage", cle: "avantage", titre: "Pas de réduction demandée" })]), []);
});

test("avec le bloc cuisinière affiché, la demande et le « intéressé » ne sont pas répétés", () => {
  const evts = [
    evt({ titre: "Demande de 4 services", detail: "Cuisinière — petit-déjeuner : 2 jours (20/12, 21/12), 6 pers." }),
    evt({ type: "proposition", cle: "proposition-cuisiniere", titre: "Cuisinière à la villa : intéressé" }),
    evt({ titre: "Nouvelle demande de service", detail: "Quad et buggy : 1 jour (21/12), 4 pers." }),
  ];
  assert.ok(concerneCuisiniere(evts[0]));
  assert.deepEqual(reperesDuVoyageur(evts, { sansCuisine: true }).map((x) => x.texte), ["Quad et buggy : 1 jour (21/12), 4 pers."]);
  assert.equal(reperesDuVoyageur(evts).length, 3);
});

test("plage de jours", () => {
  assert.equal(plageDeJours(["2026-12-20"]), "20/12");
  assert.equal(plageDeJours(["2026-12-22", "2026-12-20", "2026-12-21"]), "20 → 22/12");
  assert.equal(plageDeJours(["2026-12-20", "2026-12-22"]), "20/12, 22/12");
  assert.equal(plageDeJours(["2026-12-31", "2027-01-01"]), "31/12 → 01/01");
});

test("la note garde un « | » tapé par le voyageur dans sa précision", () => {
  const r = rubriquesNote("Courses : faites par les voyageurs | Petit-déjeuner : 3 Msemen | Précision : sans sucre | sans gluten");
  assert.equal(r["Courses"], "faites par les voyageurs");
  assert.equal(r["Précision"], "sans sucre | sans gluten");
});

const ligne = (l: Partial<LigneCuisine>): LigneCuisine => ({ serviceKey: "cuisiniere-dejeuner", jour: "2026-12-20", heure: "13:00", nbPersonnes: 6, note: null, statut: "demandee", ...l });

test("commande cuisinière : deux repas, plat différent chaque jour, accompagnements communs", () => {
  const courses = "Courses : par notre coursier (courses + livraison à leur charge)";
  const fin = "Boissons : 6 Jus d'orange | Précision : un enfant allergique aux noix";
  const c = resumerCommandeCuisine([
    ligne({ serviceKey: "cuisiniere-petit-dejeuner", jour: "2026-12-20", heure: "09:00", note: `${courses} | Petit-déjeuner : 6 Msemen, 4 Baghrir | ${fin}` }),
    ligne({ serviceKey: "cuisiniere-petit-dejeuner", jour: "2026-12-21", heure: "09:00", note: `${courses} | Petit-déjeuner : 6 Msemen, 4 Baghrir | ${fin}` }),
    ligne({ jour: "2026-12-20", note: `${courses} | Déjeuner : Tajine de poulet · accompagnements 6 Salade marocaine | ${fin}` }),
    ligne({ jour: "2026-12-21", note: `${courses} | Déjeuner : Couscous royal · accompagnements 6 Salade marocaine | ${fin}`, statut: "confirmee" }),
    ligne({ jour: "2026-12-22", note: "Déjeuner : Pastilla", statut: "refusee" }),
  ])!;
  assert.equal(c.nbPersonnes, 6);
  assert.equal(c.courses, "coursier");
  assert.equal(c.aConfirmer, true);
  assert.equal(c.boissons, "6 Jus d'orange");
  assert.equal(c.precision, "un enfant allergique aux noix");
  assert.deepEqual(c.repas[0], { repas: "petit-dejeuner", jours: "20 → 21/12", nbJours: 2, heure: "9h00", menu: "6 Msemen, 4 Baghrir", menuParJour: [], accompagnements: null });
  assert.deepEqual(c.repas[1], {
    repas: "dejeuner",
    jours: "20 → 21/12",
    nbJours: 2,
    heure: "13h00",
    menu: null,
    menuParJour: [
      { jour: "20/12", menu: "Tajine de poulet" },
      { jour: "21/12", menu: "Couscous royal" },
    ],
    accompagnements: "6 Salade marocaine",
  });
});

test("commande cuisinière : rien quand tout est refusé ou qu'il n'y a pas de cuisinière", () => {
  assert.equal(resumerCommandeCuisine([ligne({ statut: "refusee" })]), null);
  assert.equal(resumerCommandeCuisine([ligne({ serviceKey: "quad-buggy" })]), null);
  const c = resumerCommandeCuisine([ligne({ heure: "flexible", statut: "confirmee", note: "Courses : faites par les voyageurs | Déjeuner : Tajine" })])!;
  assert.equal(c.repas[0].heure, null);
  assert.equal(c.courses, "voyageurs");
  assert.equal(c.aConfirmer, false);
});

test("heure compacte : aujourd'hui, hier, avant (heure du Maroc)", () => {
  const maintenant = new Date("2026-12-18T18:00:00Z");
  assert.equal(quandCourt("2026-12-18T16:12:00Z", maintenant), "16:12");
  assert.equal(quandCourt("2026-12-17T23:59:00Z", maintenant), "hier 23:59");
  assert.equal(quandCourt("2026-12-15T10:00:00Z", maintenant), "15/12");
});

test("piscine chauffée : un seul repère « tout le séjour », sans jours ni personnes", () => {
  const evts = [
    { type: "proposition", cle: "proposition-piscine-chauffee", titre: "Piscine chauffée : intéressé", detail: null, createdAt: "2026-12-19T01:00:00Z" },
    { type: "service", cle: "piscine-chauffee", titre: "Demande de services", detail: "Piscine chauffée : 6 jours (19/12, 20/12, 21/12, 22/12, 23/12, 24/12), 3 pers.", createdAt: "2026-12-19T01:34:00Z" },
  ];
  const r = reperesDuVoyageur(evts);
  assert.equal(r.length, 1);
  assert.equal(r[0].texte, "Piscine chauffée · tout le séjour");
  assert.equal(r[0].icone, "piscine");
});
