import type { VolDonnees } from "@/lib/flightaware";
import { arriveeMs, etatVol, hhmmMaroc, retardArriveeMin } from "@/lib/vol-etat";

// Message pour le chauffeur qui récupère le client à l'aéroport (Kamel, 2026-12-18). Français ou
// darija marocaine (jamais arabe littéraire). Jamais envoyé tout seul : l'envoi automatique au
// personnel est en pause, la personne ouvre WhatsApp elle-même.
export type LangueMessage = "fr" | "ar";
export type ContexteMessage = { client: string; villa: string; nbVoyageurs: number | null; numeroVol: string; vol: VolDonnees | null };

const hFr = (iso: string | null) => hhmmMaroc(iso).replace(":", "h");

export function messageChauffeur(langue: LangueMessage, c: ContexteMessage): string {
  const { client, villa, nbVoyageurs, numeroVol, vol } = c;
  const pers = nbVoyageurs ? nbVoyageurs : null;
  if (!vol) {
    return langue === "fr"
      ? `Bonjour, un client est à récupérer à l'aéroport de Marrakech Menara (RAK).\n\nClient : ${client}${pers ? ` (${pers} personnes)` : ""}\nVol : ${numeroVol}\nDestination : ${villa}\n\nJe vous confirme l'heure d'arrivée dès que je l'ai. Merci.`
      : `السلام، عندنا كليان خاصك تجيبو من مطار مراكش المنارة (RAK).\n\nالكليان: ${client}${pers ? ` (${pers} ديال الناس)` : ""}\nالطيارة: ${numeroVol}\nغادي تديهم لـ ${villa}\n\nغادي نعلمك بوقت الوصول ملي نعرفو. شكرا.`;
  }
  const e = etatVol(vol);
  const arr = arriveeMs(vol);
  const arrIso = Number.isFinite(arr) ? new Date(arr).toISOString() : null;
  const retard = retardArriveeMin(vol);
  const ville = vol.origine.ville || vol.origine.iata;
  const ligneClient = langue === "fr" ? `Client : ${client}${pers ? ` (${pers} personnes)` : ""}` : `الكليان: ${client}${pers ? ` (${pers} ديال الناس)` : ""}`;
  const retardFr = retard !== null && retard >= 5 ? `, soit ${retard} min de retard sur l'horaire prévu` : retard !== null && retard <= -5 ? `, soit ${-retard} min d'avance` : "";
  const retardAr = retard !== null && retard >= 5 ? ` (${retard} دقيقة تأخير)` : retard !== null && retard <= -5 ? ` (${-retard} دقيقة بكري)` : "";

  if (e === "annule") {
    return langue === "fr"
      ? `Bonjour, le vol ${numeroVol} de ${client} est annulé. Ne vous déplacez pas, je vous préviens dès que je connais le nouveau vol. Merci.`
      : `السلام، الطيارة ${numeroVol} ديال ${client} تلغات. ماتتحركش، غادي نعلمك ملي نعرفو الطيارة الجديدة. شكرا.`;
  }
  if (e === "atterri") {
    const pose = hhmmMaroc(vol.posee ?? vol.arrReel);
    return langue === "fr"
      ? `Bonjour, l'avion de ${client} (vol ${numeroVol}) vient d'atterrir à ${pose.replace(":", "h")}. Le client sort de l'aéroport d'ici 20 à 40 minutes.\n\nDestination : ${villa}. Merci.`
      : `السلام، طيارة ${client} (${numeroVol}) هبطات على ${pose}. الكليان غادي يخرج من المطار من بعد 20 حتى 40 دقيقة تقريبا.\n\nغادي تديهم لـ ${villa}. شكرا.`;
  }
  if (e === "en_vol" || e === "decolle" || e === "deroute") {
    const dep = hhmmMaroc(vol.decolle ?? vol.depReel);
    return langue === "fr"
      ? `Bonjour, l'avion est parti de ${ville} à ${dep.replace(":", "h")} (heure du Maroc).\n\n${ligneClient}\nVol : ${numeroVol}\nArrivée estimée à Marrakech : ${hFr(arrIso)}${retardFr}\nDestination : ${villa}\n\nMerci d'être à l'aéroport 15 minutes avant.`
      : `السلام، الطيارة طلعات من ${ville} على ${dep} (وقت المغرب).\n\n${ligneClient}\nالطيارة: ${numeroVol}\nغادي تهبط فمراكش على ${hhmmMaroc(arrIso)}${retardAr}\nغادي تديهم لـ ${villa}\n\nكون فالمطار 15 دقيقة قبل، شكرا.`;
  }
  return langue === "fr"
    ? `Bonjour, un client est à récupérer à l'aéroport de Marrakech Menara (RAK).\n\n${ligneClient}\nVol : ${numeroVol} depuis ${ville}\nArrivée prévue : ${hFr(arrIso)} (heure du Maroc)${retardFr}\nDestination : ${villa}\n\nJe vous préviens dès que l'avion décolle ou si l'horaire change. Merci.`
    : `السلام، عندنا كليان خاصك تجيبو من مطار مراكش المنارة (RAK).\n\n${ligneClient}\nالطيارة: ${numeroVol} جاية من ${ville}\nغادي تهبط على ${hhmmMaroc(arrIso)} (وقت المغرب)${retardAr}\nغادي تديهم لـ ${villa}\n\nغادي نعلمك ملي تطلع الطيارة ولا إيلا تبدل الوقت. شكرا.`;
}
