import { test } from "node:test";
import assert from "node:assert/strict";
import { grouperDemandes, ligneDuGroupe, quantiteEtPrix, type DemandePrix } from "./extras-demandes-regles.ts";

const d = (p: Partial<DemandePrix>): DemandePrix => ({ id: "1", serviceKey: "piscine-chauffee", serviceLabel: "Piscine chauffée", jour: "2026-12-31", montantMad: 990, statut: "confirmee", paiementStatut: "a_payer", ...p });

test("seules les demandes confirmées ou terminées, avec un prix, comptent", () => {
  assert.equal(grouperDemandes([d({ statut: "demandee" }), d({ statut: "refusee" }), d({ montantMad: null })]).length, 0);
});

test("la cuisinière fait une seule ligne pour tous les jours et repas", () => {
  const g = grouperDemandes([
    d({ serviceKey: "cuisiniere-petit-dejeuner", serviceLabel: "Cuisinière — petit-déjeuner", jour: "2026-12-30", montantMad: 300 }),
    d({ serviceKey: "cuisiniere-dejeuner", serviceLabel: "Cuisinière — déjeuner", jour: "2026-12-31", montantMad: 300 }),
  ]);
  assert.equal(g.length, 1);
  assert.equal(g[0].totalMad, 600);
  assert.equal(g[0].jours, 2);
});

test("une ligne déjà saisie à la main est reconnue (pas de doublon)", () => {
  const [piscine] = grouperDemandes([d({})]);
  assert.ok(ligneDuGroupe([{ categorie: "piscine", libelle: "Piscine" }], piscine));
  const [transfert] = grouperDemandes([d({ serviceKey: "transfert-aeroport", serviceLabel: "Transfert aéroport" })]);
  assert.ok(ligneDuGroupe([{ categorie: "autre", libelle: "Navette aéroport" }], transfert));
});

test("quantité lisible seulement si le total se divise juste", () => {
  assert.deepEqual(quantiteEtPrix(990, 3), { quantite: 3, prixUnitaire: 330 });
  assert.deepEqual(quantiteEtPrix(1000, 3), { quantite: 1, prixUnitaire: 1000 });
});
