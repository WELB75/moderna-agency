import test from "node:test";
import assert from "node:assert/strict";
import { annulableEncore, demandeVerrouillee } from "./annulation-services.ts";

const nuit = new Date(Date.UTC(2026, 11, 19, 23, 50)); // 19/12, 23h50

test("annulable jusqu'à 3 jours avant, pas après", () => {
  assert.equal(annulableEncore("2026-12-22", nuit), true);
  assert.equal(annulableEncore("2026-12-21", nuit), false);
  assert.equal(annulableEncore("2026-12-19", nuit), false);
});

test("seuls la cuisinière et la piscine chauffée sont concernées", () => {
  assert.equal(demandeVerrouillee("cuisiniere-petit-dejeuner", "2026-12-20", nuit), true);
  assert.equal(demandeVerrouillee("piscine-chauffee", "2026-12-20", nuit), true);
  assert.equal(demandeVerrouillee("bagages-aeroport", "2026-12-20", nuit), false);
  assert.equal(demandeVerrouillee("cuisiniere-dejeuner", "2027-01-10", nuit), false);
});
