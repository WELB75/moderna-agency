import test from "node:test";
import assert from "node:assert/strict";
import { variantesNumeroVol } from "./flightaware-variantes.ts";
import { etatVol, progressionVol, retardArriveeMin, hhmmMaroc } from "./vol-etat.ts";
import { messageChauffeur } from "./message-chauffeur-vol.ts";
import type { VolDonnees } from "./flightaware";

const base: VolDonnees = {
  identFa: "EZY6008", origine: { iata: "HAM", ville: "Hamburg", fuseau: "Europe/Berlin" }, destination: { iata: "RAK", ville: "Marrakech" },
  depPrevu: "2026-12-18T18:05:00Z", depEstime: "2026-12-18T18:35:00Z", depReel: null, decolle: null,
  arrPrevu: "2026-12-18T22:20:00Z", arrEstime: "2026-12-18T22:30:00Z", arrReel: null, posee: null,
  statut: "Scheduled", annule: false, deroute: false, progres: 0, position: null, avion: "A319", terminalDepart: "1", terminalArrivee: null, recuLe: "2026-12-18T16:00:00Z",
};

test("variantes easyJet", () => {
  assert.deepEqual(variantesNumeroVol("eju 6008").slice(0, 2), ["EJU6008", "EZY6008"]);
  assert.deepEqual(variantesNumeroVol("AF1234"), ["AF1234"]);
});
test("états et progression", () => {
  assert.equal(etatVol(base), "programme");
  assert.equal(progressionVol(base, Date.parse("2026-12-18T20:00:00Z")), 0);
  const enVol = { ...base, depReel: "2026-12-18T18:35:00Z", decolle: "2026-12-18T18:45:00Z" };
  assert.equal(etatVol(enVol), "en_vol");
  const mi = progressionVol(enVol, Date.parse("2026-12-18T20:38:00Z"));
  assert.ok(mi > 0.45 && mi < 0.55, String(mi));
  assert.equal(etatVol({ ...enVol, posee: "2026-12-18T22:10:00Z" }), "atterri");
  assert.equal(retardArriveeMin(base), 10);
  assert.equal(hhmmMaroc("2026-12-18T22:30:00Z"), "22:30");
});
test("messages", () => {
  const c = { client: "Jamaludin Cherkaoui", villa: "Villa Wimiliim", nbVoyageurs: 3, numeroVol: "EJU6008", vol: base };
  const fr = messageChauffeur("fr", c);
  assert.match(fr, /22h30/); assert.match(fr, /Villa Wimiliim/); assert.match(fr, /10 min de retard/);
  const ar = messageChauffeur("ar", c);
  assert.match(ar, /22:30/); assert.match(ar, /مراكش/);
  assert.match(messageChauffeur("fr", { ...c, vol: null }), /EJU6008/);
});

import { dureeRetard, etatTableau, heureAvecJour } from "./vol-etat.ts";
test("tableau d'affichage", () => {
  assert.equal(dureeRetard(135), "2 h 15");
  assert.equal(dureeRetard(45), "45 min");
  const retarde = { ...base, depEstime: "2026-12-18T20:38:00Z", arrEstime: "2026-12-19T00:35:00Z" };
  const e = etatTableau(retarde);
  assert.equal(e.ton, "retard");
  assert.equal(e.libelle, "RETARDÉ 2 h 15");
  assert.equal(heureAvecJour(retarde.arrEstime, retarde.arrPrevu), "00:35 · 19/12");
  assert.equal(etatTableau({ ...base, arrEstime: "2026-12-18T22:25:00Z" }).libelle, "À L'HEURE");
  assert.equal(etatTableau({ ...base, annule: true }).ton, "annule");
});
