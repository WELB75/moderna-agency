// Page de caution : es, de, it, pt (fr et en sont dans app/caution/[bookId]/page.tsx).
import { JOURS_AVANT_LEVEE_AUTO as J } from "@/lib/caution/regles";

export const CAUTION_ES = {
  titre: "Fianza de la estancia", securise: "Pago seguro con Stripe", bonjour: (p: string) => (p ? `Hola ${p}, ¡su estancia se acerca!` : "Hola, ¡su estancia se acerca!"),
  intro: "Para finalizar su llegada, le pedimos una fianza.", introFort: "No se cobra nada", introSuite: ": el importe solo se retiene en su tarjeta y se libera después de su salida.",
  nuits: (n: number) => `${n} noche${n > 1 ? "s" : ""}`, montant: "Fianza (retención en tarjeta)", badge: `Sin cargo · liberada como máximo ${J} días después de la salida`,
  commentTitre: "Cómo funciona",
  etapes: [
    { titre: "Usted valida su fianza", texte: "No se cobra ningún importe: la cantidad solo se retiene y sigue en su cuenta. La tarjeta se introduce en la página segura de Stripe, nunca vemos su número." },
    { titre: "Disfrute de su estancia", texte: "No tiene que hacer nada. Para estancias de más de una semana, la retención se prolonga automáticamente, siempre sin cargo." },
    { titre: "Su fianza se libera", texte: `Automáticamente, tras la revisión de salida y como máximo ${J} días después de su partida. Según su banco, el importe vuelve a estar disponible en unos días.` },
  ],
  faqTitre: "Preguntas frecuentes",
  faq: [
    { q: "¿Se cobra algún dinero?", r: "No. Es una preautorización: el importe se retiene pero sigue en su cuenta. Solo se cobra si se constatan daños, siempre después de hablarlo con usted." },
    { q: "¿Están seguros mis datos bancarios?", r: "La tarjeta se introduce directamente en la página de Stripe, certificada PCI-DSS nivel 1. Superhosts nunca ve ni guarda el número de su tarjeta." },
    { q: "¿Cuándo se libera la fianza?", r: `Tras la revisión de salida y como máximo ${J} días después de su partida. El plazo para verlo en su extracto depende de su banco.` },
    { q: "¿Y si hay daños?", r: "Le contactamos con fotos antes de cualquier cargo. Solo se cobra el importe correspondiente, el resto se libera." },
  ],
  carteTitre: "Validar mi fianza", consentement: (m: string) => `Autorizo a Superhosts a retener ${m} en mi tarjeta como fianza, conforme al contrato de alquiler.`, bouton: (m: string) => `Retener ${m} (sin cargo)`, boutonEnCours: "Redirigiendo a Stripe…",
  redirection: "Se le redirigirá a la página segura de Stripe para introducir la tarjeta. Puede que deba confirmar en la app de su banco (3D Secure).",
  okTitre: "Fianza registrada", okTexte: "Gracias, la retención en su tarjeta está registrada. No tiene que hacer nada más: ¡feliz estancia!", attenteTitre: "Validación en curso", attenteTexte: "Su banco está finalizando la retención. Recargue la página en unos instantes; si el mensaje continúa, escríbanos por WhatsApp.",
  annule: "El registro se interrumpió. No se ha cobrado nada: puede volver a intentarlo cuando quiera.", erreur: "Ha ocurrido un error y no se ha cobrado nada. Inténtelo en unos minutos o escríbanos por WhatsApp.",
  introuvableTitre: "Enlace no encontrado", introuvableTexte: "No encontramos esta reserva. Compruebe el enlace recibido o escríbanos por WhatsApp.", airbnb: "Su reserva de Airbnb no requiere fianza por nuestra parte: no tiene que hacer nada.", annulee: "Esta reserva está cancelada: no se pide fianza.", terminee: "Esta estancia ha terminado: ya no se pide fianza.",
  question: "¿Alguna pregunta?", contact: "Escribir al equipo por WhatsApp", pied: "Superhosts · Conserjería en Marrakech · superhosts.ma",
};

