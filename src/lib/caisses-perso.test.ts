import test from "node:test";
import assert from "node:assert/strict";
import { caisseDuPrenom, caisseSeuleDeLEmail, estCaissePerso } from "./caisses-perso.ts";

test("le prénom désigne la caisse", () => {
  assert.equal(caisseDuPrenom("Mohamed Coach"), "mohamed");
  assert.equal(caisseDuPrenom("imane haimoudi"), "imane");
  assert.equal(caisseDuPrenom("Kamel Paris"), "kamel");
  assert.equal(caisseDuPrenom("Fouad"), null);
  assert.equal(caisseDuPrenom(null), null);
});

test("Mohamed et Imane n'ont que leur caisse, les admins voient tout", () => {
  assert.equal(caisseSeuleDeLEmail(["GrandeClasse89@gmail.com"]), "mohamed");
  assert.equal(caisseSeuleDeLEmail(["modernaagency04@gmail.com"]), "imane");
  assert.equal(caisseSeuleDeLEmail(["tmshparis@gmail.com"]), null);
  assert.equal(caisseSeuleDeLEmail([]), null);
});

test("estCaissePerso", () => {
  assert.ok(estCaissePerso("brahim"));
  assert.ok(!estCaissePerso("societe"));
});
