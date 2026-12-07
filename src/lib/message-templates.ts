import { isSameDay, addDays, format } from "date-fns";
import { fr, enUS } from "date-fns/locale";

export type MessageLang = "fr" | "en";

// Carte tarifs cuisinière (formules petit-déj / petit-déj + déjeuner) envoyée en pièce jointe
// (lien image, WhatsApp l'affiche en aperçu) dans le message d'arrivée et le message de
// bienvenue. Kamel, 2026-08-13.
// 2026-10-31 (Fouad) : plus de lien vers la carte des repas dans les messages (la carte est en
// cours de refonte) — on dit seulement si la cuisinière est incluse ou non.

// Message unique envoyé au client avant son arrivée : demande l'horaire, transmet le lien de la
// fiche de police dans le même message si elle n'est pas déjà complétée, et propose la cuisinière
// avec les prix écrits noir sur blanc (un seul message plutôt que plusieurs, un seul bouton à
// cliquer). Le lien fiche police fait maintenant tout le travail (photo du passeport → champs
// remplis automatiquement → signature), donc on ne propose plus l'alternative "envoyez la photo
// ici sur WhatsApp" : un seul choix, plus simple et plus pro. Le "quand" s'adapte à la date réelle
// (comparée à l'heure marocaine passée en "now", pas l'heure serveur) pour rester juste si envoyé
// à l'avance. Salutation neutre ("Bonjour"/"Hello") plutôt que religieuse : tous les clients ne
// sont pas musulmans. Existe en français et en anglais, au choix, pour les clients non-francophones.
export function buildArrivalMessage(
  guestName: string,
  checkIn: Date,
  now: Date,
  // Lien unique /sejour/[réservation] (Kamel, 2026-12-07 : « un seul à envoyer au client et non deux ») :
  // la fiche de police se remplit depuis l'espace, on n'envoie plus son lien /g/ à part.
  espaceLink: string,
  ficheAFaire: boolean,
  lang: MessageLang = "fr",
  // Certaines villas (ex. Villa 16, Villa 13) ont déjà la cuisinière comprise dans le loyer —
  // il ne faut jamais la reproposer comme un service payant à ces clients-là. Kamel, 2026-08-13 :
  // "propose pas cette carte... ou sinon on la propose mais leur dire qu'ils paient pas sauf les
  // suppléments de personnes + les courses".
  repasInclus: boolean = false,
  // Appartement : pas de cuisinière (service réservé aux villas) et on parle de l'appartement et de
  // la résidence, pas de la villa et du domaine. Kamel, 2026-11-03 : « tu proposes une cuisinière
  // alors qu'il n'y en a pas pour les appartements ».
  appartement: boolean = false
): string {
  const cuisineFr = appartement
    ? null
    : repasInclus
      ? `Une cuisinière est déjà incluse dans votre séjour, sans supplément. Seuls restent à votre charge, si besoin : le supplément au-delà de la capacité de la villa et les courses/épicerie.`
      : `Souhaitez-vous également les services d'une cuisinière pendant votre séjour ? Dites-le-nous et nous vous indiquerons les formules.`;
  const cuisineEn = appartement
    ? null
    : repasInclus
      ? `A cook is already included in your stay, at no extra cost. Only the extra-guest supplement (beyond the villa's capacity) and groceries remain payable, if needed.`
      : `Would you also like the services of a cook during your stay? Let us know and we will send you the options.`;
  const lieuEn = appartement ? "the apartment" : "the villa";
  const lieuFr = appartement ? "l'appartement" : "la villa";
  const residenceEn = appartement ? "the residence" : "the domain";
  const residenceFr = appartement ? "de la résidence" : "du domaine";

  if (lang === "en") {
    const when = isSameDay(checkIn, now)
      ? "today"
      : isSameDay(checkIn, addDays(now, 1))
        ? "tomorrow"
        : `on ${format(checkIn, "MMMM d", { locale: enUS })}`;

    const base = `Hello ${guestName},\n\nI hope you are doing well.\n\nThis is Mohamed, regarding your check-in ${when}.\n\nDo you have an idea of your arrival time at ${lieuEn}?`;

    const espace = ficheAFaire
      ? `Everything is in your guest area, a single link: the police registration form (required for the security of ${residenceEn} and to protect you as well as the owner), your documents, your arrival and departure times and our services.\n\n👉 ${espaceLink}\n\nFor the police form, each adult fills in their own (2 minutes, with a photo of the passport): forward this link to the other travellers. Please do it now if you can, at the latest the day before your arrival.`
      : `Your arrival and departure times, our services and your access codes are in your guest area:\n\n👉 ${espaceLink}`;

    return [base, espace, cuisineEn, "Thank you,\nMohamed, Moderna Agency"].filter(Boolean).join("\n\n");
  }

  const quand = isSameDay(checkIn, now)
    ? "d'aujourd'hui"
    : isSameDay(checkIn, addDays(now, 1))
      ? "de demain"
      : `du ${format(checkIn, "d MMMM", { locale: fr })}`;

  const base = `Bonjour ${guestName},\n\nJ'espère que vous allez bien.\n\nC'est Mohamed, pour votre check-in ${quand}.\n\nAvez-vous une idée de votre horaire d'arrivée à ${lieuFr} ?`;

  const espace = ficheAFaire
    ? `Tout est réuni dans votre espace voyageur, un seul lien : la fiche de police (obligatoire, sécurité ${residenceFr} et protection du client comme du propriétaire), vos documents, vos heures d'arrivée et de départ et nos services.\n\n👉 ${espaceLink}\n\nPour la fiche de police, chaque adulte remplit la sienne (2 minutes, avec la photo du passeport) : transférez ce lien aux autres voyageurs. Faites-le dès maintenant si possible, et au plus tard la veille de votre arrivée.`
    : `Vos heures d'arrivée et de départ, nos services et vos codes d'accès sont dans votre espace voyageur :\n\n👉 ${espaceLink}`;

  return [base, espace, cuisineFr, "Merci,\nMohamed, Moderna Agency"].filter(Boolean).join("\n\n");
}

