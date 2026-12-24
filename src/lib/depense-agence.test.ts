import { test } from "node:test";
import assert from "node:assert/strict";
import { descriptionAgence, lireDepenseAgence } from "./depense-agence.ts";

test("dépense de l'agence : reconnue et description rendue telle quelle", () => {
  const lire = (description: string | null, villaNom: string | null = null, type = "depense") => lireDepenseAgence({ type, villaNom, description });
  assert.deepEqual(lire(descriptionAgence("Essence")), { agence: true, description: "Essence" });
  assert.deepEqual(lire(descriptionAgence(null)), { agence: true, description: null });
  assert.deepEqual(lire("Essence"), { agence: false, description: "Essence" });
  assert.deepEqual(lire(null), { agence: false, description: null });
  assert.equal(lire(descriptionAgence("Essence"), "Villa Tania").agence, false);
  assert.equal(lire(descriptionAgence("x"), null, "remise").agence, false);
});
