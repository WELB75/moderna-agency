// Migration unique Vercel Blob → Cloudflare R2 (voir src/lib/storage/r2.ts pour le contexte).
//
//   node --env-file=.env.local scripts/migrer-blob-vers-r2.ts            # copie les fichiers + réécrit la base
//   node --env-file=.env.local scripts/migrer-blob-vers-r2.ts --dry-run  # liste seulement, ne touche à rien
//   node --env-file=.env.local scripts/migrer-blob-vers-r2.ts --fichiers # copie les fichiers, sans toucher la base
//   node --env-file=.env.local scripts/migrer-blob-vers-r2.ts --base     # réécrit la base seulement
//
// Variables : BLOB_READ_WRITE_TOKEN (store moderna-agency-media), DATABASE_URL, R2_ACCOUNT_ID,
// R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL.
//
// Principe : chaque blob garde exactement le même chemin dans R2 (suffixe aléatoire compris), donc
// la nouvelle URL est l'ancienne URL avec l'hôte Vercel remplacé par R2_PUBLIC_URL. La réécriture
// de la base est alors un simple replace() sur toutes les colonnes text/jsonb qui contiennent
// l'ancien hôte — pas besoin de connaître la liste des colonnes photo_url, attachment_urls, etc.
//
// Le script est relançable : un fichier déjà présent dans R2 (même taille) est sauté. Il ne
// supprime rien côté Vercel. Prérequis : le store Vercel doit être accessible (pas bloqué), donc
// à lancer pendant le mois de Pro ou après le 4 janvier 2027.

import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { list, type ListBlobResult } from "@vercel/blob";
import { neon } from "@neondatabase/serverless";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const faireFichiers = dryRun || args.has("--fichiers") || !args.has("--base");
const faireBase = !dryRun && (args.has("--base") || !args.has("--fichiers"));

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env("R2_ACCESS_KEY_ID"), secretAccessKey: env("R2_SECRET_ACCESS_KEY") },
});
const bucket = env("R2_BUCKET");
const publicBase = env("R2_PUBLIC_URL").replace(/\/+$/, "");

async function listerTout(): Promise<ListBlobResult["blobs"]> {
  const blobs: ListBlobResult["blobs"] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000, token: env("BLOB_READ_WRITE_TOKEN") });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

async function dejaDansR2(key: string, size: number): Promise<boolean> {
  try {
    const head = await r2.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return head.ContentLength === size;
  } catch {
    return false;
  }
}

async function copier(blob: ListBlobResult["blobs"][number]): Promise<"copié" | "déjà présent"> {
  if (await dejaDansR2(blob.pathname, blob.size)) return "déjà présent";
  const res = await fetch(blob.url);
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status}) : ${blob.url}`);
  const body = Buffer.from(await res.arrayBuffer());
  await r2.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: blob.pathname,
      Body: body,
      ContentType: res.headers.get("content-type") ?? "application/octet-stream",
    })
  );
  return "copié";
}

async function main() {
  const blobs = await listerTout();
  const total = blobs.reduce((n, b) => n + b.size, 0);
  const hotes = new Set(blobs.map((b) => new URL(b.url).origin));
  console.log(`${blobs.length} fichiers, ${(total / 1024 / 1024).toFixed(1)} Mo, hôte(s) Vercel : ${[...hotes].join(", ")}`);

  if (faireFichiers) {
    let copies = 0;
    let presents = 0;
    const erreurs: string[] = [];
    for (const [i, blob] of blobs.entries()) {
      if (dryRun) {
        console.log(`  ${blob.pathname} (${(blob.size / 1024).toFixed(0)} Ko)`);
        continue;
      }
      try {
        const r = await copier(blob);
        if (r === "copié") copies++;
        else presents++;
      } catch (e) {
        erreurs.push(`${blob.pathname} : ${e instanceof Error ? e.message : e}`);
      }
      if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${blobs.length}…`);
    }
    if (!dryRun) {
      console.log(`Fichiers : ${copies} copiés, ${presents} déjà présents, ${erreurs.length} erreurs`);
      for (const e of erreurs) console.error("  ✗", e);
      if (erreurs.length) throw new Error("Des fichiers n'ont pas pu être copiés — base non modifiée.");
    }
  }

  if (faireBase) {
    const sql = neon(env("DATABASE_URL"), { fullResults: true });
    const colonnes = (
      await sql`
        select table_name, column_name, data_type
        from information_schema.columns
        where table_schema = 'public' and data_type in ('text', 'jsonb', 'character varying')
      `
    ).rows as { table_name: string; column_name: string; data_type: string }[];

    let lignes = 0;
    for (const ancien of hotes) {
      for (const c of colonnes) {
        const table = `"${c.table_name}"`;
        const col = `"${c.column_name}"`;
        const expr = c.data_type === "jsonb" ? `replace(${col}::text, $1, $2)::jsonb` : `replace(${col}, $1, $2)`;
        const where = c.data_type === "jsonb" ? `${col}::text like $3` : `${col} like $3`;
        const res = await sql.query(`update ${table} set ${col} = ${expr} where ${where}`, [ancien, publicBase, `%${ancien}%`]);
        const n = res.rowCount ?? 0;
        if (n) {
          lignes += n;
          console.log(`  ${c.table_name}.${c.column_name} : ${n} ligne(s)`);
        }
      }
    }
    console.log(`Base : ${lignes} ligne(s) réécrite(s) vers ${publicBase}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
