import test from "node:test";
import assert from "node:assert/strict";
import { avancement, consigneClient, ETAPES, lireAnnonce, verifierClient } from "./connexion-client-regles.ts";

test("lien Airbnb reconnu et nettoyé", () => {
  const r = lireAnnonce("https://www.airbnb.fr/rooms/12345678?adults=2&check_in=2027-01-01");
  assert.deepEqual(r, { ok: true, plateforme: "airbnb", url: "https://www.airbnb.com/rooms/12345678", reference: "12345678" });
  assert.equal(lireAnnonce("airbnb.com/rooms/plus/98765432").ok, true);
});

test("lien Booking reconnu", () => {
  const r = lireAnnonce("https://www.booking.com/hotel/ma/villa-azur.fr.html?aid=1");
  assert.ok(r.ok && r.plateforme === "booking" && r.reference === "villa-azur");
});

test("liens étrangers ou piégés refusés", () => {
  assert.equal(lireAnnonce("https://airbnb.com.evil.io/rooms/12345678").ok, false);
  assert.equal(lireAnnonce("https://evil.io/?u=airbnb.com/rooms/12345678").ok, false);
  assert.equal(lireAnnonce("javascript:alert(1)").ok, false);
  assert.deepEqual(lireAnnonce("  "), { ok: false, raison: "vide" });
});

test("client : champs obligatoires", () => {
  assert.equal(verifierClient({ nom: "A", email: "a@b.co", telephone: "0612345678" }).ok, false);
  assert.equal(verifierClient({ nom: "Ana", email: "pasunmail", telephone: "0612345678" }).ok, false);
  assert.equal(verifierClient({ nom: "Ana", email: "ANA@b.co", telephone: "12" }).ok, false);
  const ok = verifierClient({ nom: "Ana", email: "ANA@b.co", telephone: "+212 6 12 34 56 78" });
  assert.ok(ok.ok && ok.valeur.email === "ana@b.co");
});

test("avancement et consignes sans nom de logiciel tiers", () => {
  assert.deepEqual(avancement([{ etape: "connectee" }, { etape: "chez_nous" }]), { total: 2, connectees: 1, pourcentage: 50 });
  assert.equal(avancement([]).pourcentage, 0);
  const textes = [...ETAPES.flatMap((e) => [e.libelle, e.detail]), ...ETAPES.flatMap((e) => (["airbnb", "booking", "manuel"] as const).map((p) => consigneClient(p, e.id)))];
  for (const t of textes) assert.ok(!/beds\s?24/i.test(t), t);
});
