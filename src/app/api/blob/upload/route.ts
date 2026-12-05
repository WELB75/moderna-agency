import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { technicians, villas, interventions } from "@/db/schema";
import { isValidMaintenanceToken } from "@/lib/maintenance-access-token";
import { estMembreEquipe } from "@/lib/acces";
import { createPresignedUpload } from "@/lib/storage/r2";

// Corps envoyé par src/lib/storage/client.ts (ex-@vercel/blob/client). Cette route ne reçoit jamais
// le fichier lui-même : elle vérifie les droits et signe une URL d'upload direct vers R2.
type UploadRequestBody = {
  pathname?: unknown;
  contentType?: unknown;
  size?: unknown;
  clientPayload?: unknown;
};

const ALLOWED_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/webm",
  "audio/wav",
];
const MAXIMUM_SIZE_IN_BYTES = 200 * 1024 * 1024;

export async function POST(request: Request): Promise<NextResponse> {
  // Un compte Clerk hors équipe (voir src/lib/acces.ts) est traité comme un visiteur non connecté :
  // il ne peut envoyer que via un lien technicien/villa valide.
  const { userId: clerkUserId } = await auth();
  const userId = (await estMembreEquipe(clerkUserId)) ? clerkUserId : null;

  const body = (await request.json().catch(() => ({}))) as UploadRequestBody;
  const pathname = typeof body.pathname === "string" ? body.pathname.replace(/^\/+/, "") : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  const size = typeof body.size === "number" ? body.size : NaN;
  const clientPayload = typeof body.clientPayload === "string" && body.clientPayload ? body.clientPayload : null;

  try {
    if (!pathname || pathname.includes("..")) throw new Error("Chemin invalide");
    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) throw new Error("Type de fichier non autorisé");
    if (!Number.isFinite(size) || size <= 0 || size > MAXIMUM_SIZE_IN_BYTES) throw new Error("Fichier trop volumineux (200 Mo max)");

    if (!userId) {
      // Upload non authentifié : uniquement le technicien via son lien perso /t/[token],
      // sans compte Clerk. Portée limitée aux photos d'intervention, vérifiée contre un
      // token technicien existant en base (même principe que les liens propriétaire/i/[id]).
      const isTechnicianUpload = pathname.startsWith("interventions/") && Boolean(clientPayload);
      const validTechnician =
        isTechnicianUpload &&
        (await getDb()
          .select({ id: technicians.id })
          .from(technicians)
          .where(eq(technicians.accessToken, clientPayload as string))
          .limit(1)
          .then((rows) => rows.length > 0));

      // Lien minimal "travaux" (/travaux/[token], voir interventions.ts) : même principe que
      // le technicien ci-dessus, vérifié contre le token propriétaire d'une villa plutôt
      // qu'un compte. Kamel, 2026-09-09 : "le genre de formulaire scann ia".
      const isTravauxUpload = pathname.startsWith("travaux/") && Boolean(clientPayload);
      const validTravauxToken =
        isTravauxUpload &&
        (await getDb()
          .select({ id: villas.id })
          .from(villas)
          .where(eq(villas.lienProprietaireToken, clientPayload as string))
          .limit(1)
          .then((rows) => rows.length > 0));

      // Espace maintenance public (/m/[token]) : jeton unique partagé plutôt qu'un token par
      // technicien ou par villa, portée sur toutes les interventions — voir
      // maintenance-access-token.ts et interventions.ts (actions "ByMaintenanceToken").
      const isMaintenanceUpload = pathname.startsWith("interventions/") && Boolean(clientPayload);
      const validMaintenanceToken = isMaintenanceUpload && isValidMaintenanceToken(clientPayload as string);

      // Page d'accueil client /bienvenue/[token] : même principe que travaux/[token]
      // ci-dessus, mais vérifié contre lienClientToken (distinct du lien propriétaire).
      const isGuestUpload = pathname.startsWith("bienvenue/") && Boolean(clientPayload);
      const validGuestToken =
        isGuestUpload &&
        (await getDb()
          .select({ id: villas.id })
          .from(villas)
          .where(eq(villas.lienClientToken, clientPayload as string))
          .limit(1)
          .then((rows) => rows.length > 0));

      // Échanges du lien public /i/[id] (pas de token séparé : l'id de l'intervention, déjà
      // peu devinable, EST le secret du lien, comme pour /p/[token] mais avec l'id direct) —
      // Kamel, 2026-10-01 : "met la possibilité de mettre des photos dans la conversation,
      // vidéo et audio aussi".
      const isPublicInterventionUpload = pathname.startsWith("interventions/") && Boolean(clientPayload);
      const validPublicInterventionId =
        isPublicInterventionUpload &&
        (await getDb()
          .select({ id: interventions.id })
          .from(interventions)
          .where(eq(interventions.id, clientPayload as string))
          .limit(1)
          .then((rows) => rows.length > 0));

      if (!validTechnician && !validTravauxToken && !validMaintenanceToken && !validGuestToken && !validPublicInterventionId)
        throw new Error("Non autorisé");
    }

    const signed = await createPresignedUpload(pathname, { contentType, sizeInBytes: size });
    return NextResponse.json(signed);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Échec de l'upload" },
      { status: 400 }
    );
  }
}
