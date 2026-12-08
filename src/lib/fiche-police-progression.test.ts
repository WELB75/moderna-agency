import test from "node:test";
import assert from "node:assert/strict";
import { ficheTerminee, passeportsManquants, voyageursDistincts, nomCourt, nomsManquants } from "./fiche-police-progression.ts";

test("la fiche est complète quand tous les adultes attendus sont enregistrés", () => {
  assert.equal(ficheTerminee(0, 4), false);
  assert.equal(ficheTerminee(2, 4), false);
  assert.equal(ficheTerminee(4, 4), true);
  assert.equal(ficheTerminee(5, 4), true);
});

test("sans nombre attendu, un adulte suffit (fiche libre)", () => {
  assert.equal(ficheTerminee(0, null), false);
  assert.equal(ficheTerminee(1, null), true);
  assert.equal(ficheTerminee(1, 0), true);
});

test("passeports manquants", () => {
  assert.equal(passeportsManquants(1, 4), 3);
  assert.equal(passeportsManquants(4, 4), 0);
  assert.equal(passeportsManquants(2, null), null);
});

test("un passeport envoyé deux fois ne compte qu'une fois", () => {
  const a = { prenom: "SARAH VICTORIA", nom: "MIRANDA GUIMARAES", numeroPiece: "YF467138", dateNaissance: "2004-07-07" };
  const b = { ...a, nom: "MIRANDA GUIMARÃES" };
  const c = { prenom: "Danilo", nom: "Vieira", numeroPiece: "AB1", dateNaissance: "2000-01-01" };
  assert.equal(voyageursDistincts([a, b, c]).length, 2);
  assert.equal(voyageursDistincts([{ ...a, numeroPiece: null }, { ...b, numeroPiece: null }]).length, 1);
  assert.equal(nomCourt(b), "Sarah Guimarães");
});

test("les prénoms annoncés disparaissent une fois le passeport reçu", () => {
  const scannes = [{ prenom: "SARAH VICTORIA", nom: "MIRANDA GUIMARÃES" }];
  assert.deepEqual(nomsManquants(["Sarah", "João"], scannes), ["João"]);
  assert.deepEqual(nomsManquants(["Sarah", "Sarah"], scannes), ["Sarah"]);
});
