import test from "node:test";
import assert from "node:assert/strict";
import { joursFacturesSejour, piscineToutLeSejour } from "./piscine-sejour.ts";

test("jour d'arrivée compté, jour de départ non compté", () => {
  assert.equal(joursFacturesSejour(new Date("2026-12-23T15:00:00Z"), new Date("2026-12-27T11:00:00Z")), 4);
  assert.equal(joursFacturesSejour("2026-12-26T23:30:00Z", "2027-01-01T00:30:00Z"), 6);
  assert.equal(joursFacturesSejour("2026-12-23", "2026-12-24"), 1);
  assert.equal(joursFacturesSejour("2026-12-23", "2026-12-23"), 1);
});

test("seule la demande « tout le séjour » est multipliée, pas les anciennes demandes jour par jour", () => {
  assert.equal(piscineToutLeSejour("piscine-chauffee", "Pompe à chaleur : tout le séjour, du 23/12 au 27/12"), true);
  assert.equal(piscineToutLeSejour("piscine-chauffee", null), false);
  assert.equal(piscineToutLeSejour("cuisiniere-dejeuner", "tout le séjour"), false);
});