// Message envoyé avec la localisation du domaine, pour que le client trouve facilement le
// chemin le jour de son arrivée. Disponible en français et en anglais.
export function buildLocationMessage(
  guestName: string,
  domaineNom: string,
  mapsUrl: string,
  wazeUrl: string | null = null,
  lang: MessageLang = "fr"
): string {
  if (lang === "en") {
    const links = wazeUrl ? `🚗 Google Maps: ${mapsUrl}\n🚗 Waze: ${wazeUrl}` : mapsUrl;
    return `Hello ${guestName},\n\nHere is the location of ${domaineNom} for your arrival.\n\n${links}\n\nFeel free to message us if you need help finding the way. See you soon!\n\nMohamed, Moderna Agency`;
  }
  const links = wazeUrl ? `🚗 Google Maps : ${mapsUrl}\n🚗 Waze : ${wazeUrl}` : mapsUrl;
  return `Bonjour ${guestName},\n\nVoici la localisation du ${domaineNom} pour votre arrivée.\n\n${links}\n\nN'hésitez pas à nous écrire si vous avez besoin d'aide pour trouver le chemin. À bientôt !\n\nMohamed, Moderna Agency`;
}

// Message unique de bienvenue, envoyé une fois que les infos pratiques sont prêtes (guide, code,
// localisation) — remplace la volée de messages fragmentés que Superhote envoie automatiquement
// (formulaire reçu, guide, localisation, règles, procédure d'arrivée en plusieurs messages
// séparés) par un seul message condensé, moins envahissant pour le client. Les champs optionnels
// (code, guide, waze) sont omis proprement s'ils ne sont pas renseignés pour cette villa.
export function buildWelcomeMessage(
  guestName: string,
  villaNom: string,
  mapsUrl: string | null,
  wazeUrl: string | null,
  codeBoitier: string | null,
  guideBienvenueUrl: string | null,
  lang: MessageLang = "fr",
  // Voir buildArrivalMessage : même règle, la cuisinière est déjà comprise dans le loyer pour
  // certaines villas (Villa 16, Villa 13) — jamais proposée comme un service payant à ces
  // clients-là. Kamel, 2026-08-13.
  repasInclus: boolean = false
): string {
  const carteRepasFr = repasInclus
    ? `🍽️ Une cuisinière est déjà incluse dans votre séjour, sans supplément. Seuls restent à votre charge, si besoin : le supplément au-delà de la capacité de la villa et les courses/épicerie.`
    : `🍽️ Envie d'une cuisinière pendant votre séjour ? Dites-le-nous et nous vous indiquerons les formules.`;
  const carteRepasEn = repasInclus
    ? `🍽️ A cook is already included in your stay, at no extra cost. Only the extra-guest supplement (beyond the villa's capacity) and groceries remain payable, if needed.`
    : `🍽️ Would you like a cook during your stay? Let us know and we will send you the options.`;

  if (lang === "en") {
    const lines = [
      `Hello ${guestName}, thank you for your booking at ${villaNom}!`,
      "",
      guideBienvenueUrl ? `📔 Welcome guide: ${guideBienvenueUrl}` : null,
      "🕒 Check-in from 15:00 / Check-out before 11:00",
      mapsUrl || wazeUrl
        ? `📍 Location:${mapsUrl ? ` Maps ${mapsUrl}` : ""}${wazeUrl ? ` — Waze ${wazeUrl}` : ""}`
        : null,
      codeBoitier ? `🔑 Lockbox code: ${codeBoitier}` : null,
      "",
      carteRepasEn,
      "",
      "Please send us the ID documents of all adult travelers before your arrival (speeds up check-in). A team member will contact you before you arrive to finalize check-in.",
      "",
      "A quick reminder: no parties, no unregistered guests, please leave the place clean and tidy on departure, and no smoking indoors. Any damage will be charged.",
      "",
      "Looking forward to welcoming you! Feel free to message us here for anything.",
    ];
    return lines.filter((l) => l !== null).join("\n");
  }

  const lines = [
    `Bonjour ${guestName}, merci pour votre réservation à ${villaNom} !`,
    "",
    guideBienvenueUrl ? `📔 Guide de bienvenue : ${guideBienvenueUrl}` : null,
    "🕒 Check-in à partir de 15h00 / Check-out avant 11h00",
    mapsUrl || wazeUrl
      ? `📍 Localisation :${mapsUrl ? ` Maps ${mapsUrl}` : ""}${wazeUrl ? ` — Waze ${wazeUrl}` : ""}`
      : null,
    codeBoitier ? `🔑 Code du boîtier à clé : ${codeBoitier}` : null,
    "",
    carteRepasFr,
    "",
    "Merci de nous envoyer les pièces d'identité de tous les voyageurs adultes avant votre arrivée (accélère l'enregistrement). Un membre de l'équipe vous contactera avant votre arrivée pour finaliser le check-in.",
    "",
    "Petit rappel : pas de soirées ni d'invités non comptés dans la réservation, merci de laisser les lieux propres et rangés au départ, et non-fumeur à l'intérieur. Toute dégradation sera facturée.",
    "",
    "Belle arrivée ! N'hésitez pas à nous écrire ici pour toute question.",
  ];
  return lines.filter((l) => l !== null).join("\n");
}

