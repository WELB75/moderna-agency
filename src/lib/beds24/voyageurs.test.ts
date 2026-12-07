import { test } from "node:test";
import assert from "node:assert/strict";
import { voyageursApresSynchro } from "./voyageurs.ts";

const un = { adultes: 1, enfants: 0 };
const cinq = { adultes: 5, enfants: 0 };

test("une correction à la main survit à la synchro", () => {
  assert.deepEqual(voyageursApresSynchro(cinq, un, un), cinq);
  assert.deepEqual(voyageursApresSynchro(cinq, undefined, un), cinq);
});

test("sans correction, un changement côté Beds24 est repris", () => {
  assert.deepEqual(voyageursApresSynchro(un, un, cinq), cinq);
});

test("champs vides complétés par Beds24", () => {
  assert.deepEqual(voyageursApresSynchro({ adultes: null, enfants: null }, undefined, un), un);
});
