import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerReleve, recuModernaParDefaut, type LigneLoyer } from "./releve.ts";

const sejour = (l: Partial<LigneLoyer>): LigneLoyer => ({
  reservationId: "r", nom: "Client", canal: "airbnb", arrivee: "2026-12-05", depart: "2026-12-09",
  loyer: 1000, commission: 150, recuModerna: 0, recuSaisi: false, ...l,
});

test("loyer reçu par le propriétaire : il doit les 20 % et ses dépenses", () => {
  const r = calculerReleve([sejour({})], [{ id: "d", date: "2026-12-10", libelle: "Eau", montant: 30 }], 0);
  assert.equal(r.gestion, 170);
  assert.equal(r.solde, -200);
});

test("loyer reçu par Moderna : elle reverse 80 % moins les dépenses", () => {
  const r = calculerReleve([sejour({ canal: "direct", commission: 0, recuModerna: 1000 })], [{ id: "d", date: "2026-12-10", libelle: "Jardin", montant: 50 }], 0);
  assert.equal(r.solde, 750);
});

test("les deux ont encaissé : seule la différence reste", () => {
  const r = calculerReleve([sejour({}), sejour({ canal: "direct", loyer: 500, commission: 0, recuModerna: 500 })], [], 0);
  assert.equal(r.solde, 500 - 270);
});

test("ce qui est déjà versé est déduit", () => {
  const r = calculerReleve([sejour({ canal: "direct", commission: 0, recuModerna: 1000 })], [], 300);
  assert.equal(r.solde, 500);
});

test("par défaut, seul le direct arrive chez Moderna", () => {
  assert.equal(recuModernaParDefaut("direct", 400), 400);
  assert.equal(recuModernaParDefaut("airbnb", 400), 0);
  assert.equal(recuModernaParDefaut("booking", 400), 0);
});
