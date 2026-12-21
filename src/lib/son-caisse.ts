// Son de caisse (« cha-ching ») joué à chaque nouvelle réservation quand l'app est ouverte
// (Kamel, 2026-12-19 : « un effet sonore de caisse, comme si on encaissait de l'argent »).
//
// Fabriqué à la volée avec l'API audio du navigateur — aucun fichier son à charger ni à licencier :
// un déclic de tiroir (souffle bref + coup sourd), puis deux tintements de cloche rapprochés.
//
// Limite du web, pas de l'app : une notification reçue app fermée ou écran verrouillé sonne avec
// le son habituel du téléphone — un site ne peut pas choisir ce son-là. Ce « cha-ching » ne se
// joue donc que lorsque Superhosts est ouvert sur l'appareil.

export const CLE_SON_CAISSE = "superhosts-son-caisse";

// Durée totale du son, en secondes (sert aussi au test hors ligne).
export const DUREE_SON_CAISSE = 1.3;

type ContexteAudio = BaseAudioContext;

// Un tintement : quelques partiels inharmoniques (c'est ce qui fait « métal » plutôt que « bip »),
// attaque immédiate, extinction douce.
function tintement(ctx: ContexteAudio, sortie: AudioNode, debut: number, frequence: number, volume: number, duree: number) {
  const partiels: [number, number][] = [
    [1, 1],
    [2.76, 0.45],
    [5.4, 0.22],
    [8.93, 0.1],
  ];
  for (const [rapport, part] of partiels) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequence * rapport;
    gain.gain.setValueAtTime(0.0001, debut);
    gain.gain.exponentialRampToValueAtTime(volume * part, debut + 0.004);
    // Les partiels aigus s'éteignent plus vite, comme sur une vraie cloche.
    gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree / (1 + (rapport - 1) * 0.35));
    osc.connect(gain).connect(sortie);
    osc.start(debut);
    osc.stop(debut + duree + 0.05);
  }
}

// Le « cha » : le tiroir qui s'ouvre — un souffle très court et un coup sourd.
function declic(ctx: ContexteAudio, sortie: AudioNode, debut: number, volume: number) {
  const duree = 0.07;
  const tampon = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duree), ctx.sampleRate);
  const donnees = tampon.getChannelData(0);
  // Bruit pseudo-aléatoire à graine fixe : le son est identique à chaque fois.
  let graine = 22222;
  for (let i = 0; i < donnees.length; i++) {
    graine = (graine * 16807) % 2147483647;
    donnees[i] = (graine / 2147483647) * 2 - 1;
  }
  const souffle = ctx.createBufferSource();
  souffle.buffer = tampon;
  const filtre = ctx.createBiquadFilter();
  filtre.type = "bandpass";
  filtre.frequency.value = 2600;
  filtre.Q.value = 0.8;
  const gainSouffle = ctx.createGain();
  gainSouffle.gain.setValueAtTime(volume, debut);
  gainSouffle.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
  souffle.connect(filtre).connect(gainSouffle).connect(sortie);
  souffle.start(debut);

  const coup = ctx.createOscillator();
  const gainCoup = ctx.createGain();
  coup.type = "sine";
  coup.frequency.setValueAtTime(170, debut);
  coup.frequency.exponentialRampToValueAtTime(70, debut + 0.09);
  gainCoup.gain.setValueAtTime(volume * 0.9, debut);
  gainCoup.gain.exponentialRampToValueAtTime(0.0001, debut + 0.1);
  coup.connect(gainCoup).connect(sortie);
  coup.start(debut);
  coup.stop(debut + 0.12);
}

// Programme le son complet sur ce contexte audio, à partir de `debut` (secondes du contexte).
export function programmerSonCaisse(ctx: ContexteAudio, debut: number = ctx.currentTime): void {
  const sortie = ctx.createGain();
  sortie.gain.value = 0.85;
  sortie.connect(ctx.destination);
  declic(ctx, sortie, debut, 0.5);
  tintement(ctx, sortie, debut + 0.085, 2093, 0.32, 0.75); // do aigu
  tintement(ctx, sortie, debut + 0.215, 2637, 0.3, 1.05); // mi : le « ching » qui reste
}

// Tintement des autres notifications (message, espace voyageur, urgence, annonce) quand l'app est
// à l'écran (Kamel, 2026-12-21 : « je veux du son avec la notif »). Deux notes montantes, sans le
// déclic de tiroir : on distingue à l'oreille une alerte d'une réservation qui tombe.
export const DUREE_SON_NOTIFICATION = 0.95;

export function programmerSonNotification(ctx: ContexteAudio, debut: number = ctx.currentTime): void {
  const sortie = ctx.createGain();
  sortie.gain.value = 0.85;
  sortie.connect(ctx.destination);
  tintement(ctx, sortie, debut, 1319, 0.3, 0.5); // mi
  tintement(ctx, sortie, debut + 0.14, 1760, 0.28, 0.8); // la
}

// ---------------------------------------------------------------------------------------------
// Dans la page

let contexte: AudioContext | null = null;

export function sonCaisseActif(): boolean {
  try {
    return localStorage.getItem(CLE_SON_CAISSE) !== "0";
  } catch {
    return true;
  }
}

export function reglerSonCaisse(actif: boolean): void {
  try {
    localStorage.setItem(CLE_SON_CAISSE, actif ? "1" : "0");
  } catch {
    // stockage indisponible (navigation privée) : le réglage vaut pour cette page seulement
  }
}

// Les navigateurs ne laissent une page émettre du son qu'après un premier geste de l'utilisateur :
// à appeler dans un toucher ou un clic. Sans effet ensuite.
export function preparerSonCaisse(): void {
  try {
    if (!contexte) {
      const Classe = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Classe) return;
      contexte = new Classe();
    }
    if (contexte.state === "suspended") void contexte.resume().catch(() => undefined);
  } catch {
    contexte = null;
  }
}

// Joue le son si la page en a le droit (un geste a déjà eu lieu). Renvoie false sinon.
export function jouerSonCaisse(): boolean {
  if (!contexte || contexte.state !== "running") return false;
  try {
    programmerSonCaisse(contexte);
    return true;
  } catch {
    return false;
  }
}

// Même règle pour le tintement des autres notifications.
export function jouerSonNotification(): boolean {
  if (!contexte || contexte.state !== "running") return false;
  try {
    programmerSonNotification(contexte);
    return true;
  } catch {
    return false;
  }
}
