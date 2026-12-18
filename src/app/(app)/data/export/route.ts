import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { accesRequete } from "@/lib/acces";
import { chargerClientsData } from "@/lib/data-clients-chargement";
import { clientsEnCsv, filtrerClients, lireFiltres } from "@/lib/data-clients";
import { nowInMorocco } from "@/lib/now";

// Export Excel (CSV) du fichier clients, avec les mêmes filtres que la page. Administrateurs
// seulement : src/proxy.ts ferme déjà tout /data aux autres rôles (CHEMINS_ADMIN_SEULEMENT), le
// contrôle est refait ici parce qu'il s'agit de toutes les coordonnées des voyageurs.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  const acces = await accesRequete(userId);
  if (!acces.autorise || acces.role !== "admin") return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });

  const filtres = lireFiltres(Object.fromEntries(req.nextUrl.searchParams));
  const clients = filtrerClients(await chargerClientsData(), filtres);
  const jour = nowInMorocco().toISOString().slice(0, 10);
  return new NextResponse(clientsEnCsv(clients), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clients-superhosts-${jour}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
