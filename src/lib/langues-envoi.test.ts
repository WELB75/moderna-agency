import { test } from "node:test";
import assert from "node:assert/strict";
import { aTraduire, langueEnvoiDepuisDetection, langueModele, proteger, restaurer } from "./langues-envoi.ts";

test("langue d'envoi d'après la détection", () => {
  assert.equal(langueEnvoiDepuisDetection(null), "fr");
  assert.equal(langueEnvoiDepuisDetection("fr"), "fr");
  assert.equal(langueEnvoiDepuisDetection("es"), "es");
  assert.equal(langueEnvoiDepuisDetection("nl"), "en");
  assert.equal(langueEnvoiDepuisDetection("ar"), "en");
  assert.equal(langueModele("de"), "en");
  assert.equal(langueModele("fr"), "fr");
  assert.equal(aTraduire("en"), false);
  assert.equal(aTraduire("pt"), true);
});

test("liens, numéros et horaires protégés puis restaurés", () => {
  const texte = "Hello Sophie,\n\nCheck-in from 15h00. Form: https://admin.superhosts.ma/g/abc-123?x=1 — WhatsApp +33 7 68 90 79 66, arrival at 14:30.";
  const { texte: masque, jetons } = proteger(texte);
  assert.equal(jetons.length, 4);
  assert.ok(!masque.includes("https://"));
  assert.ok(!masque.includes("+33"));
  assert.equal(restaurer(masque, jetons), texte);
  // Un jeton perdu par la traduction : refus.
  assert.equal(restaurer(masque.replace("⟦1⟧", ""), jetons), null);
});
