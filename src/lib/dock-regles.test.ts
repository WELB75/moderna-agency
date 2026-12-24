import test from "node:test";
import assert from "node:assert/strict";
import { ajouterAuDock, deplacerDansDock, DOCK_MAX, nettoyerDock, retirerDuDock } from "./dock-regles.ts";

const dispo = ["/dashboard", "/calendrier", "/chat", "/devis", "/caisse", "/villas", "/personnel?onglet=carte"];
const defaut = ["/dashboard", "/calendrier", "/chat", "/devis", "/personnel?onglet=carte"];

test("sans choix enregistré : barre par défaut", () => {
  assert.deepEqual(nettoyerDock(null, dispo, defaut), defaut);
  assert.deepEqual(nettoyerDock("pas du json", dispo, defaut), defaut);
  assert.deepEqual(nettoyerDock('{"a":1}', dispo, defaut), defaut);
});

test("le choix enregistré est repris, nettoyé et plafonné", () => {
  assert.deepEqual(nettoyerDock('["/caisse","/villas"]', dispo, defaut), ["/caisse", "/villas"]);
  assert.deepEqual(nettoyerDock('["/caisse","/caisse","/page-inconnue",3,"/chat"]', dispo, defaut), ["/caisse", "/chat"]);
  assert.equal(nettoyerDock(JSON.stringify(dispo), dispo, defaut).length, DOCK_MAX);
});

test("une page non accessible au rôle n'apparaît jamais, même enregistrée", () => {
  assert.deepEqual(nettoyerDock('["/comptabilite","/chat"]', ["/chat"], defaut), ["/chat"]);
  assert.deepEqual(nettoyerDock(null, ["/chat"], defaut), ["/chat"]);
});

test("ajout, retrait, déplacement", () => {
  assert.deepEqual(ajouterAuDock(["/chat"], "/caisse"), ["/chat", "/caisse"]);
  assert.deepEqual(ajouterAuDock(["/chat"], "/chat"), ["/chat"]);
  assert.equal(ajouterAuDock(defaut, "/caisse").length, DOCK_MAX);
  assert.deepEqual(retirerDuDock(["/a", "/b"], "/a"), ["/b"]);
  assert.deepEqual(deplacerDansDock(["/a", "/b", "/c"], "/b", -1), ["/b", "/a", "/c"]);
  assert.deepEqual(deplacerDansDock(["/a", "/b"], "/a", -1), ["/a", "/b"]);
});
