// Carte (bagagerie) : es, de, it, pt (fr et en sont dans components/app/carte-voyageur.tsx).
// Les textes des services masqués (activités, devis) restent courts.
import { BAGAGES_INCLUS, SUPPLEMENT_BAGAGE_MAD } from "@/lib/services-catalogue";

export const CARTE_ES = {
  titre: "La carta", intro: "Elija; confirmamos cada solicitud por WhatsApp.", mesDemandes: "Mis solicitudes", modifier: "Modificar", annuler: "Cancelar", annulerConfirm: "¿Cancelar esta solicitud?", enregistrer: "Guardar", fermer: "Cerrar",
  modifiee: "Solicitud modificada, la confirmaremos de nuevo.", annulee: "Solicitud cancelada.", statuts: { demandee: "Pendiente", confirmee: "Confirmada", refusee: "No disponible", terminee: "Terminada" },
  parJour: "por día", parPers: "/ pers.", des: "desde", offert: "Gratis", devis: "Bajo presupuesto", quelsJours: "¿Qué días?", tousLesJours: "Toda la estancia", jour: "Día", heure: "Hora", flexible: "Flexible", personnes: "Personas", note: "¿Algo más? (opcional)",
  vol: "Número de vuelo (ej. AT 801)", taillePetit: "Pequeño", tailleMoyen: "Medianos", tailleGrand: "Grandes", tailleNote: "¿Cuántas maletas? Pequeño: bolso, cabina. Las maletas deben ir cerradas.",
  conditionsTitre: "Condiciones del servicio de equipaje",
  conditions: ["Este servicio lo realiza únicamente nuestro equipo. Su chófer no puede recoger el equipaje: es nuestra condición, para evitar robos o pérdidas.", "Nunca lo abrimos en el aeropuerto. Lleve consigo los objetos de valor: documentos, dinero, joyas, ordenador, medicamentos.", "Cada bulto se cuenta, etiqueta y fotografía al recogerlo y al entregarlo. Verá la foto en su espacio."],
  conditionsResume: "Nuestro equipo se encarga de todo: sin chófer externo y nada se abre en el aeropuerto. Lleve sus objetos de valor consigo.", conditionsLire: "Leer las condiciones", conditionsAccepte: "He leído y acepto estas condiciones",
  manqueBagages: "Para el equipaje: número de vuelo, número de maletas y aceptación de las condiciones.", photoBagages: "Foto de su equipaje", heureVol: "Hora de su vuelo", heurePrise: "Hora de recogida en la villa", codeRetrait: "Código de recogida", auBureau: "Su equipaje está en nuestra oficina", voirBureau: "Ver la oficina en el mapa", remis: "Equipaje entregado",
  conditionsDepart: ["Este servicio lo realiza únicamente nuestro equipo.", "Lleve consigo los objetos de valor: pasaporte, billetes, dinero, joyas, ordenador, medicamentos.", "Cada bulto se cuenta, etiqueta y fotografía al recogerlo. Solo se entrega con su código de recogida."],
  conditionsDepartResume: "Equipaje etiquetado, fotografiado y entregado con código. Lleve sus objetos de valor consigo.", manqueDepart: "Para el equipaje: número y hora del vuelo, número de maletas y aceptación de las condiciones.",
  bagagesInclus: `${BAGAGES_INCLUS} maletas incluidas · +${SUPPLEMENT_BAGAGE_MAD} MAD por maleta adicional`, ajouter: "Añadir", retirer: "Quitar", ajoute: "Añadido", selection: (n: number) => `${n} solicitud${n > 1 ? "es" : ""}`, envoyer: "Enviar", envoi: "Enviando…",
  manque: "Elija al menos un día para cada servicio.", recu: "Solicitud enviada", recuTexte: "¡Gracias! Le responderemos por WhatsApp para confirmar.", autre: "Hacer otra solicitud", erreur: "Ha ocurrido un error, inténtelo de nuevo.", prixNote: "Otros servicios bajo petición por WhatsApp.", surDemande: "Precio a consultar",
  pers: (n: number) => `${n} pers.`, nbJours: (n: number) => `${n} día${n > 1 ? "s" : ""}`,
};