// Message envoyé une fois qu'une cuisinière est affectée à la réservation : explique les deux
// options pour les courses (le client les fait lui-même, ou notre coursier s'en charge sur
// indication du client) — évite de le retaper à chaque fois (Kamel, 2026-08-31 : "a chaque fois
// on se repete"). Disponible en français et en anglais.
export function buildCuisineCoursesMessage(guestName: string, lang: MessageLang = "fr"): string {
  if (lang === "en") {
    return `Hello ${guestName},\n\nFor the groceries, you have two options:\n\n1. You do the shopping yourself, and our cook will prepare the meals with what you've bought.\n\n2. You let us know what you'd like for breakfast and lunch the day after your arrival, and we'll send our runner to do the shopping for you (the cost of the groceries and fuel will be charged to you). The receipt will be given to you as proof of purchase.\n\nJust tell us what you would like for the day after your arrival.\n\nFor the rest of your stay, you can arrange things directly with the cook day by day — she will pass the order on to our runner based on what you'd like.\n\nThank you very much.`;
  }
  return `Bonjour ${guestName},\n\nPour les courses, deux possibilités s'offrent à vous :\n\n1. Vous faites vous-même les courses, et notre cuisinière prépare les repas avec ce que vous aurez acheté.\n\n2. Vous nous indiquez vos souhaits pour le petit-déjeuner et le déjeuner du lendemain de votre arrivée, et nous envoyons notre coursier faire les courses pour vous (le montant des courses et l'essence vous seront facturés). Le ticket de caisse vous sera remis comme justificatif.\n\nDites-nous simplement vos envies pour le lendemain de votre arrivée.\n\nPour la suite de votre séjour, vous pourrez vous organiser directement avec la cuisinière au jour le jour : elle se chargera de faire passer la commande à notre coursier selon vos envies.\n\nMerci beaucoup.`;
}

