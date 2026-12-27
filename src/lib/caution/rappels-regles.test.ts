import { test } from "node:test";
import assert from "node:assert/strict";
import { canalDuRappel, joursAvant, palierDu } from "./rappels-regles.ts";

test("paliers J-7, J-3, J-1, jour J", () => {
  assert.equal(palierDu(8, []), null);
  assert.equal(palierDu(7, []), 7);
  assert.equal(palierDu(5, [7]), null);
  assert.equal(palierDu(3, [7]), 3);
  assert.equal(palierDu(1, [7, 3]), 1);
  assert.equal(palierDu(0, [7, 3, 1]), 0);
  assert.equal(palierDu(0, [0]), null);
  assert.equal(palierDu(-1, []), null);
});

test("dernière minute : un seul envoi, sans rattrapage", () => {
  assert.equal(palierDu(2, []), 3);
  assert.equal(palierDu(2, [3]), null);
});

test("canaux et dates", () => {
  assert.equal(canalDuRappel("Booking.com"), "booking");
  assert.equal(canalDuRappel("Direct"), "direct");
  assert.equal(canalDuRappel("Airbnb"), null);
  assert.equal(canalDuRappel("Famille"), null);
  assert.equal(joursAvant("2026-12-27", "2027-01-03"), 7);
});
