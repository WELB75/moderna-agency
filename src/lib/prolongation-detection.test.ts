import test from "node:test";
import assert from "node:assert/strict";
import { memeVoyageur, sejourPrecedent } from "./prolongation-detection.ts";

const sejour = (id: string, debut: string, fin: string, guestName: string, guestPhone: string | null = null, villaId = "v1") => ({
  id,
  villaId,
  checkIn: new Date(`${debut}T15:00:00Z`),
  checkOut: new Date(`${fin}T11:00:00Z`),
  guestName,
  guestPhone,
});

test("prolongation : même logement, départ le jour de l'arrivée, même voyageur", () => {
  const origine = sejour("a", "2026-12-15", "2026-12-21", "Sarah Martin");
  const suite = sejour("b", "2026-12-21", "2026-12-24", "Martin Sarah");
  assert.equal(sejourPrecedent(suite, [origine, suite])?.id, "a");
});

test("prolongation : le même numéro suffit, même si la plateforme écrit le nom autrement", () => {
  const origine = sejour("a", "2026-12-15", "2026-12-21", "Sarah", "+33 6 12 34 56 78");
  const suite = sejour("b", "2026-12-21", "2026-12-24", "S. M.", "0033612345678");
  assert.equal(sejourPrecedent(suite, [origine])?.id, "a");
});

test("pas une prolongation : un autre voyageur arrive le jour du départ", () => {
  const origine = sejour("a", "2026-12-15", "2026-12-21", "Sarah Martin");
  const suivant = sejour("b", "2026-12-21", "2026-12-24", "Karim Benali");
  assert.equal(sejourPrecedent(suivant, [origine]), null);
});

test("pas une prolongation : autre logement, ou une nuit d'écart", () => {
  const origine = sejour("a", "2026-12-15", "2026-12-21", "Sarah Martin");
  assert.equal(sejourPrecedent(sejour("b", "2026-12-21", "2026-12-24", "Sarah Martin", null, "v2"), [origine]), null);
  assert.equal(sejourPrecedent(sejour("c", "2026-12-22", "2026-12-24", "Sarah Martin"), [origine]), null);
});

test("même voyageur : les titres et mots courts ne suffisent pas", () => {
  assert.equal(memeVoyageur({ guestName: "Mme Le Roux", guestPhone: null }, { guestName: "Mme Dupont", guestPhone: null }), false);
  assert.equal(memeVoyageur({ guestName: "Jean Dupont", guestPhone: null }, { guestName: "Famille Dupont", guestPhone: null }), true);
});
