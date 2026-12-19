import test from "node:test";
import assert from "node:assert/strict";
import { peutRecevoir, notifDepuisActivite, palierRetardVol, nouveauxMessages, notifDepuisMessage, notifAnnonce, quandNotif } from "./notifications-regles.ts";

test("chacun selon son rôle : admin tout, manager son périmètre, prestataire et propriétaire rien", () => {
  assert.equal(peutRecevoir("admin", "tout", { typeLogement: "appartement" }), true);
  assert.equal(peutRecevoir("manager", "tout", { typeLogement: "villa" }), true);
  assert.equal(peutRecevoir("membre", "villas", { typeLogement: "appartement" }), false);
  assert.equal(peutRecevoir("manager", "appartements", { typeLogement: "appartement" }), true);
  assert.equal(peutRecevoir("manager", "appartements", { typeLogement: null }), true, "sans logement : toute l'équipe");
  assert.equal(peutRecevoir("prestataire", "tout", { typeLogement: "villa" }), false);
  assert.equal(peutRecevoir("proprietaire", "tout", {}), false);
  assert.equal(peutRecevoir(null, "tout", {}), false, "compte retiré de l'équipe");
});

const resa = { guestName: "Sandrine C", villaNom: "Villa Wimiliim", villaType: "villa" as const };
const id = "11111111-1111-4111-8111-111111111111";

test("espace voyageur : ce qui fait une notification", () => {
  const service = notifDepuisActivite({ reservationId: id, type: "service", titre: "Nouvelle demande de service", detail: "Quad et buggy : 1 jour (21/12), 4 pers." }, resa)!;
  assert.equal(service.titre, "Demande de service");
  assert.equal(service.corps, "Sandrine C · Wimiliim — Quad et buggy : 1 jour (21/12), 4 pers.");
  assert.equal(service.lien, "/demandes");
  assert.equal(service.typeLogement, "villa");
  assert.equal(notifDepuisActivite({ reservationId: id, type: "service", titre: "Demande de 4 services", detail: "Cuisinière — déjeuner : 2 jours" }, resa)!.titre, "Commande cuisinière");
  assert.equal(notifDepuisActivite({ reservationId: id, type: "service", titre: "Demande annulée par le voyageur", detail: "Cuisinière — déjeuner le 20/12" }, resa)!.titre, "Demande annulée par le voyageur");
  const paiement = notifDepuisActivite({ reservationId: id, type: "paiement", cle: "paiement-cs_1", titre: "Extras réglés en ligne", detail: "2 prestations payées par carte (600 MAD)" }, resa)!;
  assert.equal(paiement.cle, "voyageur-paiement-cs_1");
  assert.equal(paiement.lien, `/reservations/${id}`);
  const fiche = notifDepuisActivite({ reservationId: id, type: "fiche_police", cle: "fiche_police", titre: "Fiche de police terminée", detail: "5 / 5 voyageurs enregistrés" }, resa)!;
  assert.equal(fiche.cle, `fiche-terminee-${id}`);
});

test("espace voyageur : ce qui ne fait pas sonner le téléphone", () => {
  for (const e of [
    { type: "fiche_police", titre: "Fiche de police en cours", detail: "3 / 10 voyageurs enregistrés" },
    { type: "coordonnees", titre: "Coordonnées renseignées", detail: "WhatsApp +33600000000" },
    { type: "avantage", titre: "Code promo -10 % remis", detail: "SH10-XXXX" },
    { type: "proposition", titre: "Piscine chauffée : intéressé", detail: null },
    { type: "horaires", titre: "Horaires choisis", detail: "Arrivée 16h00, départ 10h00" },
  ]) {
    assert.equal(notifDepuisActivite({ reservationId: id, ...e }, resa), null, e.titre);
  }
});

test("vol en retard : une alerte par palier", () => {
  assert.equal(palierRetardVol(null), null);
  assert.equal(palierRetardVol(-10), null);
  assert.equal(palierRetardVol(29), null);
  assert.equal(palierRetardVol(30), 30);
  assert.equal(palierRetardVol(59), 30);
  assert.equal(palierRetardVol(60), 60);
  assert.equal(palierRetardVol(135), 120);
  assert.equal(palierRetardVol(185), 180);
});

test("messages : seulement les conversations nouvelles ou relancées", () => {
  const avant = [
    { key: "og:1", lastAt: 100, channel: "airbnb" },
    { key: "og:2", lastAt: 200, channel: "booking" },
  ];
  const apres = [
    { key: "og:1", lastAt: 100, channel: "airbnb" },
    { key: "og:2", lastAt: 250, channel: "booking", nom: "Dennis B", logement: "Villa Tania n°3" },
    { key: "og:3", lastAt: 300, channel: "airbnb", nom: null },
  ];
  const nouveaux = nouveauxMessages(avant, apres);
  assert.deepEqual(nouveaux.map((m) => m.key), ["og:2", "og:3"]);
  const n = notifDepuisMessage(nouveaux[0]);
  assert.equal(n.titre, "Message Booking.com à répondre");
  assert.equal(n.corps, "Dennis B · Tania n°3");
  assert.equal(n.cle, "message-og:2-250");
  assert.equal(notifDepuisMessage(nouveaux[1]).corps, "Un voyageur");
  assert.deepEqual(nouveauxMessages(apres, apres), []);
});

test("heure compacte (heure du Maroc)", () => {
  const maintenant = new Date("2026-12-18T19:30:00Z");
  assert.equal(quandNotif("2026-12-18T16:12:00Z", maintenant), "16:12");
  assert.equal(quandNotif("2026-12-17T23:59:00Z", maintenant), "hier 23:59");
  assert.equal(quandNotif("2026-12-10T10:00:00Z", maintenant), "10/12");
});

test("annonce à l'équipe : texte nettoyé, toute l'équipe, rien si vide", () => {
  const n = notifAnnonce("  Test   Moderna\nMatalane ", "Kamel Paris")!;
  assert.equal(n.categorie, "annonce");
  assert.equal(n.titre, "Annonce de Kamel");
  assert.equal(n.corps, "Test Moderna Matalane");
  assert.equal(n.typeLogement, null, "sans logement : villas et appartements la reçoivent");
  assert.equal(peutRecevoir("manager", "appartements", n), true);
  assert.equal(peutRecevoir("proprietaire", "tout", n), false);
  assert.equal(notifAnnonce("x", null)!.titre, "Annonce à l'équipe");
  assert.equal(notifAnnonce("   \n ", "Kamel"), null);
  assert.equal(notifAnnonce("a".repeat(500), "Kamel")!.corps.length, 200);
});