export const CARTE_DE: typeof CARTE_ES = {
  titre: "Die Karte", intro: "Wählen Sie aus, wir bestätigen jede Anfrage per WhatsApp.", mesDemandes: "Meine Anfragen", modifier: "Ändern", annuler: "Stornieren", annulerConfirm: "Diese Anfrage stornieren?", enregistrer: "Speichern", fermer: "Schließen",
  modifiee: "Anfrage geändert, wir bestätigen sie erneut.", annulee: "Anfrage storniert.", statuts: { demandee: "Offen", confirmee: "Bestätigt", refusee: "Nicht verfügbar", terminee: "Erledigt" },
  parJour: "pro Tag", parPers: "/ Pers.", des: "ab", offert: "Kostenlos", devis: "Auf Anfrage", quelsJours: "Welche Tage?", tousLesJours: "Ganzer Aufenthalt", jour: "Tag", heure: "Uhrzeit", flexible: "Flexibel", personnes: "Personen", note: "Noch etwas? (optional)",
  vol: "Flugnummer (z. B. AT 801)", taillePetit: "Klein", tailleMoyen: "Mittel", tailleGrand: "Groß", tailleNote: "Wie viele Gepäckstücke? Klein: Tasche, Handgepäck. Koffer müssen geschlossen sein.",
  conditionsTitre: "Bedingungen des Gepäckservice",
  conditions: ["Diesen Service übernimmt ausschließlich unser Team. Ihr eigener Fahrer darf das Gepäck nicht abholen: Das ist unsere Bedingung, um Diebstahl oder Verlust zu vermeiden.", "Wir öffnen nie Gepäck am Flughafen. Behalten Sie Wertsachen bei sich: Dokumente, Geld, Schmuck, Laptop, Medikamente.", "Jedes Gepäckstück wird bei Abholung und Übergabe gezählt, etikettiert und fotografiert. Das Foto sehen Sie in Ihrem Bereich."],
  conditionsResume: "Unser Team kümmert sich um alles: kein fremder Fahrer, nichts wird am Flughafen geöffnet. Behalten Sie Wertsachen bei sich.", conditionsLire: "Bedingungen lesen", conditionsAccepte: "Ich habe die Bedingungen gelesen und akzeptiere sie",
  manqueBagages: "Für das Gepäck: Flugnummer, Anzahl der Gepäckstücke und Zustimmung zu den Bedingungen.", photoBagages: "Foto Ihres Gepäcks", heureVol: "Ihre Abflugzeit", heurePrise: "Abholzeit an der Villa", codeRetrait: "Abholcode", auBureau: "Ihr Gepäck ist in unserem Büro", voirBureau: "Büro auf der Karte ansehen", remis: "Gepäck übergeben",
  conditionsDepart: ["Diesen Service übernimmt ausschließlich unser Team.", "Behalten Sie Wertsachen bei sich: Pass, Tickets, Geld, Schmuck, Laptop, Medikamente.", "Jedes Gepäckstück wird bei der Abholung gezählt, etikettiert und fotografiert. Herausgabe nur gegen Ihren Abholcode."],
  conditionsDepartResume: "Gepäck etikettiert, fotografiert und nur gegen Code übergeben. Behalten Sie Wertsachen bei sich.", manqueDepart: "Für das Gepäck: Flugnummer und Abflugzeit, Anzahl der Gepäckstücke und Zustimmung zu den Bedingungen.",
  bagagesInclus: `${BAGAGES_INCLUS} Gepäckstücke inklusive · +${SUPPLEMENT_BAGAGE_MAD} MAD je weiteres`, ajouter: "Hinzufügen", retirer: "Entfernen", ajoute: "Hinzugefügt", selection: (n: number) => `${n} Anfrage${n > 1 ? "n" : ""}`, envoyer: "Senden", envoi: "Wird gesendet…",
  manque: "Wählen Sie für jede Leistung mindestens einen Tag.", recu: "Anfrage gesendet", recuTexte: "Danke! Wir melden uns per WhatsApp zur Bestätigung.", autre: "Weitere Anfrage stellen", erreur: "Ein Fehler ist aufgetreten, bitte erneut versuchen.", prixNote: "Weitere Leistungen auf Anfrage per WhatsApp.", surDemande: "Preis auf Anfrage",
  pers: (n: number) => `${n} Pers.`, nbJours: (n: number) => `${n} Tag${n > 1 ? "e" : ""}`,
};