export const CAUTION_DE: typeof CAUTION_ES = {
  titre: "Kaution für den Aufenthalt", securise: "Sichere Zahlung über Stripe", bonjour: (p) => (p ? `Hallo ${p}, Ihr Aufenthalt steht bevor!` : "Hallo, Ihr Aufenthalt steht bevor!"),
  intro: "Um Ihre Ankunft abzuschließen, bitten wir um eine Kaution.", introFort: "Es wird nichts abgebucht", introSuite: ": Der Betrag wird nur auf Ihrer Karte vorgemerkt und nach der Abreise freigegeben.",
  nuits: (n) => `${n} ${n > 1 ? "Nächte" : "Nacht"}`, montant: "Kaution (Kartenvormerkung)", badge: `Nicht abgebucht · Freigabe spätestens ${J} Tage nach der Abreise`,
  commentTitre: "So funktioniert es",
  etapes: [
    { titre: "Sie bestätigen Ihre Kaution", texte: "Es wird kein Geld abgebucht: Der Betrag wird nur vorgemerkt und bleibt auf Ihrem Konto. Die Karte geben Sie auf der sicheren Seite von Stripe ein, wir sehen Ihre Kartennummer nie." },
    { titre: "Sie genießen Ihren Aufenthalt", texte: "Sie müssen nichts tun. Bei Aufenthalten von mehr als einer Woche wird die Vormerkung automatisch verlängert, weiterhin ohne Abbuchung." },
    { titre: "Ihre Kaution wird freigegeben", texte: `Automatisch, nach der Abreisekontrolle und spätestens ${J} Tage nach Ihrer Abreise. Je nach Bank ist der Betrag innerhalb weniger Tage wieder verfügbar.` },
  ],
  faqTitre: "Häufige Fragen",
  faq: [
    { q: "Wird Geld abgebucht?", r: "Nein. Es ist eine Vorautorisierung: Der Betrag wird reserviert, bleibt aber auf Ihrem Konto. Abgebucht wird nur bei festgestellten Schäden, immer nach Rücksprache mit Ihnen." },
    { q: "Sind meine Kartendaten sicher?", r: "Sie geben die Karte direkt auf der Seite von Stripe ein (PCI-DSS Level 1). Superhosts sieht und speichert Ihre Kartennummer nie." },
    { q: "Wann wird die Kaution freigegeben?", r: `Nach der Abnahme bei Abreise, spätestens ${J} Tage danach. Wann es auf Ihrem Auszug erscheint, hängt von Ihrer Bank ab.` },
    { q: "Und bei Schäden?", r: "Wir kontaktieren Sie mit Fotos, bevor etwas abgebucht wird. Nur der entsprechende Betrag wird eingezogen, der Rest freigegeben." },
  ],
  carteTitre: "Meine Kaution bestätigen", consentement: (m) => `Ich ermächtige Superhosts, gemäß Mietvertrag ${m} als Kaution auf meiner Karte zu reservieren.`, bouton: (m) => `${m} vormerken (keine Abbuchung)`, boutonEnCours: "Weiterleitung zu Stripe…",
  redirection: "Sie werden zur sicheren Seite von Stripe weitergeleitet, um Ihre Karte einzugeben. Eventuell Bestätigung in Ihrer Banking-App (3D Secure).",
  okTitre: "Kaution hinterlegt", okTexte: "Danke, die Vormerkung ist erfasst. Sie müssen nichts weiter tun: schönen Aufenthalt!", attenteTitre: "Prüfung läuft", attenteTexte: "Ihre Bank schließt die Vormerkung ab. Laden Sie die Seite gleich neu; bleibt die Meldung, schreiben Sie uns per WhatsApp.",
  annule: "Der Vorgang wurde abgebrochen. Es wurde nichts abgebucht: Sie können es jederzeit erneut versuchen.", erreur: "Ein Fehler ist aufgetreten, es wurde nichts abgebucht. Bitte in einigen Minuten erneut versuchen oder uns per WhatsApp schreiben.",
  introuvableTitre: "Link nicht gefunden", introuvableTexte: "Wir finden diese Buchung nicht. Prüfen Sie den Link oder schreiben Sie uns per WhatsApp.", airbnb: "Für Ihre Airbnb-Buchung verlangen wir keine Kaution: Sie müssen nichts tun.", annulee: "Diese Buchung ist storniert: Es wird keine Kaution verlangt.", terminee: "Dieser Aufenthalt ist beendet: Es wird keine Kaution mehr verlangt.",
  question: "Eine Frage?", contact: "Dem Team per WhatsApp schreiben", pied: "Superhosts · Concierge-Service in Marrakesch · superhosts.ma",
};

