import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Plan Hobby : 5 000 transformations d'images par mois pour toute l'équipe (4,4 K utilisées au
    // 5 déc. 2026). Par défaut Next retransforme chaque image toutes les 4 h ; les photos viennent
    // de R2 (ex-Vercel Blob), dont l'adresse change à chaque nouvel envoi, donc un cache de 31
    // jours ne sert jamais une image périmée.
    minimumCacheTTL: 2678400,
    remotePatterns: [
      // Cloudflare R2 (src/lib/storage/r2.ts) : sous-domaine r2.dev du bucket ou domaine custom
      // défini par R2_PUBLIC_URL.
      { protocol: "https", hostname: "*.r2.dev" },
      ...(process.env.R2_PUBLIC_URL ? [{ protocol: "https" as const, hostname: new URL(process.env.R2_PUBLIC_URL).hostname }] : []),
      // Anciennes URL Vercel Blob encore en base tant que scripts/migrer-blob-vers-r2.ts n'a pas
      // tourné — à retirer ensuite.
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
  experimental: {
    // La fiche police/gendarmerie envoie plusieurs photos (passeports + signatures) en un seul
    // appel de Server Action quand plusieurs adultes/enfants sont sur le même lien groupé —
    // ça dépasse vite la limite par défaut de 1 Mo.
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
  // Crash récurrent "ERR_DLOPEN_FAILED: libvips-cpp.so ... cannot open shared object file" sur
  // /documents, /securite, etc. : le traçage de fichiers de Next.js ne détecte pas que le
  // binaire natif de sharp (dans @img/sharp-linux-x64 / @img/sharp-libvips-linux-x64) est
  // nécessaire au runtime — bug connu de sharp+Vercel, PAS un problème de scripts npm bloqués
  // (la tentative précédente via allowScripts dans package.json était inerte, aucun outil ne
  // la consomme). Kamel, 2026-08-19. Un essai antérieur avec serverExternalPackages: ["sharp"]
  // avait aussi été tenté puis annulé (ça cassait le bundling Turbopack des Server Actions
  // différemment) — outputFileTracingIncludes est la solution ciblée : force l'inclusion du
  // binaire dans le bundle serverless sans externaliser tout le package.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@img/sharp-libvips-linux-x64/**", "./node_modules/@img/sharp-linux-x64/**"],
  },
};

export default nextConfig;
