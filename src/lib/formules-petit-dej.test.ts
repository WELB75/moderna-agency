import test from "node:test";
import assert from "node:assert/strict";
import { FORMULES_PETIT_DEJ, boissonsChaudes, personnesFormules, prixFormulesMad, prixSupplementsMad, texteFormules } from "./formules-petit-dej.ts";
import { rubriquesNote, resumerCommandeCuisine } from "./nouveautes-voyageur-resume.ts";
import { coursesParCoursier, messageCoursier, partiesNote } from "./demandes-message.ts";

test("prix par personne validés par Kamel", () => {
  assert.deepEqual(Object.fromEntries(FORMULES_PETIT_DEJ.map((f) => [f.key, f.mad])), { express: 40, marocaine: 60, americaine: 80, healthy: 60 });
});

test("montant et personnes d'un groupe mélangé", () => {
  const c = { marocaine: 4, express: 2, americaine: 1 };
  assert.equal(personnesFormules(c), 7);
  assert.equal(prixFormulesMad(c), 400);
  assert.equal(boissonsChaudes(c), 3);
  assert.equal(prixFormulesMad({}), 0);
});

test("quantités additionnées d'une formule à l'autre, thé et café séparés", () => {
  const s = texteFormules({ marocaine: 4, express: 2 }, 1);
  assert.match(s, /^2 × L'Express, 4 × La Marocaine \(320 MAD par jour\)\. À préparer : /);
  assert.match(s, /4 viennoiseries/);
  assert.match(s, /4 msemen/);
  assert.match(s, /4 omelettes/);
  assert.match(s, /6 verres de jus d'orange/);
  assert.match(s, /1 thé, 1 café/);
  assert.match(s, /pour la table pain marocain, fromage frais, miel/);
});

test("les cafés ne dépassent jamais les boissons chaudes au choix", () => {
  assert.doesNotMatch(texteFormules({ marocaine: 2 }, 5), /café/);
  assert.match(texteFormules({ americaine: 2 }, 5), /2 cafés/);
});

test("la note reste lisible par le back-office et tient dans la limite", () => {
  const note = `Courses : comprises dans la formule, par notre coursier | Petit-déjeuner : ${texteFormules({ express: 7, marocaine: 8, americaine: 8, healthy: 7 }, 4)} | Précision : sans noix`;
  assert.ok(note.length < 1200 - 300, String(note.length));
  assert.match(rubriquesNote(note)["Petit-déjeuner"], /^7 × L'Express/);
  assert.match(partiesNote(note)["petit-déjeuner"], /À préparer : /);
  assert.equal(coursesParCoursier(note), true);
  const d = { serviceKey: "cuisiniere-petit-dejeuner", serviceLabel: "x", jour: "2026-12-24", heure: "09:00", nbPersonnes: 30, note };
  const r = { guestName: "A", villaNom: "V", villaNumero: null, checkIn: "", checkOut: "" };
  assert.match(messageCoursier(d, r), /réglées par l'agence/);
});

test("les courses du déjeuner choisies par le voyageur passent avant celles de la formule", () => {
  const base = { jour: "2026-12-24", nbPersonnes: 2, statut: "demandee" };
  const c = resumerCommandeCuisine([
    { ...base, serviceKey: "cuisiniere-petit-dejeuner", heure: "09:00", note: "Courses : comprises dans la formule, par notre coursier | Petit-déjeuner : 2 × La Healthy" },
    { ...base, serviceKey: "cuisiniere-dejeuner", heure: "13:00", note: "Courses : faites par les voyageurs | Déjeuner : Kefta" },
  ] as Parameters<typeof resumerCommandeCuisine>[0])!;
  assert.equal(c.courses, "voyageurs");
});

test("suppléments : 10 MAD la portion, ajoutés au total et à la note", () => {
  const sup = { omelette: 3, fromage: 1, "huile-olive": 2 };
  assert.equal(prixSupplementsMad(sup), 60);
  assert.equal(prixSupplementsMad(), 0);
  const s = texteFormules({ marocaine: 2 }, 0, sup);
  assert.match(s, /\(180 MAD par jour\)/);
  assert.match(s, /\. Suppléments : 3 œufs, 1 fromage, 2 portions d'huile d'olive$/);
  assert.doesNotMatch(texteFormules({ marocaine: 2 }, 0), /Suppléments/);
});
