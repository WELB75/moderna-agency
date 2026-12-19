import { NextRequest, NextResponse } from "next/server";
import { construireRappel, envoyerRappelTelegram, type MomentRappel } from "@/lib/telegram-rappels";
import { notifierUrgencesDuJour } from "@/lib/notifications-evenements";

export const maxDuration = 60;

// Crons quotidiens : ?moment=matin (check-ins/outs du jour) et ?moment=soir (ceux du lendemain),
// voir telegram-rappels.ts. `dry=1` renvoie le texte sans l'envoyer, pour tester.
function isAuthorized(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${cronSecret}`;
}

async function handle(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const moment = req.nextUrl.searchParams.get("moment");
  if (moment !== "matin" && moment !== "soir") {
    return NextResponse.json({ error: "moment doit valoir matin ou soir" }, { status: 400 });
  }
  if (req.nextUrl.searchParams.get("dry") === "1") {
    return NextResponse.json({ text: await construireRappel(moment as MomentRappel) });
  }
  // Même passage : les urgences du jour (documents en retard sur J-1, ménages de départ non
  // assignés) partent en notifications de l'app. Pas de cron en plus.
  const [telegram, urgences] = await Promise.all([envoyerRappelTelegram(moment as MomentRappel), notifierUrgencesDuJour(moment as MomentRappel)]);
  return NextResponse.json({ ...telegram, urgences });
}

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}
