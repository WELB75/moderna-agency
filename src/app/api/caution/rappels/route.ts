import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { estMembreEquipe } from "@/lib/acces";
import { envoyerEssai, envoyerRappels, rappelsActifs, rappelsDuJour } from "@/lib/caution/rappels";

export const maxDuration = 60;

// Le cron (CRON_SECRET) envoie, si l'interrupteur est allumé. Un membre de l'équipe qui ouvre
// l'adresse dans son navigateur ne voit qu'un aperçu : rien ne part, sauf avec ?essai=1 (e-mail
// d'essai vers une adresse interne fixe, jamais vers un client).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) {
    return NextResponse.json({ actifs: rappelsActifs(), ...(await envoyerRappels()) });
  }
  const { userId } = await auth();
  if (!(await estMembreEquipe(userId))) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  if (req.nextUrl.searchParams.get("essai") === "1") {
    return new NextResponse(await envoyerEssai(), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }

  const rappels = await rappelsDuJour();
  const entete = `Rappels de caution — envoi ${rappelsActifs().length ? `ACTIVÉ (${rappelsActifs().join(", ")})` : "ÉTEINT"}\n${rappels.length} message(s) prévus aujourd'hui. Ouvrir cette page n'envoie rien.`;
  const corps = rappels.map((r) =>
    [
      `${r.client} · ${r.villa} · arrivée ${r.arrivee} · ${r.palier ? `J-${r.palier}` : "jour J"}`,
      `Canal : ${r.canal === "booking" ? "messagerie Booking" : `e-mail ${r.destinataire ?? "?"}`} · langue ${r.langue}`,
      r.blocage ? `NE PARTIRA PAS : ${r.blocage}` : `Objet : ${r.sujet}\n\n${r.texte}`,
    ].join("\n")
  );
  return new NextResponse([entete, ...corps].join("\n\n----------------------------------------\n\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
