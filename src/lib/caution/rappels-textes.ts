import type { LangueEnvoi } from "@/lib/langues-envoi";
import type { Palier } from "./rappels-regles";

type Infos = { prenom: string; villa: string; date: string; montant: string; url: string };
type Texte = { sujet: (v: string) => string; bonjour: (p: string) => string; intro: Record<Palier, string>; corps: (i: Infos) => string };

const TEXTES: Record<LangueEnvoi, Texte> = {
  fr: {
    sujet: (v) => `Votre caution pour ${v}`,
    bonjour: (p) => `Bonjour ${p},`,
    intro: { 7: "Votre séjour approche.", 3: "Petit rappel : votre arrivée est dans quelques jours.", 1: "Petit rappel : votre arrivée est toute proche.", 0: "Petit rappel : c'est le jour de votre arrivée." },
    corps: (i) => `Pour finaliser votre arrivée à ${i.villa} le ${i.date}, merci de valider votre caution de ${i.montant} ici :\n${i.url}\n\nAucun argent n'est débité : le montant est simplement réservé, puis libéré après votre départ. La carte se saisit sur la page sécurisée de Stripe, nous ne voyons jamais son numéro.\n\nMerci et à bientôt,\nSuperhosts`,
  },
  en: {
    sujet: (v) => `Your security deposit for ${v}`,
    bonjour: (p) => `Hello ${p},`,
    intro: { 7: "Your stay is coming up.", 3: "A quick reminder: you arrive in a few days.", 1: "A quick reminder: your arrival is very soon.", 0: "A quick reminder: today is your arrival day." },
    corps: (i) => `To finalise your arrival at ${i.villa} on ${i.date}, please confirm your ${i.montant} deposit here:\n${i.url}\n\nNo money is taken: the amount is simply held, then released after your departure. Your card is entered on Stripe's secure page, we never see its number.\n\nThank you and see you soon,\nSuperhosts`,
  },
  es: {
    sujet: (v) => `Su fianza para ${v}`,
    bonjour: (p) => `Hola ${p},`,
    intro: { 7: "Su estancia se acerca.", 3: "Un recordatorio: llega dentro de unos días.", 1: "Un recordatorio: su llegada está muy cerca.", 0: "Un recordatorio: hoy es el día de su llegada." },
    corps: (i) => `Para finalizar su llegada a ${i.villa} el ${i.date}, valide su fianza de ${i.montant} aquí:\n${i.url}\n\nNo se cobra nada: el importe solo se retiene y se libera después de su salida. La tarjeta se introduce en la página segura de Stripe, nunca vemos su número.\n\nGracias y hasta pronto,\nSuperhosts`,
  },
  de: {
    sujet: (v) => `Ihre Kaution für ${v}`,
    bonjour: (p) => `Hallo ${p},`,
    intro: { 7: "Ihr Aufenthalt rückt näher.", 3: "Kurze Erinnerung: Sie reisen in wenigen Tagen an.", 1: "Kurze Erinnerung: Ihre Anreise steht unmittelbar bevor.", 0: "Kurze Erinnerung: Heute ist Ihr Anreisetag." },
    corps: (i) => `Für Ihre Anreise in ${i.villa} am ${i.date} bestätigen Sie bitte hier Ihre Kaution von ${i.montant}:\n${i.url}\n\nEs wird nichts abgebucht: Der Betrag wird nur vorgemerkt und nach Ihrer Abreise freigegeben. Die Karte geben Sie auf der sicheren Seite von Stripe ein, wir sehen die Nummer nie.\n\nVielen Dank und bis bald,\nSuperhosts`,
  },
  it: {
    sujet: (v) => `La sua cauzione per ${v}`,
    bonjour: (p) => `Buongiorno ${p},`,
    intro: { 7: "Il suo soggiorno si avvicina.", 3: "Un promemoria: arriva tra pochi giorni.", 1: "Un promemoria: il suo arrivo è molto vicino.", 0: "Un promemoria: oggi è il giorno del suo arrivo." },
    corps: (i) => `Per completare il suo arrivo a ${i.villa} il ${i.date}, convalidi qui la cauzione di ${i.montant}:\n${i.url}\n\nNon viene addebitato nulla: l'importo è solo bloccato e viene sbloccato dopo la partenza. La carta si inserisce sulla pagina sicura di Stripe, non vediamo mai il numero.\n\nGrazie e a presto,\nSuperhosts`,
  },
  pt: {
    sujet: (v) => `A sua caução para ${v}`,
    bonjour: (p) => `Olá ${p},`,
    intro: { 7: "A sua estadia aproxima-se.", 3: "Um lembrete: chega dentro de poucos dias.", 1: "Um lembrete: a sua chegada está muito próxima.", 0: "Um lembrete: hoje é o dia da sua chegada." },
    corps: (i) => `Para concluir a sua chegada a ${i.villa} no dia ${i.date}, valide aqui a sua caução de ${i.montant}:\n${i.url}\n\nNada é cobrado: o montante fica apenas cativo e é libertado depois da partida. O cartão é introduzido na página segura da Stripe, nunca vemos o número.\n\nObrigado e até breve,\nSuperhosts`,
  },
};

export function messageRappel(langue: LangueEnvoi, palier: Palier, i: Infos): { sujet: string; texte: string } {
  const t = TEXTES[langue];
  return { sujet: t.sujet(i.villa), texte: `${t.bonjour(i.prenom)}\n\n${t.intro[palier]}\n\n${t.corps(i)}` };
}
