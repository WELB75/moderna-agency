import test from "node:test";
import assert from "node:assert/strict";
import { calculerPrix, correspond, libelleDemande, lireFiltres, pourcentageEconomie, verifierDemande, verifierSejour, type Hebergement } from "./hebergement-regles.ts";

const h: Hebergement = { id: "1", type: "villa", nom: "V", resume: "", chambres: 4, capacite: 8, options: ["piscine", "hammam"] };

test("filtres : type, chambres, voyageurs, options (toutes requises)", () => {
  assert.ok(correspond(h, {}));
  assert.ok(!correspond(h, { type: "appartement" }));
  assert.ok(!correspond(h, { chambresMin: 5 }));
  assert.ok(!correspond(h, { voyageurs: 9 }));
  assert.ok(correspond(h, { options: ["piscine", "hammam"] }));
  assert.ok(!correspond(h, { options: ["piscine", "jacuzzi"] }));
});

test("lireFiltres ignore les valeurs invalides", () => {
  const f = lireFiltres({ type: "chateau", chambres: "abc", voyageurs: "-2", options: "piscine,xx,hammam" });
  assert.deepEqual(f, { type: null, chambresMin: null, voyageurs: null, options: ["piscine", "hammam"] });
});

test("lireFiltres lit les cases à cocher répétées", () => {
  assert.deepEqual(lireFiltres({ opt: ["piscine", "hammam", "zz"] }).options, ["piscine", "hammam"]);
  assert.deepEqual(lireFiltres({ opt: "piscine" }).options, ["piscine"]);
});

test("séjour : dates, passé, trop long", () => {
  assert.deepEqual(verifierSejour("2027-01-10", "2027-01-13", "2026-12-23"), { ok: true, nuits: 3 });
  assert.equal(verifierSejour("2027-01-13", "2027-01-10", "2026-12-23").ok, false);
  assert.deepEqual(verifierSejour("2026-12-01", "2026-12-05", "2026-12-23"), { ok: false, raison: "passe" });
  assert.deepEqual(verifierSejour("2027-02-30", "2027-03-02", "2026-12-23"), { ok: false, raison: "dates" });
  assert.deepEqual(verifierSejour("2027-01-01", "2027-06-01", "2026-12-23"), { ok: false, raison: "trop_long" });
});

test("prix : -20 %, promo sur le prix direct, plafond", () => {
  const p = calculerPrix(1000);
  assert.equal(p.direct, 800);
  assert.equal(p.total, 800);
  assert.equal(pourcentageEconomie(p), 20);
  const q = calculerPrix(1000, { promoPourcentage: 10 });
  assert.equal(q.total, 720);
  assert.equal(q.economie, 280);
  const r = calculerPrix(1000, { promoPourcentage: 50 });
  assert.equal(r.total, 600); // plafond -40 %
});

test("prix direct fixé : vraie économie affichée", () => {
  const p = calculerPrix(1000, { directFixe: 900 });
  assert.equal(pourcentageEconomie(p), 10);
});

test("demande : nom, téléphone avec indicatif et e-mail obligatoires", () => {
  const ok = { nom: "Ana", telephone: "+33612345678", email: "ana@x.com", voyageurs: 2 };
  assert.equal(verifierDemande(ok).ok, true);
  assert.equal(verifierDemande({ ...ok, nom: "A" }).ok, false);
  assert.equal(verifierDemande({ ...ok, telephone: "0612345678" }).ok, false, "sans indicatif");
  assert.equal(verifierDemande({ ...ok, telephone: "+3312" }).ok, false);
  assert.equal(verifierDemande({ ...ok, email: "" }).ok, false);
  assert.equal(verifierDemande({ ...ok, voyageurs: 0 }).ok, false);
  const r = verifierDemande({ ...ok, telephone: "0044 7700 900123" });
  assert.ok(r.ok && r.valeur.telephone === "+447700900123");
});

test("libellé d'une demande pour l'équipe, paiement en ligne compris", () => {
  const d = { statut: "paiement" as const, paiement: "en_cours", expire: false, reservationId: null };
  assert.equal(libelleDemande(d), "Paiement en cours");
  assert.equal(libelleDemande({ ...d, expire: true }), "Paiement non terminé : à relancer");
  assert.equal(libelleDemande({ statut: "acceptee", paiement: "paye", expire: false, reservationId: "r" }), "Payée en ligne");
  assert.equal(libelleDemande({ statut: "acceptee", paiement: "echec_capture", expire: false, reservationId: "r" }), "Réservée, paiement à encaisser dans Stripe");
  assert.equal(libelleDemande({ statut: "refusee", paiement: "annule", expire: false, reservationId: null }), "Dates prises pendant le paiement : carte non débitée");
  assert.equal(libelleDemande({ statut: "nouvelle", paiement: null, expire: false, reservationId: null }), "En attente de l'équipe");
  assert.equal(libelleDemande({ statut: "acceptee", paiement: null, expire: false, reservationId: "r" }), "Acceptée");
});
