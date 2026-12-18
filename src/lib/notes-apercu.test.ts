import test from "node:test";
import assert from "node:assert/strict";
import { apercuNote } from "./notes-apercu.ts";

test("les coordonnées et la réduction recopiées de l'espace voyageur ne font pas d'aperçu", () => {
  assert.equal(apercuNote("[Espace voyageur] WhatsApp +491700000000, e-mail a@b.de\n[Espace voyageur] Souhaite une réduction (A service of my choice)"), null);
  assert.equal(apercuNote("[Espace voyageur] Transfert depuis l'aéroport : refusé par le voyageur"), null);
  assert.equal(apercuNote(null), null);
  assert.equal(apercuNote("  \n "), null);
});

test("la note de l'équipe passe en premier, puis les services choisis sans le préfixe", () => {
  assert.equal(
    apercuNote("prévoir un lit bébé\n[Espace voyageur] Piscine chauffée : 3 jours (19/12, 20/12, 21/12), 2 pers. — en attente\n[Espace voyageur] WhatsApp +33600000000, pas d'e-mail"),
    "prévoir un lit bébé · Piscine chauffée : 3 jours (19/12, 20/12, 21/12), 2 pers. — en attente"
  );
  assert.equal(apercuNote("Client VIP"), "Client VIP");
});