// Message envoyé le matin du départ, avec la procédure de checkout — distinct de
// buildDepartureMessage (qui remercie APRÈS le départ, une fois le client déjà parti).
export function buildCheckoutMessage(guestName: string, villaNom: string, lang: MessageLang = "fr"): string {
  if (lang === "en") {
    return `Hello ${guestName},\n\nWe hope you enjoyed your stay at ${villaNom}!\n\nCheck-out is at 11:00 AM at the latest. Before you leave:\n\n1. Gather the trash in the kitchen bag\n2. Leave towels on the beds, sorted by room\n3. Turn off lights and AC\n4. Lock the door by 11:00 AM\n5. Drop the keys in the lockbox (or contact us)\n6. Take your car out of the parking spot\n\nMohamed will contact you to agree on your check-out time and to settle what remains due (cook, groceries, heated pool…).\n\nAny question before you go? We're here. Thank you and see you soon!\nModerna Agency Team`;
  }
  return `Bonjour ${guestName},\n\nNous espérons que votre séjour à ${villaNom} s'est bien passé !\n\nDépart à 11h00 maximum. Avant de partir :\n\n1. Regrouper les ordures dans le sac poubelle de la cuisine\n2. Regrouper les serviettes par chambre sur le lit\n3. Éteindre les lumières et la climatisation\n4. Fermer la porte à clé à 11h00 maximum\n5. Déposer les clés dans la boîte à clé (ou nous contacter)\n6. Sortir votre véhicule du parking\n\nMohamed vous contactera pour définir l'heure de votre check-out et solder ce qui reste dû (cuisinière, courses, piscine chauffée…).\n\nUne question avant de partir ? On est là. Merci et à bientôt !\nL'équipe Moderna Agency`;
}

// Message envoyé après le départ du client : remercie, souhaite un bon voyage, et demande une
// note sur le service ménage/cuisine (1 à 5) — sert à prioriser les meilleures candidates la
// prochaine fois (voir staff.ts, findNextCandidate).
export function buildDepartureMessage(guestName: string, lang: MessageLang = "fr"): string {
  if (lang === "en") {
    return `Hello ${guestName},\n\nThank you very much for your stay with us. We hope you had a wonderful time and a safe trip back.\n\nOne last thing: could you rate the housekeeping/cooking service from 1 to 5? It really helps us assign the best team members going forward.\n\nIt was a pleasure hosting you, and we hope to welcome you again soon!\n\nMohamed, Moderna Agency`;
  }
  return `Bonjour ${guestName},\n\nMerci beaucoup pour votre séjour parmi nous. Nous espérons que vous avez passé un excellent moment et que vous avez fait bon voyage.\n\nUne dernière chose : pourriez-vous noter de 1 à 5 le service ménage/cuisine ? Ça nous aide vraiment à affecter les meilleures personnes la prochaine fois.\n\nCe fut un plaisir de vous accueillir, et nous espérons vous revoir bientôt !\n\nMohamed, Moderna Agency`;
}

// Message envoyé au gardien/sécurité du domaine (en arabe, car ils ne lisent pas le français) :
// prévient de l'arrivée d'un client et transmet le lien de la fiche des occupants.
// La date est écrite en chiffres (jj/mm/aaaa) plutôt qu'en mots ("aujourd'hui"/"demain") car ce
// message peut être envoyé n'importe quand avant l'arrivée (jusqu'à 48h à l'avance) — une date
// relative serait fausse si elle est lue un autre jour que celui de l'envoi.
export function buildSecurityMessage(
  guestName: string,
  villaNom: string,
  villaNumero: string,
  link: string,
  checkIn: Date
): string {
  const dateStr = checkIn.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  return `السلام عليكم،\n\nضيف جديد (${guestName}) غادي يوصل إلى ${villaNom} (فيلا رقم ${villaNumero}) نهار ${dateStr}.\n\nهذا رابط الأمن الخاص بمعلومات الضيوف:\n\n${link}\n\nشكرا`;
}

