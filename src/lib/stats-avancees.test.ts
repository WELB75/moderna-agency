import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerIndicateurs, ligneReservation, type ReservationStats } from "./stats-avancees.ts";

const base = (patch: Partial<ReservationStats>): ReservationStats => ({
  id: "r1",
  guestName: "Sophie",
  villaId: "v1",
  villaNom: "Villa Tania",
  checkIn: new Date("2026-03-10T00:00:00Z"),
  checkOut: new Date("2026-03-14T00:00:00Z"),
  createdAt: new Date("2026-02-10T00:00:00Z"),
  loyerTotal: 1000,
  devisePaiement: "EUR",
  canal: "airbnb",
  commission: 150,
  menageFacture: 0,
  ...patch,
});

test("ligne : brut, commission, net, nuits, délai", () => {
  const l = ligneReservation(base({}), 10);
  assert.equal(l.nuits, 4);
  assert.equal(l.brut, 1000);
  assert.equal(l.commission, 150);
  assert.equal(l.net, 850);
  assert.equal(l.delai, 28);
  assert.equal(l.canal, "airbnb");
});

test("ligne en dirhams convertie en euros, sans commission connue", () => {
  const l = ligneReservation(base({ loyerTotal: 5000, devisePaiement: "MAD", canal: "direct", commission: null }), 10);
  assert.equal(l.brut, 500);
  assert.equal(l.commission, null);
  assert.equal(l.net, 500);
});

test("indicateurs annuels : occupation, ADR, RevPAR, commissions, drill-down", () => {
  const i = calculerIndicateurs(
    [
      base({}),
      base({ id: "r2", guestName: "Marco", checkIn: new Date("2026-03-20T00:00:00Z"), checkOut: new Date("2026-03-22T00:00:00Z"), loyerTotal: 400, canal: "direct", commission: null, createdAt: null }),
    ],
    2026,
    2,
    10
  );
  assert.equal(i.nuitees, 6);
  assert.equal(i.resas, 2);
  assert.equal(i.brut, 1400);
  assert.equal(i.commissions, 150);
  assert.equal(i.net, 1250);
  assert.equal(i.resasSansCommission, 1);
  assert.equal(i.tauxCommission, 15);
  assert.equal(i.nuitsDisponibles, 2 * 365);
  assert.equal(Math.round(i.adr * 100) / 100, Math.round((1400 / 6) * 100) / 100);
  assert.equal(Math.round(i.revpar * 1000) / 1000, Math.round((1400 / 730) * 1000) / 1000);
  assert.equal(i.dureeMoyenne, 3);
  assert.equal(i.delaiMoyen, 28);
  const mars = i.mois[2];
  assert.equal(mars.nuitees, 6);
  assert.equal(mars.resas, 2);
  assert.equal(mars.reservations.map((r) => r.guestName).join(","), "Sophie,Marco");
  assert.equal(mars.nuitsDisponibles, 62);
  assert.equal(Math.round(mars.occupation * 10) / 10, Math.round((6 / 62) * 1000) / 10);
  assert.equal(i.mois[0].resas, 0);
});

test("réservation à cheval sur deux années : seule la part de l'année compte", () => {
  const i = calculerIndicateurs(
    [base({ checkIn: new Date("2026-12-30T00:00:00Z"), checkOut: new Date("2027-01-03T00:00:00Z"), loyerTotal: 400, commission: null })],
    2026,
    1,
    10
  );
  assert.equal(i.nuitees, 2);
  assert.equal(i.brut, 200);
  assert.equal(i.mois[11].resas, 1);
});
