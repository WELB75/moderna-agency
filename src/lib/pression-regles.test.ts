import { test } from "node:test";
import assert from "node:assert/strict";
import { aEscalader, dansLesHeures, minutesOuvrees, responsableDe, resumeTaches, titreRelance, type TacheSuivie } from "./pression-regles.ts";

// Le Maroc est à l'heure GMT depuis le 20/09/2026 : heure locale = heure UTC.
const h = (iso: string) => new Date(`${iso}:00Z`);
const tache = (p: Partial<TacheSuivie> = {}): TacheSuivie => ({ cle: "a", responsable: "imane", libelle: "Demande", vueAt: h("2026-12-29T09:00"), nb: 0, escaladeAt: null, ...p });

test("villas à Mohamed, appartements à Imane, inconnu à Mohamed", () => {
  assert.equal(responsableDe("villa"), "mohamed");
  assert.equal(responsableDe("appartement"), "imane");
  assert.equal(responsableDe(null), "mohamed");
});

test("rien entre 21 h et 9 h (Maroc)", () => {
  assert.equal(dansLesHeures(h("2026-12-29T08:59")), false);
  assert.equal(dansLesHeures(h("2026-12-29T09:00")), true);
  assert.equal(dansLesHeures(h("2026-12-29T20:59")), true);
  assert.equal(dansLesHeures(h("2026-12-29T21:00")), false);
});

test("la nuit ne compte pas dans le délai", () => {
  // 20 h 30 → 9 h 30 le lendemain : 30 min la veille + 30 min le matin.
  assert.equal(minutesOuvrees(h("2026-12-29T20:30"), h("2026-12-30T09:30")), 60);
});

test("escalade à 2 h, une seule fois", () => {
  assert.equal(aEscalader([tache()], h("2026-12-29T10:55")).length, 0);
  assert.equal(aEscalader([tache()], h("2026-12-29T11:00")).length, 1);
  assert.equal(aEscalader([tache({ escaladeAt: h("2026-12-29T11:00") })], h("2026-12-29T15:00")).length, 0);
});

test("le titre porte le nom et le numéro de relance ; le résumé tient sur une ligne", () => {
  assert.equal(titreRelance("imane", [tache()]), "Imane, 1 chose t'attend");
  assert.equal(titreRelance("mohamed", [tache({ nb: 3 }), tache({ cle: "b" })]), "Mohamed, 2 choses t'attendent — relance n°3");
  const r = resumeTaches([1, 2, 3, 4, 5, 6].map((i) => tache({ cle: String(i), libelle: `T\n${i}` })));
  assert.ok(!r.includes("\n"));
  assert.ok(r.endsWith("et 2 autres"));
});
