// Présentation des services et des prix de l'espace voyageur (2026-12-08), six langues.
import { BAGAGES_INCLUS, SUPPLEMENT_BAGAGE_MAD, eurDepuisMad } from "@/lib/services-catalogue";
import type { Langue } from "@/lib/sejour/langue";

const N = BAGAGES_INCLUS;
const S = `${eurDepuisMad(SUPPLEMENT_BAGAGE_MAD)} € (${SUPPLEMENT_BAGAGE_MAD} MAD)`;

type TextesTarifs = {
  titre: string; bagagerie: string; cuisine: string; aLArrivee: string; auDepart: string; regle: string;
  choisir: string; choisi: string; total: string; envoyer: string; rienMaintenant: string; parJour: string;
  repas: string; coursesNonComprises: string; inclus: string;
};

export const TARIFS_TEXTES: Record<Langue, TextesTarifs> = {
  fr: { titre: "Nos services", bagagerie: "Bagagerie", cuisine: "Cuisinière", aLArrivee: "À l'arrivée", auDepart: "Au départ", regle: `Prix par trajet, ${N} bagages compris. Bagage en plus : ${S}.`, choisir: "Choisir", choisi: "Choisi", total: "Total", envoyer: "Envoyer ma demande", rienMaintenant: "Rien à payer maintenant : nous confirmons d'abord sur WhatsApp.", parJour: "par jour", repas: "Petit-déjeuner, déjeuner ou les deux, pour tout le groupe", coursesNonComprises: "Petit-déjeuner : formule au prix par personne. Déjeuner : courses non comprises", inclus: "Inclus" },
  en: { titre: "Our services", bagagerie: "Luggage", cuisine: "Cook", aLArrivee: "On arrival", auDepart: "On departure", regle: `Price per trip, ${N} bags included. Extra bag: ${S}.`, choisir: "Choose", choisi: "Selected", total: "Total", envoyer: "Send my request", rienMaintenant: "Nothing to pay now: we first confirm on WhatsApp.", parJour: "per day", repas: "Breakfast, lunch or both, for the whole group", coursesNonComprises: "Breakfast: set price per guest. Lunch: groceries not included", inclus: "Included" },
  es: { titre: "Nuestros servicios", bagagerie: "Equipaje", cuisine: "Cocinera", aLArrivee: "A la llegada", auDepart: "A la salida", regle: `Precio por trayecto, ${N} maletas incluidas. Maleta extra: ${S}.`, choisir: "Elegir", choisi: "Elegido", total: "Total", envoyer: "Enviar mi solicitud", rienMaintenant: "No paga nada ahora: primero confirmamos por WhatsApp.", parJour: "por día", repas: "Desayuno, almuerzo o ambos, para todo el grupo", coursesNonComprises: "Desayuno: precio por persona. Almuerzo: compra no incluida", inclus: "Incluido" },
  de: { titre: "Unsere Services", bagagerie: "Gepäck", cuisine: "Köchin", aLArrivee: "Bei Ankunft", auDepart: "Bei Abreise", regle: `Preis pro Fahrt, ${N} Gepäckstücke inklusive. Jedes weitere: ${S}.`, choisir: "Wählen", choisi: "Gewählt", total: "Gesamt", envoyer: "Anfrage senden", rienMaintenant: "Jetzt ist nichts zu zahlen: Wir bestätigen zuerst per WhatsApp.", parJour: "pro Tag", repas: "Frühstück, Mittagessen oder beides, für die ganze Gruppe", coursesNonComprises: "Frühstück: Preis pro Person. Mittagessen: Einkäufe nicht inklusive", inclus: "Inklusive" },
  it: { titre: "I nostri servizi", bagagerie: "Bagagli", cuisine: "Cuoca", aLArrivee: "All'arrivo", auDepart: "Alla partenza", regle: `Prezzo a tragitto, ${N} bagagli inclusi. Bagaglio extra: ${S}.`, choisir: "Scegli", choisi: "Scelto", total: "Totale", envoyer: "Invia la richiesta", rienMaintenant: "Nulla da pagare ora: prima confermiamo su WhatsApp.", parJour: "al giorno", repas: "Colazione, pranzo o entrambi, per tutto il gruppo", coursesNonComprises: "Colazione: prezzo a persona. Pranzo: spesa non inclusa", inclus: "Incluso" },
  pt: { titre: "Os nossos serviços", bagagerie: "Bagagem", cuisine: "Cozinheira", aLArrivee: "À chegada", auDepart: "À partida", regle: `Preço por trajeto, ${N} malas incluídas. Mala extra: ${S}.`, choisir: "Escolher", choisi: "Escolhido", total: "Total", envoyer: "Enviar o pedido", rienMaintenant: "Nada a pagar agora: primeiro confirmamos por WhatsApp.", parJour: "por dia", repas: "Pequeno-almoço, almoço ou ambos, para todo o grupo", coursesNonComprises: "Pequeno-almoço: preço por pessoa. Almoço: compras não incluídas", inclus: "Incluído" },
};
