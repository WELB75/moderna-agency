import type { MetadataRoute } from "next";

// Fiche d'installation de l'app (« Sur l'écran d'accueil ») : c'est elle qui permet à un iPhone de
// recevoir les notifications — iOS ne les autorise que pour une app ajoutée à l'écran d'accueil et
// déclarée « standalone ». Servie sur /manifest.webmanifest (hors contrôle Clerk, voir src/proxy.ts).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Superhosts",
    short_name: "Superhosts",
    description: "Gestion des locations : réservations, check-in / check-out, caisse, équipe.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    // Bordeaux comme l'écran de lancement (components/app/ecran-lancement.tsx) : sur Android, l'écran
    // d'ouverture du système puis celui de l'app se suivent sans flash blanc.
    background_color: "#660033",
    theme_color: "#660033",
    lang: "fr",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
