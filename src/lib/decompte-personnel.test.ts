import test from "node:test";
import assert from "node:assert/strict";
import { calculerDecompte } from "./decompte-personnel.ts";
import type { RepasLigne } from "./cuisine-repas-format.ts";

const base = { checkIn: new Date("2026-12-11T15:00:00Z"), checkOut: new Date("2026-12-14T11:00:00Z"), payeParProprietaireNoms: [], cuisineIncluse: false, villa: null, menageSejour: [] };
const touria = (extra = {}) => ({ personnelId: "t", nom: "Touria", nbJours: null, avecDejeuner: false, faitAt: null, payeAt: null, ...extra });

test("petit-déjeuner seul (ancienne ligne) : client 200, cuisinière 100, Moderna 100 par jour", () => {
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 3 })], menageDepart: [] });
  assert.deepEqual(d.cuisine, { clientPaie: 600, cuisiniereRecoit: 300, modernaGarde: 300, jours: 3 });
});

test("petit-déjeuner + déjeuner (ancienne ligne) : client 300, cuisinière 200, Moderna 100 par jour", () => {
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

test("détail repas par repas : jour 1 petit-déj + déjeuner, jour 2 petit-déj seul = 3 repas", () => {
  const repas: RepasLigne[] = [
    { jour: "2026-12-12", repas: "petit_dejeuner", personnelId: "t" },
    { jour: "2026-12-12", repas: "dejeuner", personnelId: "t" },
    { jour: "2026-12-13", repas: "petit_dejeuner", personnelId: "t" },
  ];
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 2, avecDejeuner: true, nbRepas: 3 })], menageDepart: [], repas });
  assert.equal(d.personnes[0].total, 300);
  assert.deepEqual(d.cuisine, { clientPaie: 500, cuisiniereRecoit: 300, modernaGarde: 200, jours: 2 });
});

test("deux cuisinières le même jour : la marge du jour reste 100", () => {
  const repas: RepasLigne[] = [
    { jour: "2026-12-12", repas: "petit_dejeuner", personnelId: "t" },
    { jour: "2026-12-12", repas: "diner", personnelId: "n" },
  ];
  const n = { ...touria({ nbJours: 1, nbRepas: 1 }), personnelId: "n", nom: "Najate" };
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 1, nbRepas: 1 }), n], menageDepart: [], repas });
  assert.deepEqual(d.cuisine, { clientPaie: 300, cuisiniereRecoit: 200, modernaGarde: 100, jours: 1 });
});

test("les trois repas dans la journée : client 500, cuisinière 300, Moderna garde 200", () => {
  const repas: RepasLigne[] = [
    { jour: "2026-12-12", repas: "petit_dejeuner", personnelId: "t" },
    { jour: "2026-12-12", repas: "dejeuner", personnelId: "t" },
    { jour: "2026-12-12", repas: "diner", personnelId: "t" },
  ];
  const d = calculerDecompte({ ...base, cuisine: [touria({ nbJours: 1, nbRepas: 3 })], menageDepart: [], repas });
  assert.deepEqual(d.cuisine, { clientPaie: 500, cuisiniereRecoit: 300, modernaGarde: 200, jours: 1 });
});

test("ménage pendant le séjour jour par jour : 1 ménage + 2 rafraîchissements = 400 MAD", () => {
  const lea = { personnelId: "l", nom: "Lea", nbJours: 3, avecDejeuner: false, faitAt: new Date(), payeAt: null, montantMenage: 400 };
  const d = calculerDecompte({ ...base, cuisine: [], menageSejour: [lea], menageDepart: [] });
  assert.equal(d.personnes[0].total, 400);
  assert.equal(d.totalADonner, 400);
});

test("ménage pendant le séjour sans détail (ancienne ligne) : jours x 200 comme avant", () => {
  const lea = { personnelId: "l", nom: "Lea", nbJours: 3, avecDejeuner: false, faitAt: new Date(), payeAt: null };
  const d = calculerDecompte({ ...base, cuisine: [], menageSejour: [lea], menageDepart: [] });
  assert.equal(d.personnes[0].total, 600);
});

test("ménage de départ et ménage détaillé de la même personne : un seul total", () => {
  const lea = { personnelId: "l", nom: "Lea", nbJours: 2, avecDejeuner: false, faitAt: null, payeAt: null, montantMenage: 300 };
  const depart = { personnelId: "l", nom: "Lea", nbJours: null, avecDejeuner: false, faitAt: null, payeAt: null };
  const d = calculerDecompte({ ...base, cuisine: [], menageSejour: [lea], menageDepart: [depart] });
  assert.equal(d.personnes.length, 1);
  assert.equal(d.personnes[0].total, 500);
});

test("petit-déjeuner offert (Villa Azur) : le client ne paie que le déjeuner, la cuisinière est payée pour les deux", () => {
  const p = { personnelId: "t", nom: "Touria", nbJours: 2, avecDejeuner: true, faitAt: null, payeAt: null };
  const azur = { checkIn: new Date("2026-12-24T15:00:00Z"), checkOut: new Date("2026-12-26T11:00:00Z"), payeParProprietaireNoms: [], cuisineIncluse: false, petitDejOffert: true, villa: null, menageSejour: [], menageDepart: [] };
  assert.equal(calculerDecompte({ ...azur, cuisine: [p] }).cuisine!.clientPaie, 400);
  assert.deepEqual(calculerDecompte({ ...azur, cuisine: [{ ...p, avecDejeuner: false }] }).cuisine, { clientPaie: 0, cuisiniereRecoit: 200, modernaGarde: -200, jours: 2 });
  const repas: RepasLigne[] = [{ jour: "2026-12-25", repas: "petit_dejeuner", personnelId: "t" }, { jour: "2026-12-25", repas: "dejeuner", personnelId: "t" }];
  assert.equal(calculerDecompte({ ...azur, cuisine: [{ ...p, nbRepas: 2 }], repas }).cuisine!.clientPaie, 200);
});
