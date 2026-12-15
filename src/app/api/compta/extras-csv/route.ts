import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { format } from "date-fns";
import { estMembreEquipe } from "@/lib/acces";
import { periodeAncre } from "@/lib/caisse-periode";
import { chargerRapportCompta, typeLogementCompta } from "@/lib/compta-rapport";
import { extrasDuRapport, extrasEnCsv } from "@/lib/extras-compta";

// Export Excel (CSV) des extras encaissés sur place : qui a encaissé, et si le propriétaire a reçu
// (virement / espèces). Une ligne par paiement. Réservé à l'équipe.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!(await estMembreEquipe(userId))) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const ancre = periodeAncre(req.nextUrl.searchParams.get("mois") ?? undefined);
  const type = typeLogementCompta(req.nextUrl.searchParams.get("type"));
  const rapport = await chargerRapportCompta(ancre, type);
  const extras = await extrasDuRapport(rapport.lignes);
  return new NextResponse(extrasEnCsv(extras), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="comptabilite-extras-${type ? `${type}s-` : ""}${format(ancre, "yyyy-MM")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
