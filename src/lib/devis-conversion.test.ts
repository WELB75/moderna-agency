import test from "node:test";
import assert from "node:assert/strict";
import { convertirPourDevis } from "./devis-conversion.ts";

test("euros vers dirhams : taux 11", () => assert.equal(convertirPourDevis(50, "EUR", "MAD"), 550));
test("dirhams vers euros : taux 10", () => assert.equal(convertirPourDevis(550, "MAD", "EUR"), 55));
test("meme devise : inchange", () => assert.equal(convertirPourDevis(123, "MAD", "MAD"), 123));
test("autre devise : inchange", () => assert.equal(convertirPourDevis(10, "USD", "MAD"), 10));
