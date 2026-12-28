import test from "node:test";
import assert from "node:assert/strict";
import { compterRepas, joursDuSejour, prixClientDuJour, repasEquivalents, partsCuisiniere, revenuClientCuisine, type RepasLigne } from "./cuisine-repas-format.ts";

const ci = new Date("2026-12-11T15:00:00Z");
const co = new Date("2026-12-14T11:00:00Z");

test("jours du séjour : arrivée au départ inclus", () => {
  assert.deepEqual(joursDuSejour(ci, co), ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"]);
});

test("compter les repas et jours d'une personne", () => {
  const l: RepasLigne[] = [
    { jour: "2026-12-12", repas: "petit_dejeuner", personnelId: "a" },
    { jour: "2026-12-12", repas: "dejeuner", personnelId: "a" },
    { jour: "2026-12-13", repas: "petit_dejeuner", personnelId: "a" },
    { jour: "2026-12-13", repas: "diner", personnelId: "b" },
  ];
  assert.deepEqual(compterRepas(l, "a"), { repas: 3, jours: 2 });
  assert.deepEqual(compterRepas(l, "b"), { repas: 1, jours: 1 });
});

test("client paie 100 par jour + 100 par repas, toutes cuisinières confondues", () => {
  const l: RepasLigne[] = [
    { jour: "2026-12-12", repas: "petit_dejeuner", personnelId: "a" },
    { jour: "2026-12-12", repas: "dejeuner", personnelId: "b" },
    { jour: "2026-12-13", repas: "petit_dejeuner", personnelId: "a" },
  ];
  assert.deepEqual(revenuClientCuisine(l), { clientPaie: 300 + 200, jours: 2 });
});

test("prix client du jour : 1 repas 200, 2 repas 300, les 3 repas 500", () => {
  assert.equal(prixClientDuJour(0), 0);
  assert.equal(prixClientDuJour(1), 200);
  assert.equal(prixClientDuJour(2), 300);
  assert.equal(prixClientDuJour(3), 500);
  const l: RepasLigne[] = [
    { jour: "2026-12-12", repas: "petit_dejeuner", personnelId: "a" },
    { jour: "2026-12-12", repas: "dejeuner", personnelId: "a" },
    { jour: "2026-12-12", repas: "diner", personnelId: "a" },
    { jour: "2026-12-13", repas: "diner", personnelId: "a" },
  ];
  assert.deepEqual(revenuClientCuisine(l), { clientPaie: 500 + 200, jours: 2 });
});

test("repas équivalents d'une ancienne ligne : à partir du lendemain, petit-déj + déjeuner", () => {
  const jours = joursDuSejour(ci, co);
  const r = repasEquivalents(jours, 2, true, "a", new Set());
  assert.equal(r.length, 4);
  assert.equal(r[0].jour, "2026-12-12");
  assert.equal(r[3].jour, "2026-12-13");
});

test("repas équivalents : une cuisinière déjà en place sur ces repas n'est pas écrasée", () => {
  const jours = joursDuSejour(ci, co);
  const pris = new Set<string>();
  repasEquivalents(jours, 1, false, "a", pris);
  const r = repasEquivalents(jours, 1, false, "b", pris);
  assert.equal(r.length, 0);
});

test("dîner seul : 300 MAD au client et 2 parts pour la cuisinière, à partir du 28/12/2026", () => {
  const l = [{ jour: "2026-12-29", repas: "diner" as const, personnelId: "a" }];
  assert.equal(revenuClientCuisine(l).clientPaie, 300);
  assert.equal(partsCuisiniere(l, "a"), 2);
  const avant = [{ jour: "2026-12-20", repas: "diner" as const, personnelId: "a" }];
  assert.equal(revenuClientCuisine(avant).clientPaie, 200);
  assert.equal(partsCuisiniere(avant, "a"), 1);
});
