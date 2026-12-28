import { test } from "node:test";
import assert from "node:assert/strict";
import { estFactureDuLogement } from "./facture-logement.ts";

test("eau, électricité et internet sont des factures du logement, pas les courses", () => {
  assert.equal(estFactureDuLogement("Facture eau RADEEMA Marrakech"), true);
  assert.equal(estFactureDuLogement("Paiement internet Maroc Télécom"), true);
  assert.equal(estFactureDuLogement("Boissons et produits d'épicerie (jus, eau, etc.)"), false);
  assert.equal(estFactureDuLogement("Bouteille de gaz 12kg"), false);
});
