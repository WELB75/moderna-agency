// Photos des fiches de l'espace hébergements, reprises des annonces Airbnb (Kamel, 2026-12-23 :
// « les dernières photos sont sur Airbnb »). Règles pures, sans réseau, testées dans
// hebergement-photos.test.ts. Les photos sont toujours copiées chez nous (R2) : jamais un lien
// vers Airbnb, qui change dès qu'une photo est remplacée.

export const PHOTOS_MAX = 100; // le maximum d'une annonce Airbnb

// Numéro d'annonce Airbnb dans un lien d'annonce (« /rooms/123 »), un lien iCal (« /ical/123.ics »)
// ou tapé tel quel.
export function idAnnonceAirbnb(texte: string | null | undefined): string | null {
  const t = String(texte ?? "").trim();
  const m = t.match(/\/rooms\/(?:plus\/)?(\d{5,})/) ?? t.match(/\/ical\/(\d{5,})\.ics/) ?? t.match(/^(\d{5,})$/);
  return m ? m[1] : null;
}

// Photos de l'annonce trouvées dans la page Airbnb, dans l'ordre de l'annonce, sans doublon. On
// écarte les photos de profil et les images du site ; si la page mêle d'autres annonces, on ne
// garde que celles de l'annonce demandée.
export function photosDansPageAirbnb(html: string, idAnnonce?: string | null): string[] {
  const texte = html.replace(/\\u002F/gi, "/").replace(/\\\//g, "/");
  const vues = new Set<string>();
  const toutes: string[] = [];
  for (const m of texte.matchAll(/https:\/\/a0\.muscache\.com\/im\/pictures\/[A-Za-z0-9/_%.=-]+?\.(?:jpe?g|png|webp)/gi)) {
    const u = m[0];
    if (/\/pictures\/user\/|platform-assets|\/pictures\/airflow\//i.test(u)) continue;
    if (vues.has(u)) continue;
    vues.add(u);
    toutes.push(u);
  }
  const annonce = toutes.filter((u) => /\/Hosting-/i.test(u));
  if (idAnnonce) {
    const exactes = annonce.filter((u) => u.includes(`Hosting-${idAnnonce}/`));
    if (exactes.length >= 3) return exactes.slice(0, PHOTOS_MAX);
  }
  return (annonce.length >= 3 ? annonce : toutes).slice(0, PHOTOS_MAX);
}

// Liens de photos collés à la main, un par ligne : https uniquement, pas d'adresse interne.
export function liensPhotos(texte: string): string[] {
  const vus = new Set<string>();
  const out: string[] = [];
  for (const brut of texte.split(/\s+/)) {
    let u: URL;
    try { u = new URL(brut.trim()); } catch { continue; }
    if (u.protocol !== "https:" || !u.hostname.includes(".") || /^[\d.]+$/.test(u.hostname) || u.hostname.endsWith(".local")) continue;
    if (/airbnb\.[a-z.]+$/i.test(u.hostname)) continue; // un lien d'annonce n'est pas une photo
    if (vus.has(u.href)) continue;
    vus.add(u.href);
    out.push(u.href);
  }
  return out.slice(0, PHOTOS_MAX);
}

// Adresse à télécharger : sur le CDN d'Airbnb on demande 1 200 px de large, bien assez pour un
// téléphone comme pour un écran, et trois à quatre fois plus léger que l'original.
export function adresseTelechargement(url: string): string {
  const u = new URL(url);
  if (u.hostname === "a0.muscache.com") { u.search = ""; u.searchParams.set("im_w", "1200"); }
  return u.href;
}
