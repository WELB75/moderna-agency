// Upload navigateur vers Cloudflare R2 — remplace `upload` de @vercel/blob/client avec la même
// signature, pour que les composants n'aient qu'à changer leur import (voir ./r2.ts pour le pourquoi).
//
// Flux en deux temps, comme avant :
//   1. POST /api/blob/upload { pathname, contentType, size, clientPayload } → la route vérifie
//      les droits (session Clerk ou lien technicien/villa/client) et renvoie une URL signée R2 ;
//   2. PUT du fichier directement sur cette URL (il ne transite pas par Vercel).

export type UploadOptions = {
  handleUploadUrl: string;
  clientPayload?: string | null;
  // Accepté pour compatibilité avec l'ancien appel @vercel/blob ; tout le bucket est public.
  access?: "public";
  contentType?: string;
};

export type UploadResult = { url: string; pathname: string };

export async function upload(pathname: string, file: File | Blob, options: UploadOptions): Promise<UploadResult> {
  const contentType = options.contentType || file.type || "application/octet-stream";

  const res = await fetch(options.handleUploadUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pathname, contentType, size: file.size, clientPayload: options.clientPayload ?? null }),
  });
  const data = (await res.json().catch(() => ({}))) as { uploadUrl?: string; url?: string; pathname?: string; error?: string };
  if (!res.ok || !data.uploadUrl || !data.url || !data.pathname) {
    throw new Error(data.error || "Échec de l'upload");
  }

  const put = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!put.ok) throw new Error(`Échec de l'envoi du fichier (${put.status})`);

  return { url: data.url, pathname: data.pathname };
}