export const CAUTION_IT: typeof CAUTION_ES = {
  titre: "Cauzione del soggiorno", securise: "Pagamento sicuro con Stripe", bonjour: (p) => (p ? `Buongiorno ${p}, il soggiorno si avvicina!` : "Buongiorno, il soggiorno si avvicina!"),
  intro: "Per completare l'arrivo vi chiediamo una cauzione.", introFort: "Non viene addebitato nulla", introSuite: ": l'importo è solo bloccato sulla carta e liberato dopo la partenza.",
  nuits: (n) => `${n} ${n > 1 ? "notti" : "notte"}`, montant: "Cauzione (preautorizzazione)", badge: `Non addebitata · liberata al più tardi ${J} giorni dopo la partenza`,
  commentTitre: "Come funziona",
  etapes: [
    { titre: "Convalida la cauzione", texte: "Non viene addebitato nulla: l'importo è solo bloccato e resta sul suo conto. La carta si inserisce sulla pagina sicura di Stripe, non vediamo mai il suo numero." },
    { titre: "Si goda il soggiorno", texte: "Non deve fare nulla. Per soggiorni di oltre una settimana, il blocco viene prolungato automaticamente, sempre senza addebito." },
    { titre: "La cauzione viene sbloccata", texte: `Automaticamente, dopo il controllo di uscita e al più tardi ${J} giorni dopo la partenza. A seconda della banca, l'importo torna disponibile in pochi giorni.` },
  ],
  faqTitre: "Domande frequenti",
  faq: [
    { q: "Vengono prelevati soldi?", r: "No. È una preautorizzazione: l'importo è riservato ma resta sul conto. Viene addebitato solo in caso di danni accertati, sempre dopo averne parlato con voi." },
    { q: "I dati della carta sono al sicuro?", r: "La carta si inserisce direttamente sulla pagina di Stripe, certificata PCI-DSS livello 1. Superhosts non vede né conserva mai il numero." },
    { q: "Quando viene liberata la cauzione?", r: `Dopo il controllo finale e al più tardi ${J} giorni dopo la partenza. La visualizzazione sull'estratto conto dipende dalla banca.` },
    { q: "E in caso di danni?", r: "Vi contattiamo con le foto prima di qualsiasi addebito. Si preleva solo l'importo corrispondente, il resto è liberato." },
  ],
  carteTitre: "Convalida la mia cauzione", consentement: (m) => `Autorizzo Superhosts a bloccare ${m} sulla mia carta come cauzione, secondo il contratto di locazione.`, bouton: (m) => `Blocca ${m} (nessun addebito)`, boutonEnCours: "Reindirizzamento a Stripe…",
  redirection: "Sarete reindirizzati alla pagina sicura di Stripe per inserire la carta. Può essere richiesta la conferma nell'app della banca (3D Secure).",
  okTitre: "Cauzione registrata", okTexte: "Grazie, la preautorizzazione è registrata. Non dovete fare altro: buon soggiorno!", attenteTitre: "Verifica in corso", attenteTexte: "La banca sta completando il blocco. Ricaricate la pagina tra poco; se il messaggio resta, scriveteci su WhatsApp.",
  annule: "La registrazione è stata interrotta. Nulla è stato addebitato: potete riprovare quando volete.", erreur: "Si è verificato un errore, nulla è stato addebitato. Riprovate tra qualche minuto o scriveteci su WhatsApp.",
  introuvableTitre: "Link non trovato", introuvableTexte: "Non troviamo questa prenotazione. Controllate il link ricevuto o scriveteci su WhatsApp.", airbnb: "La prenotazione Airbnb non richiede una cauzione da parte nostra: non dovete fare nulla.", annulee: "Questa prenotazione è annullata: nessuna cauzione richiesta.", terminee: "Il soggiorno è concluso: non è più richiesta alcuna cauzione.",
  question: "Una domanda?", contact: "Scrivi al team su WhatsApp", pied: "Superhosts · Conciergerie a Marrakech · superhosts.ma",
};

