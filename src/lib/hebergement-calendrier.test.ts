import test from "node:test";
import assert from "node:assert/strict";
import { ajouterJours, arriveePossible, departPossible, estimationSejour, indexJour, niveauPrix, nuitIsolee, prixPlancher, sejourPossible, seuilsPrix, vueCalendrier, type CalendrierLogement } from "./hebergement-calendrier.ts";

test("dates : index et ajout de jours", () => {
  assert.equal(ajouterJours("2026-12-30", 3), "2027-01-02");
  assert.equal(indexJour("2026-12-30", "2027-01-02"), 3);
});

test("2 nuits minimum, sauf la nuit isolée entre deux réservations", () => {
  const pris = new Set([4, 6, 7]); // nuit 5 coincée entre 4 et 6
  assert.ok(nuitIsolee(pris, 5));
  assert.ok(!nuitIsolee(pris, 2));
  assert.ok(sejourPossible(pris, 5, 6, 30), "la nuit isolée se réserve seule");
  assert.ok(!sejourPossible(pris, 1, 2, 30), "une nuit seule ailleurs est refusée");
  assert.ok(sejourPossible(pris, 1, 3, 30));
  assert.ok(sejourPossible(pris, 2, 4, 30), "le départ peut tomber un jour d'arrivée d'un autre voyageur");
  assert.ok(!sejourPossible(pris, 3, 5, 30), "une nuit prise au milieu bloque le séjour");
  assert.ok(!sejourPossible(pris, 29, 31, 30), "pas au-delà du calendrier");
});

test("arrivée possible : il faut un séjour qui commence ce jour-là", () => {
  const pris = new Set([4, 6, 7]);
  assert.ok(arriveePossible(pris, 2, 30));
  assert.ok(!arriveePossible(pris, 3, 30), "une seule nuit libre avant une réservation, sans réservation la veille");
  assert.ok(arriveePossible(pris, 5, 30));
  assert.ok(!arriveePossible(pris, 4, 30));
});

test("couleurs : tiers le moins cher en vert, plus chers en rouge, rien si tout se vaut", () => {
  assert.equal(seuilsPrix([100, 101, 102, 103, 104]), null);
  const s = seuilsPrix([100, 100, 110, 120, 130, 150, 200, 220, 250, 300]);
  assert.ok(s);
  assert.equal(niveauPrix(100, s), "bas");
  assert.equal(niveauPrix(150, s), "moyen");
  assert.equal(niveauPrix(300, s), "haut");
  assert.equal(niveauPrix(null, s), "moyen");
});

test("vue tous logements : le moins cher des logements libres", () => {
  const a: CalendrierLogement = { id: "a", prix: [100, 100, 100, 100, 100], pris: [0, 1] };
  const b: CalendrierLogement = { id: "b", prix: [80, 300, 300, 60, 60], pris: [3, 4] };
  const { vue, pris } = vueCalendrier([a, b], 5);
  assert.deepEqual(vue.map((j) => j.prix), [80, 300, 100, 100, 100]);
  assert.ok(vue.every((j) => j.libre));
  assert.ok(departPossible(pris, 0, 2, 5), "possible dans b");
  assert.ok(!departPossible(pris, 0, 5, 5), "aucun logement libre sur tout le séjour");
  assert.equal(estimationSejour([a, b], pris, 0, 2, 5), 380);
  assert.equal(estimationSejour([a, b], pris, 2, 4, 5), 200);
  assert.equal(prixPlancher(b), 80);
  assert.equal(prixPlancher(a), 100);
});
