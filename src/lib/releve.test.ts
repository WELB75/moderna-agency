import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerReleve, encaisseurParDefaut, factureeParDefaut, lireMontant, lirePaiements, lireTaux, loyerNet, type LigneDepense, type LigneRecette, type Paiement } from "./releve.ts";

const paye = (par: Paiement["par"], mad: number): Paiement => ({ par, montant: mad, devise: "MAD", moyen: "virement", mad });
const sejour = (...paiements: Paiement[]): LigneRecette => sejourNet(paiements.reduce((s, p) => s + p.mad, 0), ...paiements);
const sejourNet = (netMad: number, ...paiements: Paiement[]): LigneRecette => ({
  reservationId: "r", nom: "Client", plateforme: "Airbnb", arrivee: "2026-12-05", depart: "2026-12-09", devise: "EUR",
  loyer: 1150, commission: 150, net: 1000, netMad, paiements, valideLe: null, validePar: null,
});
const depense = (mad: number): LigneDepense => ({ id: "d", date: "2026-12-10", libelle: "Eau", categorie: "hebergement", caisse: "societe", photos: [], mad });

test("exemple du cahier des charges : 1 200 de balance, 18 000 de gain", () => {
  const r = calculerReleve(
    [sejour(paye("proprietaire", 11000)), sejour(paye("moderna", 5500)), sejour(paye("moderna", 3000), paye("proprietaire", 5800))],
    [depense(2240)],
    0
  );
  assert.equal(r.totalRecettes, 25300);
  assert.equal(r.gestion, 5060);
  assert.equal(r.recuProprietaire, 16800);
  assert.equal(r.recuModerna, 8500);
  assert.equal(r.balance, 1200);
  assert.equal(r.gain, 18000);
});

test("tout reçu par le propriétaire : il doit les 20 % et ses dépenses", () => {
  assert.equal(calculerReleve([sejour(paye("proprietaire", 11000))], [depense(300)], 0).balance, -2500);
});

test("ce qui est déjà versé réduit la balance, pas le gain", () => {
  const r = calculerReleve([sejour(paye("moderna", 10000))], [], 3000);
  assert.equal(r.balance, 5000);
  assert.equal(r.gain, 8000);
});

test("la recette est le loyer net, puis le montant reçu dès qu'il est saisi", () => {
  const ligne = sejourNet(10000, paye("proprietaire", 10600));
  assert.equal(calculerReleve([ligne], [], 0).totalRecettes, 10000);
  const r = calculerReleve([{ ...ligne, recu: true }], [], 0);
  assert.equal(r.totalRecettes, 10600);
  assert.equal(r.gestion, 2120);
  assert.equal(r.balance, -2120);
});

test("commission inconnue : le montant reçu sert de recette", () => {
  const r = calculerReleve([{ ...sejourNet(3300, paye("proprietaire", 2800)), commission: null }], [], 0);
  assert.equal(r.totalRecettes, 2800);
});

test("par défaut, seul le direct arrive chez Moderna", () => {
  assert.equal(encaisseurParDefaut("direct"), "moderna");
  assert.equal(encaisseurParDefaut("airbnb"), "proprietaire");
  assert.equal(encaisseurParDefaut("booking"), "proprietaire");
});

test("loyer net : commission retirée, jamais négatif", () => {
  assert.equal(loyerNet({ loyer: 157, commission: 29.21 }), 127.79);
  assert.equal(loyerNet({ loyer: 10, commission: 20 }), 0);
});

test("dépenses facturées par défaut", () => {
  const f = (categorie: string | null, description = "", jour = "2026-12-10") => factureeParDefaut({ categorie, description, jour });
  assert.ok(f("hebergement") && f("jardinier") && f("autre"));
  assert.ok(f("femmes_menage", "Ménage de fin de travaux") && f("femmes_menage", "ménage rafraichissement"));
  assert.ok(!f("femmes_menage", "Ménage départ client") && !f("cuisinieres") && !f("coursier") && !f("bureau") && !f(null));
  assert.ok(!f("femmes_menage", "Ménage fin de travaux", "2026-09-20"));
});

test("saisie des paiements", () => {
  assert.equal(lireMontant("1 250,50"), 1250.5);
  assert.equal(lireMontant(""), null);
  assert.equal(lireMontant("-3"), null);
  assert.ok("erreur" in lirePaiements([]));
  assert.ok("erreur" in lirePaiements([{ par: "moderna", montant: "", devise: "MAD", moyen: "especes" }]));
  assert.ok("erreur" in lirePaiements([{ par: "x", montant: "1", devise: "MAD", moyen: "especes" }]));
  assert.deepEqual(lirePaiements([{ par: "moderna", montant: "500", devise: "EUR", moyen: "virement" }]), { paiements: [{ par: "moderna", montant: 500, devise: "EUR", moyen: "virement" }] });
});

test("taux de référence du mois", () => {
  assert.equal(lireTaux("10,7825"), 10.7825);
  assert.equal(lireTaux(""), null);
  assert.equal(lireTaux("0,093"), null);
  assert.equal(lireTaux("110"), null);
});

test("recette = versement exact ; ménage compris déduit, sans gestion dessus", () => {
  // Taoufik Mesbahi : 127,79 € versés, dont 30 € de ménage, au taux de 11.
  const menage = { ...depense(330), menageDe: "r" };
  const proprietaire = calculerReleve([sejourNet(1405.69, paye("proprietaire", 1405.69))], [menage], 0);
  assert.equal(proprietaire.totalRecettes, 1405.69);
  assert.equal(proprietaire.gestion, 215.14);
  assert.equal(proprietaire.gain, 860.55);
  assert.equal(proprietaire.balance, -545.14);
  // Versé à Moderna : elle garde gestion et ménage, et reverse le reste.
  assert.equal(calculerReleve([sejourNet(1405.69, paye("moderna", 1405.69))], [menage], 0).balance, 860.55);
});
