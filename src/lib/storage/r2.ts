import "server-only";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Stockage des fichiers (photos, signatures, audios) sur Cloudflare R2, compatible S3.
//
// Remplace Vercel Blob depuis le 5 déc. 2026 : sur le plan Hobby, le quota Blob est partagé par
// toute l'équipe Vercel (WELB) et un autre projet (sawt-audio) a épuisé les 2 000 "Advanced
// Operations" du mois — résultat, tous les stores étaient bloqués ("Your store is blocked")
// jusqu'au cycle suivant, photos de l'app Moderna comprises. R2 isole Moderna dans son propre
// bucket, avec 10 Go et 1 M d'écritures/mois gratuits et aucune facturation de sortie.
//
// Variables d'environnement (Vercel → Settings → Environment Variables) :
//   R2_ACCOUNT_ID         identifiant du compte Cloudflare
//   R2_ACCESS_KEY_ID      jeton API R2 (Object Read & Write sur le bucket)
//   R2_SECRET_ACCESS_KEY
//   R2_BUCKET             nom du bucket, ex. "moderna-agency"
//   R2_PUBLIC_URL         origine publique du bucket, sans slash final :
//                         "https://pub-xxxx.r2.dev" ou un domaine custom "https://media.superhosts.ma"
//
// Le bucket doit avoir un accès public activé (r2.dev ou domaine custom) et une règle CORS qui
// autorise PUT depuis l'origine de l'app, sinon les uploads navigateur (voir ./client.ts) échouent.

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

let client: S3Client | undefined;

function getClient(): S3Client {
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env("R2_ACCESS_KEY_ID"),
        secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
      },
    });
  }
  return client;
}

export function publicUrl(pathname: string): string {
  const base = env("R2_PUBLIC_URL").replace(/\/+$/, "");
  // Même encodage que l'URL d'un objet S3 : chaque segment est encodé, les "/" sont conservés.
  const encoded = pathname.split("/").map(encodeURIComponent).join("/");
  return `${base}/${encoded}`;
}

// Équivalent de addRandomSuffix de Vercel Blob : "caisse/photo.jpg" → "caisse/photo-Ab12Cd34Ef.jpg".
// Évite qu'un second envoi du même nom écrase le premier (deux tickets de caisse "image.jpg"…).
export function withRandomSuffix(pathname: string): string {
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[b % 62]).join("");
  const dot = pathname.lastIndexOf(".");
  const slash = pathname.lastIndexOf("/");
  if (dot > slash) return `${pathname.slice(0, dot)}-${suffix}${pathname.slice(dot)}`;
  return `${pathname}-${suffix}`;
}

// Upload côté serveur (webhooks WhatsApp, synthèse vocale…) — remplace put() de @vercel/blob.
export async function uploadBuffer(
  pathname: string,
  body: Buffer | Uint8Array,
  options: { contentType: string; addRandomSuffix?: boolean } = { contentType: "application/octet-stream" }
): Promise<{ url: string; pathname: string }> {
  const key = options.addRandomSuffix ? withRandomSuffix(pathname) : pathname;
  await getClient().send(
    new PutObjectCommand({
      Bucket: env("R2_BUCKET"),
      Key: key,
      Body: body,
      ContentType: options.contentType,
    })
  );
  return { url: publicUrl(key), pathname: key };
}

// URL signée pour un PUT direct depuis le navigateur (remplace handleUpload de @vercel/blob/client) :
// le fichier ne transite pas par Vercel, donc pas de limite de taille de body ni de Fast Data Transfer.
// La taille et le type MIME font partie de la signature : le navigateur ne peut pas envoyer autre
// chose que ce que la route /api/blob/upload a validé.
export async function createPresignedUpload(
  pathname: string,
  options: { contentType: string; sizeInBytes: number; expiresInSeconds?: number }
): Promise<{ uploadUrl: string; url: string; pathname: string }> {
  const key = withRandomSuffix(pathname);
  const uploadUrl = await getSignedUrl(
    getClient(),
    new PutObjectCommand({
      Bucket: env("R2_BUCKET"),
      Key: key,
      ContentType: options.contentType,
      ContentLength: options.sizeInBytes,
    }),
    { expiresIn: options.expiresInSeconds ?? 600 }
  );
  return { uploadUrl, url: publicUrl(key), pathname: key };
}
