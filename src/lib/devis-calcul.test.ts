import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerTotauxDevis, messageDevis, numeroLisible, statutEffectif, type LigneDevis } from "./devis-calcul.ts";

const lignes: LigneDevis[] = [
  { type: "nuits", libelle: "Nuitées", quantite: 3, prixUnitaire: 300, devise: "EUR" },
  { type: "menage", libelle: "Ménage de fin de séjour", quantite: 1, prixUnitaire: 60, devise: "EUR" },
  { type: "extra", libelle: "Chef à domicile", quantite: 1, prixUnitaire: 1500, devise: "MAD" },
];

test("totaux par devise, jamais mélangés", () => {
  const t = calculerTotauxDevis(lignes, "EUR");
  assert.deepEqual(t.totaux, [{ devise: "EUR", montant: 960 }, { devise: "MAD", montant: 1500 }]);
  assert.deepEqual(t.remises, []);
});

test("la remise ne porte que sur les nuitées", () => {
  const t = calculerTotauxDevis(lignes, "EUR", { pourcentage: 10, code: "SH10-ABCD" });
  assert.deepEqual(t.remises, [{ devise: "EUR", montant: 90 }]);
  assert.deepEqual(t.totaux, [{ devise: "EUR", montant: 870 }, { devise: "MAD", montant: 1500 }]);
});

test("statut effectif et numéro", () => {
  assert.equal(statutEffectif("envoye", "2026-12-10", "2026-12-15"), "expire");
  assert.equal(statutEffectif("accepte", "2026-12-10", "2026-12-15"), "accepte");
  assert.equal(statutEffectif("brouillon", null, "2026-12-15"), "brouillon");
  assert.equal(numeroLisible(42, 2026), "D-2026-0042");
});

test("message WhatsApp contient total et numéro", () => {
  const m = messageDevis({ numero: "D-2026-0001", clientNom: "Anna Petit", villaNom: "Villa Lila", debut: "2026-12-20", fin: "2026-12-23", nuits: 3, lignes, devise: "EUR", remise: null, valideJusqu: "2026-12-30" }, "fr");
  assert.match(m, /Bonjour Anna/);
  assert.match(m, /D-2026-0001/);
  assert.match(m, /Total : 960 € \+ 1[\s ]500 MAD/);
});
