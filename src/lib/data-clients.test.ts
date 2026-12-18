import test from "node:test";
import assert from "node:assert/strict";
import { regrouperClients, emailReel, cleTelephone, paysDepuisPlateforme, paysDepuisTelephone, filtrerClients, lireFiltres, lienData, synthese, clientsEnCsv, PAYS_INCONNU, type SejourData } from "./data-clients.ts";

const sejour = (s: Partial<SejourData>): SejourData => ({
  reservationId: Math.random().toString(36).slice(2),
  guestName: "Client Test",
  telephone: null,
  email: null,
  whatsappVoyageur: null,
  emailVoyageur: null,
  checkIn: "2026-05-01T15:00:00.000Z",
  checkOut: "2026-05-05T11:00:00.000Z",
  voyageurs: 4,
  canal: "Airbnb",
  logement: "Villa Tania",
  typeLogement: "villa",
  paysPlateforme: null,
  langue: null,
  loyer: 1000,
  devise: "EUR",
  ...s,
});
const maintenant = new Date("2026-12-18T18:00:00Z");

test("les adresses relais des plateformes ne sont pas des e-mails", () => {
  assert.equal(emailReel("abc123@guest.booking.com"), null);
  assert.equal(emailReel("x-y@guest.airbnb.com"), null);
  assert.equal(emailReel("  Jean.Dupont@Gmail.com "), "jean.dupont@gmail.com");
  assert.equal(emailReel("pas un mail"), null);
  assert.equal(emailReel(null), null);
});

test("un numéro se reconnaît sous toutes ses écritures", () => {
  assert.equal(cleTelephone("+33 6 12 34 56 78"), cleTelephone("0612345678"));
  assert.equal(cleTelephone("0033612345678"), "612345678");
  assert.equal(cleTelephone("1234"), null);
  assert.equal(cleTelephone("0600000000"), null, "numéro bouche-trou");
  assert.equal(cleTelephone("+33123456789"), null, "numéro bouche-trou");
});

test("pays : plateforme d'abord, indicatif sinon, jamais deviné sur un numéro local", () => {
  assert.deepEqual(paysDepuisPlateforme("fr"), { code: "FR", nom: "France" });
  assert.deepEqual(paysDepuisPlateforme("UK"), { code: "GB", nom: "Royaume-Uni" });
  assert.deepEqual(paysDepuisPlateforme("Netherlands"), { code: "NL", nom: "Pays-Bas" });
  assert.equal(paysDepuisPlateforme(""), null);
  assert.equal(paysDepuisPlateforme("zz"), null);
  assert.deepEqual(paysDepuisTelephone("+212 661 757 246"), { code: "MA", nom: "Maroc" });
  assert.deepEqual(paysDepuisTelephone("0032477135004"), { code: "BE", nom: "Belgique" });
  assert.deepEqual(paysDepuisTelephone("33681818100"), { code: "FR", nom: "France" });
  assert.equal(paysDepuisTelephone("+1 415 555 0100")?.nom, "États-Unis / Canada");
  assert.equal(paysDepuisTelephone("0612345678"), null);
  assert.equal(paysDepuisTelephone("@pseudo.wa"), null);
});

test("même numéro ou même e-mail = un seul client, avec ses séjours cumulés", () => {
  const clients = regrouperClients(
    [
      sejour({ guestName: "Dupont Jean", telephone: "0612345678", checkIn: "2025-08-01T15:00:00Z", checkOut: "2025-08-08T11:00:00Z", logement: "Villa Sofya", canal: "Booking.com", paysPlateforme: "fr", loyer: 2100 }),
      sejour({ guestName: "Jean Dupont", telephone: "+33 6 12 34 56 78", email: "jean@gmail.com", checkIn: "2026-05-01T15:00:00Z", checkOut: "2026-05-05T11:00:00Z" }),
      sejour({ guestName: "J. Dupont", email: "JEAN@gmail.com", checkIn: "2026-10-10T15:00:00Z", checkOut: "2026-10-12T11:00:00Z", logement: "Mya cosy", typeLogement: "appartement", canal: null, loyer: 1500, devise: "MAD" }),
      sejour({ guestName: "Autre Client", telephone: "+32477135004", email: "relais@guest.booking.com" }),
    ],
    maintenant
  );
  assert.equal(clients.length, 2);
  const jean = clients.find((c) => c.nbSejours === 3)!;
  assert.equal(jean.nom, "J. Dupont", "le nom de la réservation la plus récente");
  assert.equal(jean.telephone, "+33 6 12 34 56 78");
  assert.equal(jean.email, "jean@gmail.com");
  assert.equal(jean.pays, "France");
  assert.equal(jean.paysOrigine, "plateforme");
  assert.equal(jean.nbNuits, 7 + 4 + 2);
  assert.deepEqual(jean.types, ["appartement", "villa"]);
  assert.deepEqual(jean.logements, ["Mya cosy", "Villa Tania", "Villa Sofya"]);
  assert.deepEqual(jean.canaux, ["direct", "airbnb", "booking"]);
  assert.deepEqual(jean.annees, [2026, 2025]);
  assert.equal(jean.totalEur, 3100);
  assert.equal(jean.totalMad, 1500);
  assert.equal(jean.statut, "ancien");
  const autre = clients.find((c) => c.nbSejours === 1)!;
  assert.equal(autre.email, null, "adresse relais écartée");
  assert.equal(autre.pays, "Belgique");
  assert.equal(autre.paysOrigine, "numero");
});

