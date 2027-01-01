import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { etatActualite } from "@/lib/actualite";

export const dynamic = "force-dynamic";

// Interrogée toutes les 30 s par le tableau de bord ouvert : seule la signature est renvoyée.
export async function GET(): Promise<NextResponse> {
  await auth.protect();
  const { signature } = await etatActualite();
  return NextResponse.json({ signature }, { headers: { "Cache-Control": "no-store" } });
}