export const CARTE_IT: typeof CARTE_ES = {
  titre: "Il menu", intro: "Scegliete, confermiamo ogni richiesta su WhatsApp.", mesDemandes: "Le mie richieste", modifier: "Modifica", annuler: "Annulla", annulerConfirm: "Annullare questa richiesta?", enregistrer: "Salva", fermer: "Chiudi",
  modifiee: "Richiesta modificata, la riconfermeremo.", annulee: "Richiesta annullata.", statuts: { demandee: "In attesa", confirmee: "Confermata", refusee: "Non disponibile", terminee: "Conclusa" },
  parJour: "al giorno", parPers: "/ pers.", des: "da", offert: "Gratis", devis: "Su preventivo", quelsJours: "Quali giorni?", tousLesJours: "Tutto il soggiorno", jour: "Giorno", heure: "Orario", flexible: "Flessibile", personnes: "Persone", note: "Altro da segnalare? (facoltativo)",
  vol: "Numero del volo (es. AT 801)", taillePetit: "Piccolo", tailleMoyen: "Medi", tailleGrand: "Grandi", tailleNote: "Quanti bagagli? Piccolo: borsa, bagaglio a mano. Le valigie devono essere chiuse.",
  conditionsTitre: "Condizioni del servizio bagagli",
  conditions: ["Il servizio è svolto solo dal nostro team. Il vostro autista non può ritirare i bagagli: è la nostra condizione, per evitare furti o smarrimenti.", "Non li apriamo mai in aeroporto. Tenete con voi gli oggetti di valore: documenti, denaro, gioielli, computer, medicinali.", "Ogni bagaglio viene contato, etichettato e fotografato al ritiro e alla consegna. La foto è visibile nel vostro spazio."],
  conditionsResume: "Il nostro team pensa a tutto: nessun autista esterno, nulla viene aperto in aeroporto. Tenete con voi gli oggetti di valore.", conditionsLire: "Leggi le condizioni", conditionsAccepte: "Ho letto e accetto queste condizioni",
  manqueBagages: "Per i bagagli: numero del volo, numero di bagagli e accettazione delle condizioni.", photoBagages: "Foto dei vostri bagagli", heureVol: "Orario del volo", heurePrise: "Orario di ritiro alla villa", codeRetrait: "Codice di ritiro", auBureau: "I bagagli sono nel nostro ufficio", voirBureau: "Vedi l'ufficio sulla mappa", remis: "Bagagli consegnati",
  conditionsDepart: ["Il servizio è svolto solo dal nostro team.", "Tenete con voi gli oggetti di valore: passaporto, biglietti, denaro, gioielli, computer, medicinali.", "Ogni bagaglio viene contato, etichettato e fotografato al ritiro. Viene consegnato solo con il vostro codice di ritiro."],
  conditionsDepartResume: "Bagagli etichettati, fotografati e consegnati con codice. Tenete con voi gli oggetti di valore.", manqueDepart: "Per i bagagli: numero e orario del volo, numero di bagagli e accettazione delle condizioni.",
  bagagesInclus: `${BAGAGES_INCLUS} bagagli inclusi · +${SUPPLEMENT_BAGAGE_MAD} MAD per bagaglio extra`, ajouter: "Aggiungi", retirer: "Rimuovi", ajoute: "Aggiunto", selection: (n: number) => `${n} richiest${n > 1 ? "e" : "a"}`, envoyer: "Invia", envoi: "Invio…",
  manque: "Scegliete almeno un giorno per ogni servizio.", recu: "Richiesta inviata", recuTexte: "Grazie! Vi rispondiamo su WhatsApp per confermare.", autre: "Fai un'altra richiesta", erreur: "Si è verificato un errore, riprovate.", prixNote: "Altri servizi su richiesta via WhatsApp.", surDemande: "Prezzo su richiesta",
  pers: (n: number) => `${n} pers.`, nbJours: (n: number) => `${n} giorn${n > 1 ? "i" : "o"}`,
};

