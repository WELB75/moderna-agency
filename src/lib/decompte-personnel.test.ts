import test from "node:test";
import assert from "node:assert/strict";
import { calculerDecompte } from "./decompte-personnel.ts";

const base = { checkIn: new Date("2026-12-11T15:00:00Z"), checkOut: new Date("2026-12-14T11:00:00Z"), payeParProprietaireNoms: [], cuisineIncluse: false, villa: null, menageSejour: [] };
const touria = (extra = {}) => ({ personnelId: "t", nom: "Touria", nbJours: null, avecDejeuner: false, faitAt: null, payeAt: null, ...extra });

test("petit-déjeuner seul : client 200, cuisinière 100, Moderna 100 par jour", () => {
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 3 })], menageDepart: [] });
  assert.deepEqual(d.cuisine, { clientPaie: 600, cuisiniereRecoit: 300, modernaGarde: 300, jours: 3 });
});

test("petit-déjeuner + déjeuner : client 300, cuisinière 200, Moderna 100 par jour", () => {
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 2, avecDejeuner: true })], menageDepart: [] });
  assert.deepEqual(d.cuisine, { clientPaie: 600, cuisiniereRecoit: 400, modernaGarde: 200, jours: 2 });
});

test("Touria cuisine + ménage de départ : un seul total à lui remettre", () => {
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 1, avecDejeuner: true })], menageDepart: [touria()] });
  assert.equal(d.personnes.length, 1);
  assert.equal(d.personnes[0].total, 400);
  assert.equal(d.totalADonner, 400);
});

test("ce qui est déjà payé sort du reste à donner", () => {
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 1, avecDejeuner: true, payeAt: new Date() })], menageDepart: [touria()] });
  assert.equal(d.personnes[0].resteADonner, 200);
});

test("cuisine comprise dans le loyer : le client ne paie rien, Moderna supporte", () => {
  const d = calculerDecompte({ ...base, cuisineIncluse: true, cuisine: [touria({ nbJours: 2 })], menageDepart: [] });
  assert.deepEqual(d.cuisine, { clientPaie: 0, cuisiniereRecoit: 200, modernaGarde: -200, jours: 2 });
});