export const CAUTION_PT: typeof CAUTION_ES = {
  titre: "Caução da estadia", securise: "Pagamento seguro por Stripe", bonjour: (p) => (p ? `Olá ${p}, a sua estadia está a chegar!` : "Olá, a sua estadia está a chegar!"),
  intro: "Para concluir a chegada, pedimos uma caução.", introFort: "Nada é cobrado", introSuite: ": o montante fica apenas cativo no cartão e é libertado após a partida.",
  nuits: (n) => `${n} noite${n > 1 ? "s" : ""}`, montant: "Caução (cativação no cartão)", badge: `Não cobrada · libertada no máximo ${J} dias após a partida`,
  commentTitre: "Como funciona",
  etapes: [
    { titre: "Valida a sua caução", texte: "Nada é cobrado: o montante fica apenas cativo e permanece na sua conta. O cartão é introduzido na página segura da Stripe, nunca vemos o seu número." },
    { titre: "Desfrute da sua estadia", texte: "Não tem de fazer nada. Em estadias superiores a uma semana, o cativo é prolongado automaticamente, sempre sem cobrança." },
    { titre: "A sua caução é libertada", texte: `Automaticamente, após a vistoria de saída e no máximo ${J} dias depois da partida. Consoante o seu banco, o montante volta a ficar disponível em poucos dias.` },
  ],
  faqTitre: "Perguntas frequentes",
  faq: [
    { q: "É retirado algum dinheiro?", r: "Não. É uma pré-autorização: o montante fica reservado mas continua na sua conta. Só é cobrado em caso de danos verificados, sempre depois de falar consigo." },
    { q: "Os dados do cartão estão seguros?", r: "O cartão é introduzido diretamente na página da Stripe, certificada PCI-DSS nível 1. A Superhosts nunca vê nem guarda o número do cartão." },
    { q: "Quando é libertada a caução?", r: `Após a vistoria de saída e no máximo ${J} dias depois da partida. O prazo para aparecer no extrato depende do banco.` },
    { q: "E em caso de danos?", r: "Contactamo-lo com fotografias antes de qualquer cobrança. Só é cobrado o valor correspondente, o resto é libertado." },
  ],
  carteTitre: "Validar a minha caução", consentement: (m) => `Autorizo a Superhosts a cativar ${m} no meu cartão como caução, de acordo com o contrato de arrendamento.`, bouton: (m) => `Cativar ${m} (sem cobrança)`, boutonEnCours: "A redirecionar para a Stripe…",
  redirection: "Vai ser redirecionado para a página segura da Stripe para introduzir o cartão. Pode ter de confirmar na app do banco (3D Secure).",
  okTitre: "Caução registada", okTexte: "Obrigado, a pré-autorização ficou registada. Não precisa de fazer mais nada: boa estadia!", attenteTitre: "Validação em curso", attenteTexte: "O banco está a concluir a cativação. Recarregue a página dentro de momentos; se a mensagem continuar, escreva-nos no WhatsApp.",
  annule: "O registo foi interrompido. Nada foi cobrado: pode tentar novamente quando quiser.", erreur: "Ocorreu um erro e nada foi cobrado. Tente daqui a uns minutos ou escreva-nos no WhatsApp.",
  introuvableTitre: "Ligação não encontrada", introuvableTexte: "Não encontramos esta reserva. Verifique a ligação recebida ou escreva-nos no WhatsApp.", airbnb: "A sua reserva Airbnb não exige caução da nossa parte: não precisa de fazer nada.", annulee: "Esta reserva foi cancelada: não é pedida caução.", terminee: "Esta estadia terminou: já não é pedida caução.",
  question: "Alguma dúvida?", contact: "Escrever à equipa no WhatsApp", pied: "Superhosts · Conciergerie em Marraquexe · superhosts.ma",
};

// Textes affichés sur la page de paiement Stripe.
export const CAUTION_STRIPE = {
  fr: { nom: "Caution du séjour", description: "Empreinte bancaire : aucun montant n'est débité.", message: "Il s'agit d'une simple empreinte bancaire : aucun montant n'est débité. Elle est levée après votre départ, une fois l'état des lieux effectué. Pour un séjour de plus d'une semaine, l'empreinte est renouvelée automatiquement sur cette carte." },
  en: { nom: "Stay security deposit", description: "Card hold: nothing is charged.", message: "This is a simple card hold: nothing is charged. It is released after your departure, once the check-out inspection is done. For stays longer than a week, the hold is renewed automatically on this card." },
  es: { nom: "Fianza de la estancia", description: "Retención en tarjeta: no se cobra nada.", message: "Es una simple retención en la tarjeta: no se cobra nada. Se libera después de su salida, tras la revisión del alojamiento. En estancias de más de una semana, la retención se renueva automáticamente en esta tarjeta." },
  de: { nom: "Kaution für den Aufenthalt", description: "Kartenvormerkung: Es wird nichts abgebucht.", message: "Es handelt sich nur um eine Vormerkung: Es wird nichts abgebucht. Sie wird nach Ihrer Abreise und der Abnahme aufgehoben. Bei Aufenthalten über eine Woche wird sie automatisch auf dieser Karte erneuert." },
  it: { nom: "Cauzione del soggiorno", description: "Preautorizzazione: nulla viene addebitato.", message: "È una semplice preautorizzazione: nulla viene addebitato. Viene tolta dopo la partenza, una volta fatto il controllo finale. Per soggiorni oltre una settimana si rinnova automaticamente su questa carta." },
  pt: { nom: "Caução da estadia", description: "Cativação no cartão: nada é cobrado.", message: "É apenas uma cativação no cartão: nada é cobrado. É levantada após a partida, depois da vistoria. Em estadias de mais de uma semana, é renovada automaticamente neste cartão." },
};