export const CARTE_PT: typeof CARTE_ES = {
  titre: "A carta", intro: "Escolha; confirmamos cada pedido por WhatsApp.", mesDemandes: "Os meus pedidos", modifier: "Alterar", annuler: "Cancelar", annulerConfirm: "Cancelar este pedido?", enregistrer: "Guardar", fermer: "Fechar",
  modifiee: "Pedido alterado, voltaremos a confirmar.", annulee: "Pedido cancelado.", statuts: { demandee: "Em espera", confirmee: "Confirmado", refusee: "Indisponível", terminee: "Concluído" },
  parJour: "por dia", parPers: "/ pess.", des: "desde", offert: "Grátis", devis: "Sob orçamento", quelsJours: "Que dias?", tousLesJours: "Toda a estadia", jour: "Dia", heure: "Hora", flexible: "Flexível", personnes: "Pessoas", note: "Algo a acrescentar? (opcional)",
  vol: "Número do voo (ex. AT 801)", taillePetit: "Pequeno", tailleMoyen: "Médias", tailleGrand: "Grandes", tailleNote: "Quantas bagagens? Pequeno: saco, cabine. As malas devem estar fechadas.",
  conditionsTitre: "Condições do serviço de bagagem",
  conditions: ["Este serviço é assegurado apenas pela nossa equipa. O seu motorista não pode recolher a bagagem: é a nossa condição, para evitar roubos ou perdas.", "Nunca a abrimos no aeroporto. Leve consigo os objetos de valor: documentos, dinheiro, joias, computador, medicamentos.", "Cada volume é contado, etiquetado e fotografado na recolha e na entrega. A foto fica visível no seu espaço."],
  conditionsResume: "A nossa equipa trata de tudo: sem motorista externo e nada é aberto no aeroporto. Leve consigo os objetos de valor.", conditionsLire: "Ler as condições", conditionsAccepte: "Li e aceito estas condições",
  manqueBagages: "Para a bagagem: número do voo, número de malas e aceitação das condições.", photoBagages: "Foto da sua bagagem", heureVol: "Hora do seu voo", heurePrise: "Hora da recolha na villa", codeRetrait: "Código de levantamento", auBureau: "A bagagem está no nosso escritório", voirBureau: "Ver o escritório no mapa", remis: "Bagagem entregue",
  conditionsDepart: ["Este serviço é assegurado apenas pela nossa equipa.", "Leve consigo os objetos de valor: passaporte, bilhetes, dinheiro, joias, computador, medicamentos.", "Cada volume é contado, etiquetado e fotografado na recolha. Só é entregue mediante o seu código de levantamento."],
  conditionsDepartResume: "Bagagem etiquetada, fotografada e entregue mediante código. Leve consigo os objetos de valor.", manqueDepart: "Para a bagagem: número e hora do voo, número de malas e aceitação das condições.",
  bagagesInclus: `${BAGAGES_INCLUS} malas incluídas · +${SUPPLEMENT_BAGAGE_MAD} MAD por mala extra`, ajouter: "Adicionar", retirer: "Retirar", ajoute: "Adicionado", selection: (n: number) => `${n} pedido${n > 1 ? "s" : ""}`, envoyer: "Enviar", envoi: "A enviar…",
  manque: "Escolha pelo menos um dia para cada serviço.", recu: "Pedido enviado", recuTexte: "Obrigado! Respondemos por WhatsApp para confirmar.", autre: "Fazer outro pedido", erreur: "Ocorreu um erro, tente novamente.", prixNote: "Outros serviços a pedido por WhatsApp.", surDemande: "Preço sob consulta",
  pers: (n: number) => `${n} pess.`, nbJours: (n: number) => `${n} dia${n > 1 ? "s" : ""}`,
};
