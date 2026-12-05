import { test } from "node:test";
import assert from "node:assert/strict";
import { releveCsv, releveMensuel, type EvenementPaiement } from "./paiements-mensuels.ts";

const ev = (patch: Partial<EvenementPaiement>): EvenementPaiement => ({
  nom: "Touria",
  role: "menage",
  montant: 200,
  jours: 1,
  date: new Date("2026-11-12T00:00:00Z"),
  payeAt: null,
  villaNom: "Villa Tania",
  libelle: "Sophie M.",
  ...patch,
});

test("relevé du mois : regroupe par personne et rôle, dû / payé / reste", () => {
  const r = releveMensuel(
    [
      ev({}),
      ev({ date: new Date("2026-11-20T00:00:00Z"), payeAt: new Date("2026-11-21T00:00:00Z") }),
      ev({ nom: "touria ", role: "cuisine", montant: 400, jours: 2 }),
      ev({ nom: "Khadija", role: "cuisine", montant: 600, jours: 3, payeAt: new Date("2026-11-30T00:00:00Z") }),
      ev({ nom: "Rachid", role: "maintenance", montant: 350, jours: null, libelle: "Climatisation" }),
      ev({ date: new Date("2026-10-30T00:00:00Z") }), // autre mois
      ev({ montant: 0 }), // pas dû
    ],
    2026,
    10
  );
  assert.equal(r.lignes.length, 4);
  const touriaMenage = r.lignes.find((l) => l.nom === "Touria" && l.role === "menage")!;
  assert.equal(touriaMenage.missions, 2);
  assert.equal(touriaMenage.du, 400);
  assert.equal(touriaMenage.paye, 200);
  assert.equal(touriaMenage.reste, 200);
  assert.equal(r.lignes[0].role, "menage");
  assert.equal(r.lignes[r.lignes.length - 1].role, "maintenance");
  assert.equal(r.totalDu, 400 + 400 + 600 + 350);
  assert.equal(r.totalPaye, 200 + 600);
  assert.equal(r.totalReste, 950);
});

test("csv : une ligne par mission, total par personne, total général, BOM", () => {
  const r = releveMensuel([ev({}), ev({ libelle: 'Marco "R"', payeAt: new Date() })], 2026, 10);
  const csv = releveCsv(r);
  assert.ok(csv.startsWith("﻿Mois;Personne;Rôle"));
  const lignes = csv.split("\r\n");
  assert.equal(lignes.length, 1 + 2 + 1 + 1);
  assert.ok(lignes[2].includes('"Marco ""R"""'));
  assert.ok(lignes[3].includes("TOTAL 2 missions"));
  assert.ok(lignes[4].startsWith("2026-11;TOUS"));
});
