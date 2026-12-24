import test from "node:test";
import assert from "node:assert/strict";
import { COURSES_PETIT_DEJ_OFFERT, VILLA_AZUR_ID, depenseAChargeDeModerna, petitDejOffert } from "./petit-dej-offert.ts";
import { coursesParCoursier, messageCoursier } from "./demandes-message.ts";
import { texteFormules } from "./formules-petit-dej.ts";

test("seule la Villa Azur a le petit-déjeuner offert", () => {
  assert.equal(petitDejOffert(VILLA_AZUR_ID), true);
  assert.equal(petitDejOffert("bf33c8ba-2f65-4a09-bedd-870646fcdd08"), false);
  assert.equal(petitDejOffert(null), false);
});

test("courses et essence de l'Azur : jamais dans le bilan du propriétaire", () => {
  const d = (description: string | null, villaId = VILLA_AZUR_ID, jour = "2026-12-25") => depenseAChargeDeModerna({ villaId, description, jour });
  for (const t of ["Courses", "Essence Brahim", "courses petit déj", "Petit-déjeuner", "Carburant"]) assert.equal(d(t), true, t);
  for (const t of ["Réparation store", "Produit piscine", null]) assert.equal(d(t), false, String(t));
  assert.equal(d("Courses", "autre"), false);
  assert.equal(d("Courses", VILLA_AZUR_ID, "2026-12-23"), false);
});

test("le coursier sait que Moderna paie, et aucun prix n'apparaît", () => {
  const note = `Courses : ${COURSES_PETIT_DEJ_OFFERT} | Petit-déjeuner : ${texteFormules({ marocaine: 2 }, 0, {}, true)}`;
  assert.equal(coursesParCoursier(note), true);
  const m = messageCoursier({ serviceKey: "cuisiniere-petit-dejeuner", serviceLabel: "x", jour: "2026-12-25", heure: "09:00", nbPersonnes: 2, note }, { guestName: "A", villaNom: "Villa Azur", villaNumero: "2", checkIn: "", checkOut: "" });
  assert.match(m, /payées par Moderna Agency/);
  assert.doesNotMatch(m, /MAD|Le client règle/);
});