// Message de caution : lien vers la page de caution Superhosts (empreinte bancaire Stripe, rien
// n'est débité). Le montant n'est cité que s'il est connu en euros (une réservation saisie en
// dirhams est traitée avec le montant du logement, voir lib/caution/service.ts).
export function buildCautionMessage(
  guestName: string,
  villaNom: string,
  montantEuros: number | null,
  url: string,
  lang: MessageLang = "fr"
): string {
  const montantEn = montantEuros ? ` of ${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(montantEuros)} EUR` : "";
  const montantFr = montantEuros ? ` de ${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(montantEuros)} euros` : "";
  if (lang === "en") {
    return `Hello ${guestName},\n\nBefore your stay at ${villaNom}, we need a security deposit${montantEn}. Nothing is charged: it is only a hold on your card, released after your stay.\n\nYou can register your card securely here (about one minute):\n${url}\n\nFeel free to message us if you have any question. See you soon!`;
  }
  return `Bonjour ${guestName},\n\nAvant votre séjour à ${villaNom}, nous avons besoin d'une caution${montantFr}. Rien n'est débité : il s'agit seulement d'une empreinte sur votre carte, libérée après votre séjour.\n\nVous pouvez enregistrer votre carte en toute sécurité ici (environ une minute) :\n${url}\n\nN'hésitez pas à nous écrire si vous avez une question. À très bientôt !`;
}

// Le bouton « Message de caution » s'affiche tant que la caution n'est pas reçue : réservation
// avec numéro Beds24 (la page de caution en dépend), un montant à demander, jamais Airbnb.
export function cautionMessageApplicable(r: {
  canal: string | null;
  caution: string | null;
  cautionPayee: boolean;
  beds24BookingId?: string | null;
}): boolean {
  return Boolean(r.beds24BookingId) && !r.cautionPayee && Number(r.caution) > 0 && !(r.canal ?? "").toLowerCase().includes("airbnb");
}

// Prolongation en direct : réservation manuelle sans numéro Beds24 ni caution, dont la caution à
// recevoir se trouve sur la réservation d'origine (retrouvée à l'ouverture, voir
// lib/actions/caution-message.ts). Le bouton ne s'affiche que si cette recherche aboutit.
export function estProlongationSansCaution(r: {
  canal: string | null;
  caution: string | null;
  beds24BookingId?: string | null;
  notes?: string | null;
}): boolean {
  return !r.beds24BookingId && !(Number(r.caution) > 0) && !(r.canal ?? "").toLowerCase().includes("airbnb") && /prolongation/i.test(r.notes ?? "");
}

// Message de l'espace voyageur — Kamel, 2026-12-07 : un bouton "avec un texte expliquant cela
// qu'on envoie direct sur WhatsApp". Un seul lien, /sejour/[réservation], qui réunit ses documents,
// le choix de ses heures d'arrivée et de départ (15h / 11h, voir espace-voyageur.tsx), les extras
// payants et le contact du villa manager. Pas de numéro de téléphone dans le message : les
// voyageurs passent par WhatsApp, jamais par la ligne GSM (Kamel, 2026-12-06).
export function buildEspaceVoyageurMessage(guestName: string, villaNom: string, url: string, lang: MessageLang = "fr"): string {
  if (lang === "en") {
    return `Hello ${guestName},\n\nYour stay at ${villaNom} is coming up. We have prepared your personal guest area, where everything is in one place:\n\n• your documents to complete (police form, terms of stay, security deposit)\n• your arrival and departure times (arrival from 3 pm, departure until 11 am)\n• our on-site services: cook, driver, pool heating, luggage transfer\n• your access codes and your villa manager's contact\n\n${url}\n\nThis link is personal to you — keep it, it stays valid throughout your stay.\n\nSee you very soon!`;
  }
  return `Bonjour ${guestName},\n\nVotre séjour à ${villaNom} approche. Nous avons préparé votre espace personnel, où tout est réuni au même endroit :\n\n• vos documents à compléter (fiche de police, conditions de séjour, caution)\n• le choix de votre heure d'arrivée et de départ (arrivée à partir de 15h, départ jusqu'à 11h)\n• nos services sur place : cuisinière, chauffeur, chauffage de la piscine, transfert de bagages\n• vos codes d'accès et le contact de votre villa manager\n\n${url}\n\nCe lien vous est personnel : gardez-le, il reste valable pendant tout votre séjour.\n\nÀ très bientôt !`;
}
