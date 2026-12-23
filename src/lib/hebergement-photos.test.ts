import test from "node:test";
import assert from "node:assert/strict";
import { adresseTelechargement, idAnnonceAirbnb, liensPhotos, photosDansPageAirbnb } from "./hebergement-photos.ts";

test("numéro d'annonce Airbnb : lien d'annonce, lien iCal ou numéro", () => {
  assert.equal(idAnnonceAirbnb("https://www.airbnb.fr/rooms/1234567890?check_in=2027-01-01"), "1234567890");
  assert.equal(idAnnonceAirbnb("https://www.airbnb.com/calendar/ical/987654321.ics?s=abc"), "987654321");
  assert.equal(idAnnonceAirbnb(" 55555555 "), "55555555");
  assert.equal(idAnnonceAirbnb("https://example.com"), null);
});

test("photos d'une page Airbnb : ordre gardé, sans doublon, sans photo de profil", () => {
  const p = (n: string, id = "42") => `https://a0.muscache.com/im/pictures/miso/Hosting-${id}/original/${n}.jpeg`;
  const html = `{"a":"${p("a")}?im_w=720","b":"${p("b").replace(/\//g, "\\u002F")}","c":"${p("a")}","u":"https://a0.muscache.com/im/pictures/user/x.jpg","d":"${p("c")}","autre":"${p("z", "99")}"}`;
  assert.deepEqual(photosDansPageAirbnb(html, "42"), [p("a"), p("b"), p("c")]);
  assert.deepEqual(photosDansPageAirbnb(html), [p("a"), p("b"), p("c"), p("z", "99")]);
});

test("photos d'une page Airbnb : numéro d'annonce en clair ou encodé, même annonce", () => {
  const clair = (n: string) => `https://a0.muscache.com/im/pictures/hosting/Hosting-42/original/${n}.jpeg`;
  const encode = (n: string, id = "42") => `https://a0.muscache.com/im/pictures/hosting/Hosting-${btoa(`StaySupplyListing:${id}`)}/original/${n}.jpeg`;
  const html = [clair("a"), encode("b"), clair("c"), encode("d"), encode("z", "99"), encode("a")].map((u) => `"${u}"`).join(",");
  assert.deepEqual(photosDansPageAirbnb(html, "42"), [clair("a"), encode("b"), clair("c"), encode("d")]);
});

test("liens collés : https seulement, pas de lien d'annonce ni d'adresse interne", () => {
  assert.deepEqual(liensPhotos("https://a.com/1.jpg\nhttp://a.com/2.jpg https://www.airbnb.fr/rooms/1 https://10.0.0.1/x.jpg\nhttps://a.com/1.jpg"), ["https://a.com/1.jpg"]);
});

test("téléchargement : 1 200 px sur le CDN Airbnb, inchangé ailleurs", () => {
  assert.equal(adresseTelechargement("https://a0.muscache.com/im/pictures/x.jpg?im_w=320"), "https://a0.muscache.com/im/pictures/x.jpg?im_w=1200");
  assert.equal(adresseTelechargement("https://a.com/1.jpg?v=2"), "https://a.com/1.jpg?v=2");
});
