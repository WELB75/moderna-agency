// Cuisinière : es, de, it, pt (fr et en sont dans components/app/carte-cuisiniere.tsx).
import { TARIF_CUISINIERE_JOUR_MAD } from "@/lib/services-catalogue";
import type { CommandeCuisine } from "@/components/app/carte-cuisiniere";

const resume = (pd: string, dej: string, j: string, a: string, pers: string) => (c: CommandeCuisine) =>
  [c.petitDej.actif ? `${pd} ${c.petitDej.jours.length} ${j} ${a} ${c.petitDej.heure}` : "", c.dejeuner.actif ? `${dej} ${c.dejeuner.jours.length} ${j} ${a} ${c.dejeuner.heure}` : ""].filter(Boolean).join(" · ") + ` · ${c.nb} ${pers}`;

export const CUISINE_ES = {
  titre: "La cocinera", inclus: "Incluida en su estancia", inclusTexte: "La cocinera está incluida: solo paga la compra.", prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / día`, prixTexte: "para todo el grupo: desayuno, almuerzo o ambos.",
  coursesTitre: "Almuerzo y bebidas: compra a su cargo", coursesTexte: "Dos opciones, usted elige:", coursesMoi: "Hago yo la compra", coursesMoiTexte: "Usted compra los ingredientes y la cocinera cocina.", coursesCoursier: "Se encarga nuestro recadero", coursesCoursierTexte: "Hace la compra por usted: usted paga la compra y su envío.",
  petitDej: "Desayuno", dejeuner: "Almuerzo", jours: "¿Qué días?", heure: "¿A qué hora?", tousLesJours: "Toda la estancia", personnes: "Personas", composer: "Elija su desayuno", composerTexte: "Precio por persona y día, compra incluida. Puede combinar varios.", cafes: "¿Cuántos cafés?", cafesTexte: (the: number, cafe: number) => `Té: ${the} · Café: ${cafe}`, manqueFormule: "Elija una fórmula de desayuno.", photos: "Fotos ilustrativas:",
  plat: "Plato principal", platTexte: "Un solo plato por día, servido con una entrada.", memePlat: "El mismo cada día", platParJour: "Un plato distinto cada día", choisirPlat: "Elegir el plato…", accomp: "Guarniciones", accompTexte: (nb: number) => `Una por persona: ${nb} a elegir.`, boissons: "Bebidas", boissonsTexte: "A su gusto, para toda la estancia.",
  note: "¿Algo más? Alergias, niños, dieta… (opcional)", composerBtn: "Componer mis comidas", ajouter: "Añadir a mi solicitud", ajoute: "Añadido a su solicitud", modifier: "Modificar", retirer: "Quitar",
  manqueRepas: "Elija al menos una comida.", manqueJoursPd: "Elija los días del desayuno.", manqueJoursDej: "Elija los días del almuerzo.", manquePlat: "Elija el plato principal de cada día de almuerzo.", resume: resume("Desayuno", "Almuerzo", "d", "a las", "pers."),
};

export const CUISINE_DE: typeof CUISINE_ES = {
  titre: "Die Köchin", inclus: "In Ihrem Aufenthalt enthalten", inclusTexte: "Die Köchin ist inklusive: Sie zahlen nur die Einkäufe.", prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / Tag`, prixTexte: "für die ganze Gruppe: Frühstück, Mittagessen oder beides.",
  coursesTitre: "Mittagessen und Getränke: Einkäufe auf Ihre Kosten", coursesTexte: "Zwei Möglichkeiten, Sie wählen:", coursesMoi: "Ich kaufe selbst ein", coursesMoiTexte: "Sie kaufen die Zutaten, die Köchin kocht.", coursesCoursier: "Unser Bote übernimmt", coursesCoursierTexte: "Er kauft für Sie ein: Sie zahlen Einkäufe und Liefergebühr.",
  petitDej: "Frühstück", dejeuner: "Mittagessen", jours: "Welche Tage?", heure: "Um wie viel Uhr?", tousLesJours: "Ganzer Aufenthalt", personnes: "Personen", composer: "Wählen Sie Ihr Frühstück", composerTexte: "Preis pro Person und Tag, Einkäufe inklusive. Sie können mehrere kombinieren.", cafes: "Wie viele Kaffees?", cafesTexte: (the: number, cafe: number) => `Tee: ${the} · Kaffee: ${cafe}`, manqueFormule: "Wählen Sie ein Frühstück.", photos: "Beispielfotos:",
  plat: "Hauptgericht", platTexte: "Ein Gericht pro Tag, mit Vorspeise.", memePlat: "Jeden Tag dasselbe", platParJour: "Jeden Tag ein anderes", choisirPlat: "Gericht wählen…", accomp: "Beilagen", accompTexte: (nb: number) => `Eine pro Person: ${nb} wählen.`, boissons: "Getränke", boissonsTexte: "Nach Wunsch, für den ganzen Aufenthalt.",
  note: "Noch etwas? Allergien, Kinder, Ernährung… (optional)", composerBtn: "Mahlzeiten zusammenstellen", ajouter: "Zur Anfrage hinzufügen", ajoute: "Zur Anfrage hinzugefügt", modifier: "Ändern", retirer: "Entfernen",
  manqueRepas: "Wählen Sie mindestens eine Mahlzeit.", manqueJoursPd: "Wählen Sie die Frühstückstage.", manqueJoursDej: "Wählen Sie die Mittagessenstage.", manquePlat: "Wählen Sie das Hauptgericht für jeden Mittagessenstag.", resume: resume("Frühstück", "Mittagessen", "T.", "um", "Pers."),
};

