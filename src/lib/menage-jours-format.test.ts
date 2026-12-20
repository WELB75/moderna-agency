import test from "node:test";
import assert from "node:assert/strict";
import { libelleResume, resumerServices, type ServiceLigne } from "./menage-jours-format.ts";

const l = (jour: string, type: ServiceLigne["type"], personnelId = "a"): ServiceLigne => ({ jour, type, personnelId });

test("résumé : 100 MAD le rafraîchissement, 200 MAD le ménage", () => {
  const r = resumerServices([l("2026-12-21", "rafraichissement"), l("2026-12-22", "menage"), l("2026-12-23", "rafraichissement"), l("2026-12-24", "menage", "b")], "a");
  assert.deepEqual(r, { jours: 3, rafraichissements: 2, menages: 1, montant: 400 });
});

test("aucun service : zéro", () => {
  assert.deepEqual(resumerServices([], "a"), { jours: 0, rafraichissements: 0, menages: 0, montant: 0 });
});

test("libellé lisible", () => {
  assert.equal(libelleResume({ rafraichissements: 2, menages: 1 }), "1 ménage + 2 rafraîchissements");
  assert.equal(libelleResume({ rafraichissements: 1, menages: 0 }), "1 rafraîchissement");
});

test("appartement cosy : le ménage vaut 150 MAD, le rafraîchissement reste à 100", () => {
  const r = resumerServices([l("2026-12-21", "rafraichissement"), l("2026-12-22", "menage"), l("2026-12-23", "menage")], "a", 150);
  assert.deepEqual(r, { jours: 3, rafraichissements: 1, menages: 2, montant: 400 });
});
