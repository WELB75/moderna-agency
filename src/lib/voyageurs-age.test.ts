import { test } from "node:test";
import assert from "node:assert/strict";
import { estMineur } from "./voyageurs-age.ts";

const arrivee = new Date("2027-01-03T15:00:00Z");

test("mineur à l'arrivée", () => {
  assert.ok(estMineur("2015-06-01", arrivee));
  assert.ok(estMineur("04/01/2009", arrivee));
  assert.ok(!estMineur("03/01/2009", arrivee));
  assert.ok(!estMineur("1980-02-10", arrivee));
  assert.ok(!estMineur("", arrivee));
});
