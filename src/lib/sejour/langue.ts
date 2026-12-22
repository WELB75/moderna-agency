// Langues de l'espace voyageur (2026-12-08) : les mêmes six que les messages (lib/langues-envoi.ts).
export const LANGUES_SEJOUR = ["fr", "en", "es", "de", "it", "pt"] as const;
export type Langue = (typeof LANGUES_SEJOUR)[number];

export const LOCALE: Record<Langue, string> = { fr: "fr-FR", en: "en-GB", es: "es-ES", de: "de-DE", it: "it-IT", pt: "pt-PT" };

export function estLangue(l: string | null | undefined): l is Langue {
  return (LANGUES_SEJOUR as readonly string[]).includes(l ?? "");
}

// Libellés du catalogue (écrits en fr et en), retrouvés par leur version anglaise. Sans traduction,
// on affiche l'anglais.
type Autres = Record<"es" | "de" | "it" | "pt", string>;
const l = (es: string, de: string, it: string, pt: string): Autres => ({ es, de, it, pt });

const LIBELLES: Record<string, Autres> = {
  // Rubriques et accès rapides
  "For your arrival": l("Para su llegada", "Für Ihre Ankunft", "Per il vostro arrivo", "Para a sua chegada"),
  "For your departure": l("Para su salida", "Für Ihre Abreise", "Per la vostra partenza", "Para a sua partida"),
  "Luggage on arrival": l("Equipaje a la llegada", "Gepäck bei Ankunft", "Bagagli all'arrivo", "Bagagem à chegada"),
  "Luggage on departure": l("Equipaje a la salida", "Gepäck bei Abreise", "Bagagli alla partenza", "Bagagem à partida"),
  "Arrive hands-free: to plan before your flight.": l("Llegue con las manos libres: resérvelo antes de su vuelo.", "Ankommen ohne Koffer: vor dem Flug planen.", "Arrivate a mani libere: da prenotare prima del volo.", "Chegue de mãos livres: a reservar antes do voo."),
  "Enjoy your last day without suitcases.": l("Disfrute de su último día sin maletas.", "Genießen Sie Ihren letzten Tag ohne Koffer.", "Godetevi l'ultimo giorno senza valigie.", "Aproveite o último dia sem malas."),
  Luggage: l("Equipaje", "Gepäck", "Bagagli", "Bagagem"),
  "The cook": l("La cocinera", "Die Köchin", "La cuoca", "A cozinheira"),
  // Créneaux
  Morning: l("Mañana", "Morgens", "Mattina", "Manhã"),
  Noon: l("Mediodía", "Mittags", "Mezzogiorno", "Meio-dia"),
  Afternoon: l("Tarde", "Nachmittags", "Pomeriggio", "Tarde"),
  Evening: l("Noche", "Abends", "Sera", "Noite"),
  // Services bagages et cuisinière
  "Luggage delivered to the villa": l("Equipaje entregado en la villa", "Gepäck zur Villa geliefert", "Bagagli consegnati alla villa", "Bagagem entregue na villa"),
  "Secure luggage storage": l("Consigna segura de equipaje", "Sichere Gepäckaufbewahrung", "Deposito bagagli sicuro", "Guarda-bagagem seguro"),
  "Luggage kept, pick-up at our office": l("Equipaje guardado, recogida en nuestra oficina", "Gepäck verwahrt, Abholung in unserem Büro", "Bagagli custoditi, ritiro nel nostro ufficio", "Bagagem guardada, levantamento no nosso escritório"),
  "Luggage kept, delivered to the terminal": l("Equipaje guardado, entregado en la terminal", "Gepäck verwahrt, Übergabe am Terminal", "Bagagli custoditi, consegnati al terminal", "Bagagem guardada, entregue no terminal"),
  "We collect your luggage and deliver it to the villa. Photo on arrival.": l("Recogemos su equipaje y lo entregamos en la villa. Foto a la llegada.", "Wir holen Ihr Gepäck ab und bringen es zur Villa. Foto bei Ankunft.", "Ritiriamo i bagagli e li consegniamo alla villa. Foto all'arrivo.", "Recolhemos a bagagem e entregamo-la na villa. Foto à chegada."),
  "Kept in a secure office near the airport, then brought to the villa.": l("Guardado en una oficina segura junto al aeropuerto y luego llevado a la villa.", "In einem sicheren Büro am Flughafen verwahrt, dann zur Villa gebracht.", "Custoditi in un ufficio sicuro vicino all'aeroporto, poi portati alla villa.", "Guardada num escritório seguro junto ao aeroporto e depois levada para a villa."),
  "Collected at the villa, picked up at our office 2 min from the airport.": l("Recogido en la villa; usted lo retira en nuestra oficina a 2 min del aeropuerto.", "In der Villa abgeholt, Abholung in unserem Büro 2 Min. vom Flughafen.", "Ritirati alla villa, li riprendete nel nostro ufficio a 2 min dall'aeroporto.", "Recolhida na villa, levanta-a no nosso escritório a 2 min do aeroporto."),
  "Collected at the villa, handed to you at the terminal.": l("Recogido en la villa y entregado en la terminal.", "In der Villa abgeholt, Übergabe am Terminal.", "Ritirati alla villa e consegnati al terminal.", "Recolhida na villa e entregue no terminal."),
  "Cook — breakfast": l("Cocinera — desayuno", "Köchin — Frühstück", "Cuoca — colazione", "Cozinheira — pequeno-almoço"),
  "Cook — lunch": l("Cocinera — almuerzo", "Köchin — Mittagessen", "Cuoca — pranzo", "Cozinheira — almoço"),
  "Cook — breakfast & lunch": l("Cocinera — desayuno y almuerzo", "Köchin — Frühstück und Mittagessen", "Cuoca — colazione e pranzo", "Cozinheira — pequeno-almoço e almoço"),
  // Formules du petit-déjeuner (lib/formules-petit-dej.ts)
  Express: l("Exprés", "Express", "Express", "Expresso"),
  Moroccan: l("Marroquí", "Marokkanisch", "Marocchina", "Marroquino"),
  American: l("Americano", "Amerikanisch", "Americana", "Americano"),
  "2 pastries": l("2 piezas de bollería", "2 süße Gebäckstücke", "2 brioche o cornetti", "2 bolos folhados"),
  "fromage blanc with granola": l("queso fresco batido con granola", "Quark mit Granola", "formaggio fresco cremoso con granola", "queijo fresco batido com granola"),
  "tea or coffee": l("té o café", "Tee oder Kaffee", "tè o caffè", "chá ou café"),
  "orange juice": l("zumo de naranja", "Orangensaft", "spremuta d'arancia", "sumo de laranja"),
  "Moroccan bread": l("pan marroquí", "marokkanisches Brot", "pane marocchino", "pão marroquino"),
  omelette: l("tortilla francesa", "Omelett", "omelette", "omelete"),
  "fresh cheese": l("queso fresco", "Frischkäse", "formaggio fresco", "queijo fresco"),
  honey: l("miel", "Honig", "miele", "mel"),
  butter: l("mantequilla", "Butter", "burro", "manteiga"),
  "olive oil": l("aceite de oliva", "Olivenöl", "olio d'oliva", "azeite"),
  "mint tea": l("té a la menta", "Minztee", "tè alla menta", "chá de menta"),
  "2 eggs": l("2 huevos", "2 Eier", "2 uova", "2 ovos"),
  sausages: l("salchichas", "Würstchen", "salsicce", "salsichas"),
  "smoked turkey": l("pavo ahumado", "geräucherte Pute", "tacchino affumicato", "peru fumado"),
  "Edam cheese": l("queso de bola", "Edamer", "formaggio Edam", "queijo flamengo"),
  "small salad": l("ensalada pequeña", "kleiner Salat", "insalatina", "salada pequena"),
  olives: l("aceitunas", "Oliven", "olive", "azeitonas"),
  "Nutella pancake": l("tortita con Nutella", "Pancake mit Nutella", "pancake alla Nutella", "panqueca com Nutella"),
  "bread basket": l("cesta de pan", "Brotkorb", "cestino di pane", "cesto de pão"),
  "fruit salad": l("ensalada de frutas", "Obstsalat", "macedonia di frutta", "salada de fruta"),
  "vegetable plate with 2 eggs": l("plato de verduras con 2 huevos", "Gemüseteller mit 2 Eiern", "piatto di verdure con 2 uova", "prato de legumes com 2 ovos"),
  "avocado juice with dried fruit and nuts": l("zumo de aguacate con frutos secos", "Avocadosaft mit Trockenfrüchten und Nüssen", "succo di avocado con frutta secca", "sumo de abacate com frutos secos"),
  // Carte des repas
  "Crêpes or pancakes": l("Crepes o tortitas", "Crêpes oder Pancakes", "Crêpes o pancake", "Crepes ou panquecas"),
  Omelette: l("Tortilla francesa", "Omelett", "Omelette", "Omelete"),
  Jam: l("Mermelada", "Marmelade", "Marmellata", "Compota"),
  Butter: l("Mantequilla", "Butter", "Burro", "Manteiga"),
  Honey: l("Miel", "Honig", "Miele", "Mel"),
  Egg: l("Huevo", "Ei", "Uovo", "Ovo"),
  Cheese: l("Queso", "Käse", "Formaggio", "Queijo"),
  "Olive oil": l("Aceite de oliva", "Olivenöl", "Olio d'oliva", "Azeite"),
  "Mint tea": l("Té a la menta", "Minztee", "Tè alla menta", "Chá de menta"),
  "Fresh orange juice": l("Zumo de naranja natural", "Frisch gepresster Orangensaft", "Spremuta d'arancia", "Sumo de laranja natural"),
  "Glass of tea": l("Vaso de té", "Glas Tee", "Bicchiere di tè", "Copo de chá"),
  "Glass of orange juice": l("Vaso de zumo de naranja", "Glas Orangensaft", "Bicchiere di spremuta d'arancia", "Copo de sumo de laranja"),
  "Freshly squeezed": l("Recién exprimido", "Frisch gepresst", "Appena spremuta", "Espremido na hora"),
  "Flaky square flatbread, pan-fried": l("Crep hojaldrado, dorado a la plancha", "Blättriger Fladen, in der Pfanne gebacken", "Sfoglia dorata in padella", "Crepe folhado, dourado na frigideira"),
  "Spongy thousand-hole pancake": l("Crep de mil agujeros, esponjoso", "Weicher Pfannkuchen mit tausend Löchern", "Crêpe dai mille buchi, soffice", "Crepe dos mil buracos, fofo"),
  "Pan-fried semolina flatbread": l("Torta de sémola a la plancha", "Grießfladen aus der Pfanne", "Focaccina di semola in padella", "Pãozinho de sêmola na frigideira"),
  "Aubergine, tomato and garlic salad": l("Ensalada de berenjena, tomate y ajo", "Auberginen-Tomaten-Salat mit Knoblauch", "Insalata di melanzane, pomodoro e aglio", "Salada de beringela, tomate e alho"),
  "Cooked pepper and tomato salad": l("Ensalada cocida de pimientos y tomate", "Gekochter Paprika-Tomaten-Salat", "Insalata cotta di peperoni e pomodori", "Salada cozida de pimentos e tomate"),
  "Pancakes & flatbreads": l("Creps y tortas", "Pfannkuchen und Fladen", "Crêpe e focaccine", "Crepes e pãezinhos"),
  "Eggs & cheese": l("Huevos y queso", "Eier und Käse", "Uova e formaggio", "Ovos e queijo"),
  "Small pots": l("Tarritos", "Kleine Töpfchen", "Vasetti", "Potinhos"),
  "To spread or dip. 1 = one small pot.": l("Para untar o mojar. 1 = un tarrito.", "Zum Bestreichen oder Dippen. 1 = ein Töpfchen.", "Da spalmare o per intingere. 1 = un vasetto.", "Para barrar ou molhar. 1 = um potinho."),
  "Tea & juice": l("Té y zumo", "Tee und Saft", "Tè e spremuta", "Chá e sumo"),
  "By the glass, not by the pot. 1 = one glass.": l("Por vaso, no por tetera. 1 = un vaso.", "Im Glas, nicht in der Kanne. 1 = ein Glas.", "Al bicchiere, non in teiera. 1 = un bicchiere.", "Ao copo, não ao bule. 1 = um copo."),
  "Roast chicken (Jaj Mhamar)": l("Pollo asado (Jaj Mhamar)", "Brathähnchen (Jaj Mhamar)", "Pollo arrosto (Jaj Mhamar)", "Frango assado (Jaj Mhamar)"),
  "Lamb with prunes (Lham Bel Barkouk)": l("Cordero con ciruelas (Lham Bel Barkouk)", "Lamm mit Pflaumen (Lham Bel Barkouk)", "Agnello alle prugne (Lham Bel Barkouk)", "Borrego com ameixas (Lham Bel Barkouk)"),
  "Vegetable, chicken or beef tagine": l("Tajín de verduras, pollo o ternera", "Tajine mit Gemüse, Huhn oder Rind", "Tajine di verdure, pollo o manzo", "Tajine de legumes, frango ou vaca"),
  "Fish & chicken pastilla": l("Pastela de pescado y pollo", "Pastilla mit Fisch und Huhn", "Pastilla di pesce e pollo", "Pastilla de peixe e frango"),
  "Grilled chicken": l("Pollo a la parrilla", "Gegrilltes Hähnchen", "Pollo alla griglia", "Frango grelhado"),
  "Pasta bolognese": l("Pasta a la boloñesa", "Pasta Bolognese", "Pasta alla bolognese", "Massa à bolonhesa"),
  "Moroccan salad": l("Ensalada marroquí", "Marokkanischer Salat", "Insalata marocchina", "Salada marroquina"),
  Water: l("Agua", "Wasser", "Acqua", "Água"),
  "Single-storey villa: up to 8 guests — beyond that, €5 (55 MAD) per extra guest per stay.": l("Villa de una planta: máximo 8 personas; a partir de ahí, 5 € (55 MAD) por persona y estancia.", "Ebenerdige Villa: bis 8 Personen, darüber 5 € (55 MAD) pro Person und Aufenthalt.", "Villa su un piano: massimo 8 persone, oltre 5 € (55 MAD) a persona per soggiorno.", "Villa térrea: máximo 8 pessoas; acima disso, 5 € (55 MAD) por pessoa e por estadia."),
  "Two-storey villa: up to 10 guests — beyond that, €5 (55 MAD) per extra guest per day.": l("Villa de dos plantas: máximo 10 personas; a partir de ahí, 5 € (55 MAD) por persona y día.", "Zweistöckige Villa: bis 10 Personen, darüber 5 € (55 MAD) pro Person und Tag.", "Villa su due piani: massimo 10 persone, oltre 5 € (55 MAD) a persona al giorno.", "Villa de dois pisos: máximo 10 pessoas; acima disso, 5 € (55 MAD) por pessoa e por dia."),
};

export function tr(o: { fr: string; en: string }, langue: Langue): string {
  if (langue === "fr") return o.fr;
  if (langue === "en") return o.en;
  return LIBELLES[o.en]?.[langue] ?? o.en;
}
