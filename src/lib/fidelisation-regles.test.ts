import { test } from "node:test";
import assert from "node:assert/strict";
import { appliquerRemise, etatCode, messageCodePromo, normaliserCode } from "./fidelisation-regles.ts";

test("état d'un code", () => {
  const now = new Date("2026-12-05T00:00:00Z");
  const futur = new Date("2027-12-05T00:00:00Z");
  assert.equal(etatCode({ utiliseAt: null, envoyeAt: null, expireAt: futur }, now), "a_envoyer");
  assert.equal(etatCode({ utiliseAt: null, envoyeAt: now, expireAt: futur }, now), "envoye");
  assert.equal(etatCode({ utiliseAt: now, envoyeAt: now, expireAt: futur }, now), "utilise");
  assert.equal(etatCode({ utiliseAt: null, envoyeAt: now, expireAt: new Date("2026-01-01T00:00:00Z") }, now), "expire");
});

test("normalisation et remise", () => {
  assert.equal(normaliserCode(" sh10-7k3m "), "SH10-7K3M");
  assert.deepEqual(appliquerRemise(999, 10), { remise: 100, totalRemise: 899 });
  assert.deepEqual(appliquerRemise(0, 10), { remise: 0, totalRemise: 0 });
});

test("message fr/en avec code et date", () => {
  const fr = messageCodePromo({ prenom: "Sophie", villaNom: "Villa Tania", code: "SH10-7K3M", pourcentage: 10, expireAt: new Date("2027-12-05T00:00:00Z") }, "fr");
  assert.ok(fr.includes("SH10-7K3M") && fr.includes("10 %") && fr.includes("5 décembre 2027") && fr.includes("Villa Tania"));
  const en = messageCodePromo({ prenom: "Sophie", villaNom: null, code: "SH10-7K3M", pourcentage: 10, expireAt: new Date("2027-12-05T00:00:00Z") }, "en");
  assert.ok(en.includes("10% off") && en.includes("5 December 2027") && !en.includes(" at "));
});
