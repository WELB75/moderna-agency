import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { format } from "date-fns";
import { estMembreEquipe } from "@/lib/acces";
import { periodeAncre } from "@/lib/caisse-periode";
import { chargerRapportCompta, detailEnCsv, typeLogementCompta } from "@/lib/compta-rapport";

// Export Excel (CSV) du détail comptable (cinq montants par séjour), pour la comptable. Réservé à l'équipe.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!(await estMembreEquipe(userId))) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const ancre = periodeAncre(req.nextUrl.searchParams.get("mois") ?? undefined);
  const type = typeLogementCompta(req.nextUrl.searchParams.get("type"));
  const rapport = await chargerRapportCompta(ancre, type);
  return new NextResponse(detailEnCsv(rapport), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="comptabilite-detail-${type ? `${type}s-` : ""}${format(ancre, "yyyy-MM")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