test("les coordonnées données par le voyageur dans son espace priment", () => {
  const [c] = regrouperClients([sejour({ telephone: "0600000000", email: "x@guest.airbnb.com", whatsappVoyageur: "+31653197621", emailVoyageur: "vrai@mail.nl" })], maintenant);
  assert.equal(c.telephone, "+31653197621");
  assert.equal(c.email, "vrai@mail.nl");
  assert.equal(c.pays, "Pays-Bas");
});

test("sans numéro ni e-mail : regroupé par nom exact seulement", () => {
  const clients = regrouperClients([sejour({ guestName: "Éric Martin" }), sejour({ guestName: "eric  martin", checkIn: "2026-06-01T15:00:00Z", checkOut: "2026-06-03T11:00:00Z" }), sejour({ guestName: "Eric Martinez" })], maintenant);
  assert.deepEqual(clients.map((c) => c.nbSejours).sort(), [1, 2]);
});

test("statut : sur place, à venir, ancien", () => {
  const statut = (checkIn: string, checkOut: string) => regrouperClients([sejour({ checkIn, checkOut })], maintenant)[0].statut;
  assert.equal(statut("2026-12-16T15:00:00Z", "2026-12-20T11:00:00Z"), "sur-place");
  assert.equal(statut("2026-12-25T15:00:00Z", "2026-12-30T11:00:00Z"), "a-venir");
  assert.equal(statut("2026-01-01T15:00:00Z", "2026-01-05T11:00:00Z"), "ancien");
});

const base = regrouperClients(
  [
    sejour({ guestName: "Alice Durand", telephone: "+33612457890", email: "alice@mail.fr", paysPlateforme: "FR" }),
    sejour({ guestName: "Alice Durand", telephone: "+33612457890", checkIn: "2025-03-01T15:00:00Z", checkOut: "2025-03-04T11:00:00Z" }),
    sejour({ guestName: "Bob Smith", telephone: "+447700900123", canal: "Booking.com", logement: "Nina cosy", typeLogement: "appartement" }),
    sejour({ guestName: "Carla Sans Numéro", canal: "Direct", checkIn: "2024-07-01T15:00:00Z", checkOut: "2024-07-08T11:00:00Z" }),
  ],
  maintenant
);

test("filtres : type, canal, pays, année, contact, fidèles, recherche", () => {
  const f = (p: Record<string, string>) => filtrerClients(base, lireFiltres(p)).map((c) => c.nom.split(" ")[0]).sort();
  assert.deepEqual(f({}), ["Alice", "Bob", "Carla"]);
  assert.deepEqual(f({ type: "appartement" }), ["Bob"]);
  assert.deepEqual(f({ canal: "booking" }), ["Bob"]);
  assert.deepEqual(f({ pays: "France" }), ["Alice"]);
  assert.deepEqual(f({ pays: PAYS_INCONNU }), ["Carla"]);
  assert.deepEqual(f({ annee: "2024" }), ["Carla"]);
  assert.deepEqual(f({ contact: "email" }), ["Alice"]);
  assert.deepEqual(f({ contact: "sans-telephone" }), ["Carla"]);
  assert.deepEqual(f({ fideles: "1" }), ["Alice"]);
  assert.deepEqual(f({ q: "durand" }), ["Alice"]);
  assert.deepEqual(f({ q: "07700 900" }), ["Bob"]);
  assert.deepEqual(f({ q: "nina" }), ["Bob"]);
  assert.deepEqual(f({ type: "n'importe quoi", annee: "abc" }), ["Alice", "Bob", "Carla"]);
  assert.equal(filtrerClients(base, lireFiltres({ tri: "sejours" }))[0].nom, "Alice Durand");
  assert.equal(filtrerClients(base, lireFiltres({ tri: "nom" }))[2].nom, "Carla Sans Numéro");
});

test("lien : seuls les filtres actifs s'écrivent", () => {
  assert.equal(lienData(lireFiltres({})), "/data");
  assert.equal(lienData({ ...lireFiltres({ type: "villa", pays: "France" }), page: 2 }), "/data?type=villa&pays=France&page=2");
  assert.equal(lienData(lireFiltres({ fideles: "1", tri: "nom" }), "/data/export"), "/data/export?fideles=1&tri=nom");
});

test("synthèse", () => {
  const s = synthese(base);
  assert.equal(s.clients, 3);
  assert.equal(s.sejours, 4);
  assert.equal(s.avecTelephone, 2);
  assert.equal(s.avecEmail, 1);
  assert.equal(s.fideles, 1);
  assert.equal(s.villas, 2);
  assert.equal(s.appartements, 1);
  assert.deepEqual(s.pays, [{ nom: "France", clients: 1 }, { nom: "Royaume-Uni", clients: 1 }]);
  assert.equal(s.paysInconnu, 1);
  assert.deepEqual(s.annees, [2026, 2025, 2024]);
});

test("export : séparateur point-virgule, numéros prêts à l'envoi, formules neutralisées", () => {
  const csv = clientsEnCsv(regrouperClients([sejour({ guestName: "=HYPERLINK(\"x\")", telephone: "+33 6 12 45 78 90", email: "a@b.fr", logement: "Villa; Tania" })], maintenant));
  const [entetes, ligne] = csv.replace("\ufeff", "").trim().split("\r\n");
  assert.ok(entetes.startsWith("Nom;Téléphone / WhatsApp;E-mail;Pays"));
  assert.ok(ligne.startsWith(`"'=HYPERLINK(""x"")";+33612457890;a@b.fr;France;Indicatif du numéro`), ligne);
  assert.ok(ligne.includes(`"Villa; Tania"`));
});