export const CUISINE_IT: typeof CUISINE_ES = {
  titre: "La cuoca", inclus: "Inclusa nel soggiorno", inclusTexte: "La cuoca è inclusa: pagate solo la spesa.", prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / giorno`, prixTexte: "per tutto il gruppo: colazione, pranzo o entrambi.",
  coursesTitre: "Pranzo e bevande: spesa a vostro carico", coursesTexte: "Due possibilità, scegliete voi:", coursesMoi: "Faccio io la spesa", coursesMoiTexte: "Comprate gli ingredienti, la cuoca cucina.", coursesCoursier: "Ci pensa il nostro fattorino", coursesCoursierTexte: "Fa la spesa per voi: pagate la spesa e la consegna.",
  petitDej: "Colazione", dejeuner: "Pranzo", jours: "Quali giorni?", heure: "A che ora?", tousLesJours: "Tutto il soggiorno", personnes: "Persone", composer: "Scegliete la colazione", composerTexte: "Prezzo a persona e al giorno, spesa inclusa. Potete combinarne diverse.", cafes: "Quanti caffè?", cafesTexte: (the: number, cafe: number) => `Tè: ${the} · Caffè: ${cafe}`, manqueFormule: "Scegliete una colazione.", photos: "Foto illustrative:",
  plat: "Piatto principale", platTexte: "Un solo piatto al giorno, servito con un antipasto.", memePlat: "Lo stesso ogni giorno", platParJour: "Un piatto diverso al giorno", choisirPlat: "Scegli il piatto…", accomp: "Contorni", accompTexte: (nb: number) => `Uno a persona: ${nb} da scegliere.`, boissons: "Bevande", boissonsTexte: "A piacere, per tutto il soggiorno.",
  note: "Altro? Allergie, bambini, dieta… (facoltativo)", composerBtn: "Componi i miei pasti", ajouter: "Aggiungi alla richiesta", ajoute: "Aggiunto alla richiesta", modifier: "Modifica", retirer: "Rimuovi",
  manqueRepas: "Scegliete almeno un pasto.", manqueJoursPd: "Scegliete i giorni della colazione.", manqueJoursDej: "Scegliete i giorni del pranzo.", manquePlat: "Scegliete il piatto principale per ogni giorno di pranzo.", resume: resume("Colazione", "Pranzo", "g.", "alle", "pers."),
};

export const CUISINE_PT: typeof CUISINE_ES = {
  titre: "A cozinheira", inclus: "Incluída na estadia", inclusTexte: "A cozinheira está incluída: paga apenas as compras.", prix: `${TARIF_CUISINIERE_JOUR_MAD} MAD / dia`, prixTexte: "para todo o grupo: pequeno-almoço, almoço ou ambos.",
  coursesTitre: "Almoço e bebidas: compras por sua conta", coursesTexte: "Duas opções, à sua escolha:", coursesMoi: "Eu faço as compras", coursesMoiTexte: "Compra os ingredientes e a cozinheira cozinha.", coursesCoursier: "O nosso estafeta trata", coursesCoursierTexte: "Faz as compras por si: paga as compras e a entrega.",
  petitDej: "Pequeno-almoço", dejeuner: "Almoço", jours: "Que dias?", heure: "A que horas?", tousLesJours: "Toda a estadia", personnes: "Pessoas", composer: "Escolha o pequeno-almoço", composerTexte: "Preço por pessoa e por dia, compras incluídas. Pode combinar vários.", cafes: "Quantos cafés?", cafesTexte: (the: number, cafe: number) => `Chá: ${the} · Café: ${cafe}`, manqueFormule: "Escolha um pequeno-almoço.", photos: "Fotos ilustrativas:",
  plat: "Prato principal", platTexte: "Um só prato por dia, servido com uma entrada.", memePlat: "O mesmo todos os dias", platParJour: "Um prato diferente por dia", choisirPlat: "Escolher o prato…", accomp: "Acompanhamentos", accompTexte: (nb: number) => `Um por pessoa: ${nb} a escolher.`, boissons: "Bebidas", boissonsTexte: "À vontade, para toda a estadia.",
  note: "Algo mais? Alergias, crianças, dieta… (opcional)", composerBtn: "Compor as refeições", ajouter: "Adicionar ao pedido", ajoute: "Adicionado ao pedido", modifier: "Alterar", retirer: "Retirar",
  manqueRepas: "Escolha pelo menos uma refeição.", manqueJoursPd: "Escolha os dias do pequeno-almoço.", manqueJoursDej: "Escolha os dias do almoço.", manquePlat: "Escolha o prato principal de cada dia de almoço.", resume: resume("Pequeno-almoço", "Almoço", "d", "às", "pess."),
};
