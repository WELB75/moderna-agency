"use client";

import "leaflet/dist/leaflet.css";
import { Fragment, useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Pane, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { MessageCircle, Search, X } from "lucide-react";
import { toWhatsAppUrl } from "@/lib/phone";
import { distanceKm } from "@/lib/geo";
import { matchesSearch } from "@/lib/text-match";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";

export type CarteDomaine = { id: string; nom: string; latitude: number; longitude: number };

export type CarteStaff = {
  id: string;
  nom: string;
  telephone: string | null;
  roles: ("menage" | "cuisine")[];
  latitude: number | null;
  longitude: number | null;
  positionMajAt: Date | null;
  occupeAujourdhui: boolean;
  // Triée par distance croissante — vide si position inconnue.
  distances: { domaineId: string; domaineNom: string; km: number }[];
};

const ROLE_LABEL: Record<"menage" | "cuisine", string> = { menage: "Ménage", cuisine: "Cuisine" };

// Nom d'usage de Kamel pour les domaines, différent du nom en base (historique — voir
// "Domaine Zaraba" dans db/schema.ts) : sur la carte, on affiche toujours le nom qu'il utilise
// à l'oral ("Moderna 1", "Moderna 2"), pas le nom technique de la fiche.
const DOMAINE_LABELS: Record<string, string> = {
  "Domaine Zaraba": "Moderna 1",
  "Domaine Moderna II": "Moderna 2",
  Noria: "Noria",
};
function domaineLabel(nom: string): string {
  return DOMAINE_LABELS[nom] ?? nom;
}

// Refonte du 2026-12-19 (Kamel : « revois complètement le design de cette section, faut que ce
// soit épuré […] je veux plus ce genre d'icône, c'est moche ») : plus de pictogramme sur la carte.
// - une personne = un simple point, vert si elle est disponible, rouge si elle est occupée ;
// - un domaine = une étiquette avec son nom (« Moderna 1 »), toujours lisible ;
// - le métier (ménage / cuisine) ne se lit plus par une couleur : il se filtre dans la liste.
// Les styles (.cp-*) sont dans globals.css, section « Carte du personnel », pour suivre le
// thème clair/sombre sans rien recalculer ici.
function echapperHtml(texte: string): string {
  return texte.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

// Mis en cache : la même instance d'icône d'un rendu à l'autre, sinon react-leaflet remplace le
// DOM de chaque marqueur à chaque survol.
const ICONES_POINT = new Map<string, L.DivIcon>();
function iconePoint(occupe: boolean, actif: boolean): L.DivIcon {
  const cle = `${occupe ? "occupe" : "dispo"}${actif ? "-actif" : ""}`;
  let icone = ICONES_POINT.get(cle);
  if (!icone) {
    // Boîte de 28 px (confortable au doigt) autour d'un point de 12 px.
    icone = L.divIcon({
      className: "cp-marqueur",
      html: `<span class="cp-point" data-etat="${occupe ? "occupe" : "dispo"}"${actif ? ' data-actif="1"' : ""}></span>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    ICONES_POINT.set(cle, icone);
  }
  return icone;
}

// iconSize [0,0] + contenu placé en CSS : l'étiquette prend la largeur de son texte au lieu d'être
// enfermée dans une boîte fixe. Elle se pose AU-DESSUS de l'emplacement exact (marqué d'un petit
// point), pas dessus : centrée, elle cachait les personnes les plus proches du domaine — celles
// qu'on cherche justement.
const ICONES_DOMAINE = new Map<string, L.DivIcon>();
function iconeDomaine(label: string): L.DivIcon {
  let icone = ICONES_DOMAINE.get(label);
  if (!icone) {
    icone = L.divIcon({ className: "cp-marqueur", html: `<span class="cp-domaine-point"></span><span class="cp-domaine">${echapperHtml(label)}</span>`, iconSize: [0, 0], iconAnchor: [0, 0] });
    ICONES_DOMAINE.set(label, icone);
  }
  return icone;
}

// Itinéraires façon Waze/Google Maps quand on sélectionne quelqu'un : un tracé vers CHAQUE
// domaine (pas juste le plus proche), une couleur fixe par domaine, avec durée — calculés via
// OpenRouteService (clé API gardée côté serveur, voir /api/personnel-itineraire/route.ts). Kamel,
// 2026-08-17 : "je veux tout les itineraires" — vers Moderna 1, Moderna 2 ET Noria en même temps,
// pas seulement le domaine le plus proche.
const ROUTE_COLORS = ["#2563eb", "#f97316", "#16a34a"]; // bleu, orange, vert — repli si domaine inconnu

// Couleur stable par domaine (indépendante de l'ordre de distance, pour que la même couleur
// représente toujours le même domaine d'une personne à l'autre).
const DOMAINE_ROUTE_COLORS: Record<string, string> = {
  "Domaine Zaraba": "#2563eb", // Moderna 1
  "Domaine Moderna II": "#f97316", // Moderna 2
  Noria: "#16a34a",
};
function domaineRouteColor(nom: string, fallbackIndex: number): string {
  return DOMAINE_ROUTE_COLORS[nom] ?? ROUTE_COLORS[fallbackIndex % ROUTE_COLORS.length];
}

type RouteOption = { coords: [number, number][]; durationSec: number; distanceM: number };
type DomaineRouteState = { domaineId: string; domaineNom: string; color: string; loading: boolean; error: string | null; route: RouteOption | null };

function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m}`;
}

// Un tracé par domaine (le premier itinéraire renvoyé, le plus rapide) plutôt que plusieurs
// alternatives vers une seule destination — plus lisible et couvre le vrai besoin ("vers quel
// domaine, combien de temps").
function useRoutesToAllDomaines(origin: [number, number] | null, domaines: CarteDomaine[]): DomaineRouteState[] {
  const [state, setState] = useState<Record<string, DomaineRouteState>>({});

  const key = origin ? `${origin[0]},${origin[1]}` : null;
  const domaineIdsKey = domaines.map((d) => d.id).join(",");

  useEffect(() => {
    if (!key || !origin || domaines.length === 0) {
      setState({});
      return;
    }
    const controller = new AbortController();
    setState(
      Object.fromEntries(
        domaines.map((d, i) => [d.id, { domaineId: d.id, domaineNom: d.nom, color: domaineRouteColor(d.nom, i), loading: true, error: null, route: null }])
      )
    );
    Promise.all(
      domaines.map(async (d, i): Promise<DomaineRouteState | null> => {
        const base = { domaineId: d.id, domaineNom: d.nom, color: domaineRouteColor(d.nom, i) };
        try {
          const url = `/api/personnel-itineraire?originLat=${origin[0]}&originLng=${origin[1]}&destLat=${d.latitude}&destLng=${d.longitude}`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) throw new Error("request-failed");
          const data: { routes?: RouteOption[]; error?: string } = await res.json();
          if (!data.routes || data.routes.length === 0) throw new Error(data.error ?? "no-route");
          return { ...base, loading: false, error: null, route: data.routes[0] };
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return null;
          return { ...base, loading: false, error: "Indisponible", route: null };
        }
      })
    ).then((results) => {
      setState((prev) => {
        const next = { ...prev };
        for (const r of results) if (r) next[r.domaineId] = r;
        return next;
      });
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key`/`domaineIdsKey` résument déjà origin+domaines
  }, [key, domaineIdsKey]);

  return domaines.map((d, i) => state[d.id] ?? { domaineId: d.id, domaineNom: d.nom, color: domaineRouteColor(d.nom, i), loading: false, error: null, route: null });
}

// Petite icône moto en trait fin, même esprit que les autres icônes de la carte (voir
// pastilleIcon/domaineIcon) plutôt qu'une icône de lucide-react (pas de scooter/moped dans le set).
function MopedIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="5" cy="18" r="3" />
      <circle cx="18" cy="18" r="3" />
      <path d="M5 18h1a2 2 0 0 0 2-2v-1a3 3 0 0 1 3-3h1" />
      <path d="M8 12h3l2-4h3" />
      <path d="M15 18h3l1-4h-3" />
      <path d="M9 6h3" />
    </svg>
  );
}

// Fond de carte. CARTO exige une clé API depuis l'automne 2026 : sans elle, chaque tuile Voyager
// arrive barrée d'un filigrane « API KEY REQUIRED ». Donc :
// - pas de clé → rendu OpenStreetMap standard, qui n'en demande pas ;
// - clé présente (NEXT_PUBLIC_CARTO_BASEMAPS_KEY, gratuite sur carto.com/basemaps/apikey) → Voyager,
//   plus net sur écran Retina et avec des noms de lieux en alphabet latin seulement.
// Dans les deux cas le fond est passé en gris par CSS (clair ou sombre selon le thème, voir
// .carte-personnel dans globals.css) : un plan neutre, sur lequel seuls les points ressortent.
const CLE_CARTO = process.env.NEXT_PUBLIC_CARTO_BASEMAPS_KEY?.trim();
const ATTRIBUTION_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const FOND_CARTE = CLE_CARTO
  ? {
      url: `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CLE_CARTO)}`,
      attribution: `${ATTRIBUTION_OSM} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
      maxNativeZoom: 20,
    }
  : {
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution: ATTRIBUTION_OSM,
      // OSM ne sert pas de tuiles au-delà du zoom 19 : au-dessus, Leaflet agrandit celles du 19.
      maxNativeZoom: 19,
    };

// iconSize [0,0] + position:absolute + translate(-50%,-50%) sur le contenu : sans ça, Leaflet
// enferme le divIcon dans une boîte par défaut de 12×12px qui tronquait le texte ("19 min"
// n'affichait qu'un "1"). Kamel, 2026-08-17 : "on voit pas bien les min sur le plan" + icône moto
// directement sur la bulle, pas seulement dans le panneau.
const MOPED_SVG_PATH =
  '<circle cx="5" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M5 18h1a2 2 0 0 0 2-2v-1a3 3 0 0 1 3-3h1"/><path d="M8 12h3l2-4h3"/><path d="M15 18h3l1-4h-3"/><path d="M9 6h3"/>';

function routeDurationIcon(color: string, label: string) {
  const html = `<span class="cp-duree" style="background:${color}"><svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MOPED_SVG_PATH}</svg>${label}</span>`;
  return L.divIcon({ className: "cp-marqueur", html, iconSize: [0, 0], iconAnchor: [0, 0] });
}

// Un tracé par domaine, sa couleur, et une bulle de durée posée au milieu — même esprit que les
// bulles "24 min" de Google Maps sur la capture de référence (Kamel, 2026-08-16).
function RoutesLayer({ domaineRoutes }: { domaineRoutes: DomaineRouteState[] }) {
  return (
    // Calque à part pour les bulles de durée : au-dessus des prénoms (650), sous les domaines (660).
    <Pane name="cp-durees" style={{ zIndex: 655 }}>
      {domaineRoutes.map((d) => {
        if (!d.route) return null;
        const midpoint = d.route.coords[Math.floor(d.route.coords.length / 2)];
        return (
          <Fragment key={d.domaineId}>
            <Polyline positions={d.route.coords} pathOptions={{ color: d.color, weight: 4, opacity: 0.9, lineCap: "round", lineJoin: "round" }} />
            {midpoint ? (
              <Marker position={midpoint} icon={routeDurationIcon(d.color, formatDuration(d.route.durationSec))} interactive={false} zIndexOffset={500} />
            ) : null}
          </Fragment>
        );
      })}
    </Pane>
  );
}

const ROLES_ORDRE = ["menage", "cuisine"] as const;
function libelleRoles(roles: ("menage" | "cuisine")[]): string {
  return ROLES_ORDRE.filter((r) => roles.includes(r))
    .map((r) => ROLE_LABEL[r])
    .join(" · ");
}

// « 0,4 km » : virgule française, toujours une décimale.
function formatKm(km: number): string {
  return `${km.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}

// Même code couleur que les points de la carte : vert = disponible, rouge = occupée.
function PointEtat({ occupe, className }: { occupe: boolean; className?: string }) {
  return <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", occupe ? "bg-rose-500" : "bg-emerald-500", className)} />;
}

function BoutonWhatsApp({ phone, nom }: { phone: string; nom: string }) {
  return (
    <a
      href={toWhatsAppUrl(phone)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Écrire à ${nom} sur WhatsApp`}
      title="WhatsApp"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-emerald-600 max-md:h-11 max-md:w-11 dark:hover:text-emerald-400"
    >
      <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
    </a>
  );
}

// Fiche de la personne sélectionnée, posée sur la carte : qui c'est, comment la joindre, et le
// trajet à moto vers CHAQUE domaine. Remplace à la fois l'ancienne bulle Leaflet du marqueur et
// l'ancien panneau « À moto vers… » : une seule fiche, donc une seule chose à lire.
// En haut de la carte : sur téléphone elle prend la largeur (les boutons +/- y sont masqués, on
// zoome au doigt) ; sur ordinateur elle se cale à droite, les boutons +/- restant à gauche
// (Kamel, 2026-08-17 : « ça touche le + et le - »).
function FicheSelection({ personne, domaineRoutes, onClose }: { personne: CarteStaff; domaineRoutes: DomaineRouteState[]; onClose: () => void }) {
  // Domaine le plus proche en premier (même ordre que la distance affichée dans la liste).
  const lignes = personne.distances.map((dist) => ({ dist, trajet: domaineRoutes.find((r) => r.domaineId === dist.domaineId) }));
  const enCalcul = lignes.some((l) => l.trajet?.loading);
  const aucunTrajet = !enCalcul && lignes.every((l) => !l.trajet?.route);
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-[400] flex justify-end">
      <div className="pointer-events-auto w-full rounded-2xl border bg-background/95 p-3.5 shadow-lg backdrop-blur-sm sm:w-72">
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-medium">
              <PointEtat occupe={personne.occupeAujourdhui} />
              <span className="truncate">{personne.nom}</span>
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {libelleRoles(personne.roles)} · {personne.occupeAujourdhui ? "Occupée aujourd'hui" : "Disponible"}
            </p>
          </div>
          {personne.telephone ? <BoutonWhatsApp phone={personne.telephone} nom={personne.nom} /> : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:h-11 max-md:w-11"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
        <ul className="mt-3 space-y-2 border-t pt-3">
          {lignes.map(({ dist, trajet }) => (
            <li key={dist.domaineId} className="flex items-center gap-2 text-xs">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: trajet?.color }} />
              <span className="min-w-0 flex-1 truncate">{domaineLabel(dist.domaineNom)}</span>
              {trajet?.loading ? (
                <span className="text-muted-foreground">calcul…</span>
              ) : trajet?.route ? (
                <>
                  <span className="font-medium tabular-nums">{formatDuration(trajet.route.durationSec)}</span>
                  <span className="w-14 text-right tabular-nums text-muted-foreground">{formatKm(trajet.route.distanceM / 1000)}</span>
                </>
              ) : (
                // Pas de trajet calculé (service d'itinéraires en panne) : on garde au moins la
                // distance à vol d'oiseau, plutôt qu'un « indisponible » qui ne dit rien.
                <span className="tabular-nums text-muted-foreground">{formatKm(dist.km)}</span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-center gap-1.5 text-[0.6875rem] text-muted-foreground">
          {aucunTrajet ? null : <MopedIcon className="h-3 w-3 shrink-0" />}
          <span className="truncate">
            {aucunTrajet ? "À vol d'oiseau, trajets indisponibles" : "À moto"}
            {personne.positionMajAt ? ` · position ${formatDistanceToNow(personne.positionMajAt, { locale: fr, addSuffix: true })}` : ""}
          </span>
        </p>
      </div>
    </div>
  );
}

// Plusieurs personnes peuvent partager exactement la même position (ex. colocataires) — sans
// décalage, leurs marqueurs se superposent pile et une seule reste visible/cliquable. On les
// écarte légèrement en cercle autour du point réel, uniquement pour l'AFFICHAGE (les distances
// aux domaines, elles, restent calculées sur la vraie position). Kamel, 2026-08-12 : "on voit
// pas les 3, écarte-les un peu qu'elles soient visibles direct".
const RAYON_ECART_DEGRES = 0.007; // ~770m, pour rester distinctes même dans la vue "tout voir" au chargement

type TooltipDirection = "right" | "left" | "top" | "bottom";
type DisplayPosition = { position: [number, number]; direction: TooltipDirection };

// L'étiquette (nom en permanence affiché) part toujours vers la droite par défaut — pour un
// groupe écarté en cercle, ça les fait toutes se chevaucher au même endroit même si les points
// eux-mêmes sont séparés. On fait pointer chaque étiquette vers l'extérieur du cercle (l'axe
// dominant de son angle), pas toujours à droite. Kamel, 2026-08-12 : "elles se chevauchent".
function directionForAngle(angle: number): TooltipDirection {
  const composanteEst = Math.cos(angle);
  const composanteNord = Math.sin(angle);
  if (Math.abs(composanteEst) >= Math.abs(composanteNord)) return composanteEst >= 0 ? "right" : "left";
  return composanteNord >= 0 ? "top" : "bottom";
}

// Regrouper seulement les coordonnées EXACTEMENT identiques ratait un cas réel : deux personnes
// qui n'habitent pas au même endroit mais suffisamment proches pour que leurs marqueurs se
// chevauchent quand même à faible zoom — la pastille dispo/occupée de l'une se retrouvait
// entièrement cachée sous le marqueur de l'autre (repéré par Kamel, 2026-08-13 : "on voit pas si
// c'est vert ou rouge"). Un simple chevauchement de couleur se voit encore ; une pastille
// complètement recouverte, non — donc on regroupe par PROXIMITÉ (clustering glouton), pas par
// égalité stricte.
const SEUIL_PROXIMITE_KM = 1;

function declusterPositions(staff: CarteStaff[]): Map<string, DisplayPosition> {
  const avecPosition = staff.filter(
    (s): s is CarteStaff & { latitude: number; longitude: number } => s.latitude !== null && s.longitude !== null
  );
  const clusters: { lat: number; lng: number; membres: CarteStaff[] }[] = [];
  for (const s of avecPosition) {
    const proche = clusters.find((c) => distanceKm(c.lat, c.lng, s.latitude, s.longitude) < SEUIL_PROXIMITE_KM);
    if (proche) proche.membres.push(s);
    else clusters.push({ lat: s.latitude, lng: s.longitude, membres: [s] });
  }
  const positions = new Map<string, DisplayPosition>();
  for (const cluster of clusters) {
    if (cluster.membres.length === 1) {
      const s = cluster.membres[0];
      positions.set(s.id, { position: [s.latitude!, s.longitude!], direction: "right" });
      continue;
    }
    // Écart autour du centre du groupe (moyenne), pas juste de la première personne — plus
    // naturel quand les positions réelles ne sont pas déjà toutes au même point.
    const centreLat = cluster.membres.reduce((somme, s) => somme + s.latitude!, 0) / cluster.membres.length;
    const centreLng = cluster.membres.reduce((somme, s) => somme + s.longitude!, 0) / cluster.membres.length;
    const correctionLongitude = Math.cos((centreLat * Math.PI) / 180) || 1;
    cluster.membres.forEach((s, i) => {
      const angle = (2 * Math.PI * i) / cluster.membres.length;
      positions.set(s.id, {
        position: [centreLat + RAYON_ECART_DEGRES * Math.sin(angle), centreLng + (RAYON_ECART_DEGRES * Math.cos(angle)) / correctionLongitude],
        direction: directionForAngle(angle),
      });
    });
  }
  return positions;
}

// En dessous de ce zoom, trop de marqueurs sont proches les uns des autres à l'écran pour que
// leurs étiquettes tiennent sans se marcher dessus (vu sur la vue "tout voir" avec le personnel
// groupé autour de Marrakech) — au-delà, les étiquettes réapparaissent. Kamel, 2026-08-12 :
// "trouve un moyen que ce soit plus propre, ça fait brouillon".
const ZOOM_MIN_ETIQUETTES = 13;

function useZoomActuel() {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return zoom;
}

// Au chargement, on veut toujours tout voir d'un coup (domaines + personnel) plutôt qu'un
// centrage/zoom fixe qui peut couper des marqueurs éloignés — Kamel, 2026-08-12 : "quand on se
// connecte je veux toujours voir tout sur la map". Seulement au montage (pas à chaque
// sélection dans la liste, sinon ça annulerait le fly-to de FlyToSelected).
function FitAllOnMount({ points }: { points: [number, number][] }) {
  const map = useMap();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontairement une seule fois, au montage
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 13);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
  }, []);
  return null;
}

// Cadre sur la personne ET tous les domaines (pas juste un flyTo zoomé sur la personne) pour que
// les tracés dessinés jusqu'à chaque domaine restent visibles. Kamel, 2026-08-17 : "on voit rien
// du tout" — le popup qui s'ouvrait automatiquement cachait les tracés fraîchement dessinés, donc
// on ne l'ouvre plus ici (les mêmes infos sont déjà dans la carte latérale).
function FlyToSelected({
  selectedId,
  displayPositions,
  domaines,
}: {
  selectedId: string | null;
  displayPositions: Map<string, DisplayPosition>;
  domaines: CarteDomaine[];
}) {
  const map = useMap();
  useEffect(() => {
    if (!selectedId) return;
    const entry = displayPositions.get(selectedId);
    if (!entry) return;
    if (domaines.length === 0) {
      map.flyTo(entry.position, 14, { duration: 0.8 });
      return;
    }
    const bounds = L.latLngBounds([entry.position, ...domaines.map((d) => [d.latitude, d.longitude] as [number, number])]);
    // Marge haute plus large : la fiche de la personne (FicheSelection) est posée en haut de la carte.
    map.flyToBounds(bounds, { paddingTopLeft: [50, 190], paddingBottomRight: [50, 60], duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `domaines` est stable en pratique (props du parent)
  }, [selectedId, displayPositions, map]);
  return null;
}

// Rendu des marqueurs (domaines + personnel), séparé de PersonnelCarte parce que useZoomActuel
// (comme useMap) n'est utilisable que dans un descendant de MapContainer.
function MarkersLayer({
  domaines,
  staff,
  displayPositions,
  selectedId,
  hoveredId,
  setSelectedId,
  setHoveredId,
}: {
  domaines: CarteDomaine[];
  staff: CarteStaff[];
  displayPositions: Map<string, DisplayPosition>;
  selectedId: string | null;
  hoveredId: string | null;
  setSelectedId: (id: string | null) => void;
  setHoveredId: (id: string | null) => void;
}) {
  const zoom = useZoomActuel();
  const afficherEtiquettes = zoom >= ZOOM_MIN_ETIQUETTES;
  // Un clic dans le vide referme la fiche et efface les tracés (un clic sur un marqueur ne
  // remonte pas jusqu'à la carte, donc il ne déclenche pas ceci).
  useMapEvents({ click: () => setSelectedId(null) });

  return (
    <>
      {/* Calque au-dessus de tout le reste (points, prénoms, bulles de durée) : le nom d'un domaine
          n'est jamais recouvert. Kamel, 2026-08-13 : « qu'on voit toujours les domaines ». */}
      <Pane name="cp-domaines" style={{ zIndex: 660 }}>
        {domaines.map((d) => (
          <Marker key={d.id} position={[d.latitude, d.longitude]} icon={iconeDomaine(domaineLabel(d.nom))} interactive={false} />
        ))}
      </Pane>
      {staff
        .filter((s) => displayPositions.has(s.id))
        .map((s) => {
          const { position, direction } = displayPositions.get(s.id)!;
          const actif = s.id === selectedId || s.id === hoveredId;
          const offset: [number, number] =
            direction === "right" ? [9, 0] : direction === "left" ? [-9, 0] : direction === "top" ? [0, -9] : [0, 9];
          return (
            <Marker
              key={s.id}
              position={position}
              icon={iconePoint(s.occupeAujourdhui, actif)}
              zIndexOffset={actif ? 600 : 0}
              eventHandlers={{
                click: () => setSelectedId(s.id),
                mouseover: () => setHoveredId(s.id),
                mouseout: () => setHoveredId(null),
              }}
            >
              {/* Le prénom s'affiche dès qu'on a assez zoomé — ou tout de suite pour la personne
                  survolée, quel que soit le zoom (celui de la personne sélectionnée est déjà dans
                  sa fiche). */}
              {afficherEtiquettes || s.id === hoveredId ? (
                <Tooltip permanent direction={direction} offset={offset} className="cp-etiquette">
                  {s.nom}
                </Tooltip>
              ) : null}
            </Marker>
          );
        })}
    </>
  );
}

// « Leaflet » en préfixe de la mention légale n'apporte rien : on ne garde que le crédit du fond
// de carte (© OpenStreetMap…), qui lui est obligatoire.
function MentionSobre() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl?.setPrefix(false);
  }, [map]);
  return null;
}

type FiltreRole = "tous" | "menage" | "cuisine";
const FILTRES_ROLE: { valeur: FiltreRole; label: string }[] = [
  { valeur: "tous", label: "Toutes" },
  { valeur: "menage", label: "Ménage" },
  { valeur: "cuisine", label: "Cuisine" },
];

export function PersonnelCarte({ staff, domaines }: { staff: CarteStaff[]; domaines: CarteDomaine[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtreRole, setFiltreRole] = useState<FiltreRole>("tous");
  const carteRef = useRef<HTMLDivElement>(null);
  const lignesRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const filtrer = (texte: string, role: FiltreRole) =>
    staff.filter((s) => (role === "tous" || s.roles.includes(role)) && (!texte || matchesSearch(s.nom, texte)));

  // La recherche et le filtre métier s'appliquent à la liste ET aux points de la carte (moins de
  // bruit pour repérer quelqu'un). Kamel, 2026-08-13 : "trouver direct sur le plan et la barre
  // latérale".
  const staffFiltre = filtrer(recherche, filtreRole);
  const avecPosition = staffFiltre.filter((s) => s.latitude !== null && s.longitude !== null);
  const sansPosition = staffFiltre.filter((s) => s.latitude === null || s.longitude === null);

  // S'il ne reste qu'une seule personne après la frappe, on vole directement vers elle.
  const surRecherche = (texte: string) => {
    setRecherche(texte);
    const restants = filtrer(texte, filtreRole);
    if (texte && restants.length === 1 && restants[0].latitude !== null) setSelectedId(restants[0].id);
  };

  const displayPositions = declusterPositions(staff);
  const points = [...[...displayPositions.values()].map((d) => d.position), ...domaines.map((d) => [d.latitude, d.longitude] as [number, number])];
  const center: [number, number] = points.length > 0 ? points[0] : [31.6295, -7.9811];
  const staffOccupees = staffFiltre.filter((s) => s.occupeAujourdhui).length;
  const staffDisponibles = staffFiltre.length - staffOccupees;

  // Itinéraires vers CHAQUE domaine pour la personne sélectionnée (voir RoutesLayer et
  // FicheSelection plus haut).
  const selectedStaff = selectedId ? staff.find((s) => s.id === selectedId) : undefined;
  const routeOrigin: [number, number] | null =
    selectedStaff?.latitude != null && selectedStaff?.longitude != null ? [selectedStaff.latitude, selectedStaff.longitude] : null;
  const domaineRoutes = useRoutesToAllDomaines(routeOrigin, domaines);

  // Liste et carte restent synchronisées dans les deux sens. Sur ordinateur (côte à côte), la
  // ligne de la personne choisie sur la carte défile jusqu'à être visible dans la liste. Sur
  // téléphone (carte au-dessus, liste en dessous), choisir quelqu'un dans la liste remonte à la
  // carte, sinon on ne voit ni sa fiche ni ses trajets.
  useEffect(() => {
    if (!selectedId) return;
    if (window.matchMedia("(min-width: 1024px)").matches) {
      lignesRef.current.get(selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else {
      carteRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [selectedId]);

  const ligne = (s: CarteStaff) => {
    const proche = s.distances[0];
    const aPosition = s.latitude !== null && s.longitude !== null;
    const actif = selectedId === s.id || hoveredId === s.id;
    const identite = (
      <>
        <PointEtat occupe={s.occupeAujourdhui} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{s.nom}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {libelleRoles(s.roles)}
            {s.occupeAujourdhui ? " · Occupée" : ""}
          </span>
        </span>
        {aPosition && proche ? (
          <span className="shrink-0 text-right">
            <span className="block text-sm tabular-nums">{formatKm(proche.km)}</span>
            <span className="block text-xs text-muted-foreground">{domaineLabel(proche.domaineNom)}</span>
          </span>
        ) : null}
      </>
    );
    return (
      <div
        key={s.id}
        ref={(el) => {
          if (el) lignesRef.current.set(s.id, el);
          else lignesRef.current.delete(s.id);
        }}
        className={cn("flex items-center gap-1 rounded-xl pr-1 transition-colors", aPosition && "hover:bg-muted/60", actif && "bg-muted")}
      >
        {aPosition ? (
          <button
            type="button"
            onClick={() => setSelectedId(s.id)}
            onMouseEnter={() => setHoveredId(s.id)}
            onMouseLeave={() => setHoveredId(null)}
            aria-pressed={selectedId === s.id}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-2.5 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:py-3"
          >
            {identite}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 max-md:py-3">{identite}</div>
        )}
        {s.telephone ? <BoutonWhatsApp phone={s.telephone} nom={s.nom} /> : <span className="w-9 shrink-0 max-md:w-11" />}
      </div>
    );
  };

  return (
    <div className="carte-personnel flex flex-col lg:h-full lg:flex-row">
      <aside className="order-2 flex min-h-0 flex-col lg:order-1 lg:w-[22rem] lg:shrink-0 lg:border-r">
        <div className="space-y-3 px-4 pb-2 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
            <input
              value={recherche}
              onChange={(e) => surRecherche(e.target.value)}
              placeholder="Chercher un prénom"
              aria-label="Chercher un prénom"
              className="w-full rounded-full border border-transparent bg-muted py-2 pl-9 pr-9 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground/20 max-md:min-h-11 md:text-sm"
            />
            {recherche ? (
              <button
                type="button"
                onClick={() => surRecherche("")}
                aria-label="Effacer"
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground max-md:h-11 max-md:w-11"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Filtrer par métier">
            {FILTRES_ROLE.map((f) => (
              <button
                key={f.valeur}
                type="button"
                onClick={() => setFiltreRole(f.valeur)}
                aria-pressed={filtreRole === f.valeur}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors max-md:min-h-9 max-md:px-4 max-md:text-sm",
                  filtreRole === f.valeur ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 px-2 pb-4 lg:overflow-y-auto">
          {staffFiltre.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">{staff.length === 0 ? "Personne d'actif pour l'instant." : "Aucun résultat."}</p>
          ) : (
            <>
              {avecPosition.length > 0 ? (
                <p className="px-2 pb-1 pt-2 text-[0.6875rem] text-muted-foreground">La plus proche d&apos;un domaine d&apos;abord</p>
              ) : null}
              {avecPosition.map(ligne)}
              {sansPosition.length > 0 ? (
                <p className={cn("px-2 pb-1 text-[0.6875rem] text-muted-foreground", avecPosition.length > 0 ? "mt-3 border-t pt-4" : "pt-2")}>
                  Position pas encore partagée · {sansPosition.length}
                </p>
              ) : null}
              {sansPosition.map(ligne)}
            </>
          )}
        </div>
      </aside>

      <div ref={carteRef} className="relative order-1 min-w-0 scroll-mt-12 lg:order-2 lg:flex-1">
        {/* Sur mobile, la carte doit dominer l'écran à l'arrivée sur l'onglet (comme une vraie
            app de carte type Airbnb/Uber) plutôt qu'un petit aperçu — Kamel, 2026-08-12. */}
        <MapContainer center={center} zoom={12} scrollWheelZoom style={{ height: "70vh", width: "100%" }} className="lg:!h-full">
          <TileLayer attribution={FOND_CARTE.attribution} url={FOND_CARTE.url} maxNativeZoom={FOND_CARTE.maxNativeZoom} maxZoom={20} />
          <MentionSobre />
          <FitAllOnMount points={points} />
          <FlyToSelected selectedId={selectedId} displayPositions={displayPositions} domaines={domaines} />
          <MarkersLayer
            domaines={domaines}
            staff={staffFiltre}
            displayPositions={displayPositions}
            selectedId={selectedId}
            hoveredId={hoveredId}
            setSelectedId={setSelectedId}
            setHoveredId={setHoveredId}
          />
          <RoutesLayer domaineRoutes={domaineRoutes} />
        </MapContainer>
        {selectedStaff && routeOrigin ? <FicheSelection personne={selectedStaff} domaineRoutes={domaineRoutes} onClose={() => setSelectedId(null)} /> : null}
        {/* Résumé flottant façon Airbnb/Uber : qui est libre, visible d'un coup d'œil — et qui sert
            aussi de légende aux points (vert = disponible, rouge = occupée). */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[400] flex justify-center max-sm:bottom-8">
          <div className="flex items-center gap-3 rounded-full border bg-background/95 px-3.5 py-1.5 text-xs shadow-sm backdrop-blur-sm">
            <span className="flex items-center gap-1.5">
              <PointEtat occupe={false} />
              <span className="font-medium tabular-nums">{staffDisponibles}</span>
              <span className="text-muted-foreground">disponible{staffDisponibles > 1 ? "s" : ""}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <PointEtat occupe />
              <span className="font-medium tabular-nums">{staffOccupees}</span>
              <span className="text-muted-foreground">occupée{staffOccupees > 1 ? "s" : ""}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
