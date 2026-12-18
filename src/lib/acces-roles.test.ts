import { test } from "node:test";
import assert from "node:assert/strict";
import { accueilDuRole, cheminAutorise, libelleRole, menuVisible, normaliserRole } from "./acces-roles.ts";

test("admin : tout, y compris Accès, Journal et Statistiques", () => {
  assert.equal(cheminAutorise("admin", "/acces"), true);
  assert.equal(cheminAutorise("admin", "/journal"), true);
  assert.equal(cheminAutorise("admin", "/statistiques"), true);
  assert.equal(cheminAutorise("admin", "/caisse"), true);
  assert.equal(cheminAutorise("admin", "/api/recherche"), true);
});

test("manager et membre : tout sauf les pages réservées aux admins", () => {
  for (const r of ["manager", "membre"] as const) {
    assert.equal(cheminAutorise(r, "/acces"), false);
    assert.equal(cheminAutorise(r, "/acces/whatsapp"), false);
    for (const p of ["/comptabilite", "/journal", "/statistiques", "/proprietaires", "/proprietaires/villas", "/memoire-agent", "/data", "/data/export"]) assert.equal(cheminAutorise(r, p), false, p);
    for (const p of ["/dashboard", "/caisse", "/calendrier", "/chat", "/villas"]) assert.equal(cheminAutorise(r, p), true, p);
    assert.equal(cheminAutorise(r, "/reservations/abc"), true);
  }
});

test("prestataire : terrain seulement", () => {
  assert.equal(cheminAutorise("prestataire", "/dashboard"), true);
  assert.equal(cheminAutorise("prestataire", "/maintenance/12"), true);
  assert.equal(cheminAutorise("prestataire", "/inventaire/nouveau"), true);
  assert.equal(cheminAutorise("prestataire", "/api/blob/upload"), true);
  assert.equal(cheminAutorise("prestataire", "/caisse"), false);
  assert.equal(cheminAutorise("prestataire", "/comptabilite"), false);
  assert.equal(cheminAutorise("prestataire", "/statistiques"), false);
  assert.equal(cheminAutorise("prestataire", "/chat"), false);
  assert.equal(cheminAutorise("prestataire", "/acces"), false);
  assert.equal(cheminAutorise("prestataire", "/reservations/abc"), false);
});

test("propriétaire : son espace seulement", () => {
  assert.equal(cheminAutorise("proprietaire", "/mon-espace"), true);
  assert.equal(cheminAutorise("proprietaire", "/dashboard"), false);
  assert.equal(cheminAutorise("proprietaire", "/api/recherche"), false);
  assert.equal(cheminAutorise("proprietaire", "/acces-refuse"), true);
  assert.equal(accueilDuRole("proprietaire"), "/mon-espace");
  assert.equal(accueilDuRole("manager"), "/dashboard");
});

test("rôles inconnus et libellés", () => {
  assert.equal(normaliserRole("truc"), "membre");
  assert.equal(normaliserRole(null), "membre");
  assert.equal(normaliserRole("prestataire"), "prestataire");
  assert.equal(libelleRole("membre"), "Manager");
  assert.equal(libelleRole("admin"), "Administrateur");
  assert.equal(menuVisible("prestataire", "/chat?onglet=ia"), false);
  assert.equal(menuVisible("prestataire", "/villas"), true);
});
