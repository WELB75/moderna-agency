import { test } from "node:test";
import assert from "node:assert/strict";
import { etatExtras, libelleEnDirect } from "./actualite-regles.ts";

test("en direct : ce que fait le voyageur", () => {
  assert.equal(libelleEnDirect("ouverture", "fiche"), "remplit la fiche de police");
  assert.equal(libelleEnDirect("volet", "extras-agafay"), "regarde les extras");
  assert.equal(libelleEnDirect("service", "extra-123"), "regarde les extras");
  assert.equal(libelleEnDirect("demande", "cuisiniere-dejeuner"), "vient de demander un extra");
  assert.equal(libelleEnDirect("onglet", "sejour"), "dans son espace");
});

test("icône extras : vert, rouge sous 3 jours, gris sinon", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  assert.equal(etatExtras(true, new Date("2027-01-02T15:00:00Z"), now), "ok");
  assert.equal(etatExtras(false, new Date("2027-01-03T15:00:00Z"), now), "urgent");
  assert.equal(etatExtras(false, new Date("2027-01-10T15:00:00Z"), now), "na");
});
