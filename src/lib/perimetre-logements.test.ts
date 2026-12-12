import test from "node:test";
import assert from "node:assert/strict";
import { perimetreDesEmails, typeVisible } from "./perimetre-logements.ts";

test("Mohamed ne voit que les villas, Imane que les appartements, les autres tout", () => {
  assert.equal(perimetreDesEmails(["grandeclasse89@gmail.com"]), "villas");
  assert.equal(perimetreDesEmails(["ModernaAgency04@gmail.com"]), "appartements");
  assert.equal(perimetreDesEmails(["tmshparis@gmail.com"]), "tout");
  assert.equal(perimetreDesEmails(["jaielfouad@gmail.com"]), "tout");
  assert.equal(perimetreDesEmails(["villamodernamarrakech@gmail.com"]), "tout");
  assert.equal(perimetreDesEmails([]), "tout");
});

test("typeVisible suit le périmètre", () => {
  assert.equal(typeVisible("tout", "appartement"), true);
  assert.equal(typeVisible("villas", "villa"), true);
  assert.equal(typeVisible("villas", "appartement"), false);
  assert.equal(typeVisible("villas", null), true);
  assert.equal(typeVisible("appartements", "appartement"), true);
  assert.equal(typeVisible("appartements", "villa"), false);
  assert.equal(typeVisible("appartements", null), false);
});
