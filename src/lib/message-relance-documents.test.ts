import { test } from "node:test";
import assert from "node:assert/strict";
import { messageRelanceDocuments } from "./message-relance-documents.ts";

const base = { guestName: "Joyce Lemmens", checkIn: new Date(Date.UTC(2026, 11, 21, 15, 0)), lien: "https://x/sejour/1" };

test("fiche de police seule : prénom, jour d'arrivée, lien de l'espace séjour", () => {
  const m = messageRelanceDocuments({ ...base, manquants: ["Fiche police"] });
  assert.match(m, /^Bonjour Joyce,/);
  assert.match(m, /lundi 21 décembre/);
  assert.match(m, /il nous manque encore la fiche de police\./);
  assert.match(m, /obligatoire au Maroc/);
  assert.ok(m.includes("https://x/sejour/1"));
});

test("fiche et contrat : les deux sont cités", () => {
  const m = messageRelanceDocuments({ ...base, manquants: ["Fiche police", "Contrat"] });
  assert.match(m, /la fiche de police et la signature des conditions de séjour/);
});

test("contrat seul : pas de mention de la fiche de police", () => {
  const m = messageRelanceDocuments({ ...base, manquants: ["Contrat"] });
  assert.match(m, /il nous manque encore la signature des conditions de séjour\. Cela prend/);
  assert.doesNotMatch(m, /fiche de police/);
});

test("sans nom : pas d'espace avant la virgule", () => {
  const m = messageRelanceDocuments({ ...base, guestName: " ", manquants: ["Fiche police"] });
  assert.match(m, /^Bonjour,/);
});
