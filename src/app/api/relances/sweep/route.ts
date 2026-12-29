import { NextRequest, NextResponse } from "next/server";
import { etatPression, executerPression } from "@/lib/pression";

export const maxDuration = 60;

// Relances de Mohamed et Imane (lib/pression.ts), appelée toutes les 30 min par GitHub Actions.
// `dry=1` : liste ce qui est ouvert, sans rien envoyer ni écrire.
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (req.nextUrl.searchParams.get("dry") === "1") return NextResponse.json({ taches: await etatPression() });
  return NextResponse.json(await executerPression());
}

export const GET = handle;
export const POST = handle;
