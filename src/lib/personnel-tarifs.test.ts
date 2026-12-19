import test from "node:test";
import assert from "node:assert/strict";
import { montantCuisineDu, nbRepasCuisine } from "./personnel-tarifs.ts";

const ci = new Date("2026-12-11T15:00:00Z");
const co = new Date("2026-12-14T11:00:00Z");

test("ancienne règle inchangée : petit-déj seul = 100 par jour", () => {
  assert.equal(montantCuisineDu(3, ci, co, new Date(), false), 300);
});
test("ancienne règle inchangée : petit-déj + déjeuner = 200 par jour", () => {
  assert.equal(montantCuisineDu(2, ci, co, new Date(), true), 400);
});
test("sans nbJours : toutes les nuits du séjour", () => {
  assert.equal(montantCuisineDu(null, ci, co, new Date(), true), 600);
});
test("cas mixte : jour 1 petit-déj + déjeuner, jour 2 petit-déj seul = 3 repas = 300 exact", () => {
  assert.equal(montantCuisineDu(2, ci, co, new Date(), true, null, new Date(), 3), 300);
});
test("rien n'est dû avant le check-out", () => {
  assert.equal(montantCuisineDu(2, ci, co, null, true, null, new Date("2026-12-12T10:00:00Z"), 3), 0);
});
test("nbRepasCuisine : détail prioritaire, sinon jours x formule", () => {
  assert.equal(nbRepasCuisine({ nbJours: 2, avecDejeuner: true, nbRepas: 3 }, 3), 3);
  assert.equal(nbRepasCuisine({ nbJours: 2, avecDejeuner: true, nbRepas: null }, 3), 4);
  assert.equal(nbRepasCuisine({ nbJours: null, avecDejeuner: false }, 3), 3);
  assert.equal(nbRepasCuisine({ nbJours: 1, avecDejeuner: false, nbRepas: 0 }, 3), 0);
});
