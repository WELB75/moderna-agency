import { test } from "node:test";
import assert from "node:assert/strict";
import { resumeEncaissements } from "./encaissements.ts";

test("paiement mixte : virement en euros + espèces en dirhams", () => {
  assert.equal(
    resumeEncaissements([
      { montant: 1500, devise: "EUR", moyen: "virement" },
      { montant: 7500, devise: "MAD", moyen: "especes" },
    ]),
    "Virement 1 500 € + Espèces 7 500 MAD"
  );
});

test("deux paiements du même moyen et de la même devise sont regroupés", () => {
  assert.equal(
    resumeEncaissements([
      { montant: 200, devise: "EUR", moyen: "especes" },
      { montant: 50.5, devise: "EUR", moyen: "especes" },
    ]),
    "Espèces 250,50 €"
  );
  assert.equal(resumeEncaissements([{ montant: 760, devise: "EUR", moyen: "proprietaire" }]), "Reçu par le propriétaire 760 €");
  assert.equal(resumeEncaissements([]), "");
});
