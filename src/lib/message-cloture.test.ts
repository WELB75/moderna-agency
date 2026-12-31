import { test } from "node:test";
import assert from "node:assert/strict";
import { estSimpleCloture, sansSuite } from "./message-cloture.ts";

test("remerciements et accords simples", () => {
  for (const t of ["Merci beaucoup", "Ok merci !", "Parfait, merci pour votre réponse", "D'accord", "Thank you so much", "👍", "شكرا"]) assert.ok(estSimpleCloture(t), t);
});

test("ce qui attend une réponse", () => {
  for (const t of ["Merci, à quelle heure le check-in ?", "Ok mais la clim ne marche pas", "Oui", "Non merci, annulez", "Bonjour", "", "Merci de me rappeler"]) assert.ok(!estSimpleCloture(t), t);
});

test("le contexte compte", () => {
  const nous = (text: string) => ({ fromContact: false, text });
  const lui = (text: string) => ({ fromContact: true, text });
  assert.ok(sansSuite([nous("Nous vous proposons un geste de 50 %."), lui("Merci beaucoup")]));
  assert.ok(!sansSuite([nous("Voulez-vous la piscine chauffée ?"), lui("Ok merci")]));
  assert.ok(!sansSuite([nous("Bienvenue."), lui("La douche est froide"), lui("Merci")]));
  assert.ok(!sansSuite([nous("Bienvenue.")]));
});
