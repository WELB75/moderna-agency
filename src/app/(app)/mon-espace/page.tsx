import Link from "@/components/app/link";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { and, asc, eq, gte, inArray, ne } from "drizzle-orm";
import { CalendarDays, ChevronRight, Building2, Wrench, FileText } from "lucide-react";
import { getDb } from "@/db";
import { domaines, reservations, villas } from "@/db/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { statutAcces } from "@/lib/acces";
import { accueilDuRole } from "@/lib/acces-roles";
import { calendrierToken } from "@/lib/calendrier-partage";
import { nowInMorocco } from "@/lib/now";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";

export const dynamic = "force-dynamic";

// Espace propriétaire en libre-service (2026-12-05, rôle « proprietaire » de lib/acces-roles.ts) :
// le propriétaire se connecte avec son compte et retrouve ses logements, avec pour chacun le
// calendrier (/cal), les bilans / travaux / interventions (/p) — les mêmes pages que les liens
// envoyés jusqu'ici à la main, sans avoir à conserver un lien. Rien d'autre du back-office.
export default async function MonEspacePage() {
  const { userId } = await auth();
  const moi = userId ? await statutAcces(userId).catch(() => null) : null;
  if (!moi?.autorise || !moi.role) redirect("/acces-refuse");
  if (moi.role !== "proprietaire") redirect(accueilDuRole(moi.role));

  const db = getDb();
  const mesVillas =
    moi.villaIds.length > 0
      ? await db
          .select({
            id: villas.id,
            nom: villas.nom,
            numero: villas.numero,
            type: villas.type,
            photoUrl: villas.photoUrl,
            lienProprietaireToken: villas.lienProprietaireToken,
            domaineNom: domaines.nom,
          })
          .from(villas)
          .leftJoin(domaines, eq(villas.domaineId, domaines.id))
          .where(inArray(villas.id, moi.villaIds))
          .orderBy(asc(villas.type), asc(villas.nom))
      : [];

  // Prochaine arrivée par logement (sans nom de voyageur : seulement les dates, comme sur /cal).
  const now = nowInMorocco();
  const prochaines =
    mesVillas.length > 0
      ? await db
          .select({ villaId: reservations.villaId, checkIn: reservations.checkIn, checkOut: reservations.checkOut, canal: reservations.canal, guestName: reservations.guestName })
          .from(reservations)
          .where(and(inArray(reservations.villaId, mesVillas.map((v) => v.id)), ne(reservations.status, "annulee"), gte(reservations.checkOut, now)))
          .orderBy(asc(reservations.checkIn))
      : [];
  const prochaineParVilla = new Map<string, { checkIn: Date; checkOut: Date; enCours: boolean }>();
  for (const r of prochaines) {
    if (!r.villaId || prochaineParVilla.has(r.villaId)) continue;
    if (sejourSansVoyageur({ canal: r.canal, guestName: r.guestName })) continue;
    prochaineParVilla.set(r.villaId, { checkIn: new Date(r.checkIn), checkOut: new Date(r.checkOut), enCours: new Date(r.checkIn) <= now });
  }
  const fmt = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Mes logements</h1>
        <p className="text-sm text-muted-foreground">
          {moi.nom ? `${moi.nom} · ` : ""}
          {mesVillas.length} logement{mesVillas.length > 1 ? "s" : ""} géré{mesVillas.length > 1 ? "s" : ""} par Superhosts
        </p>
      </div>

      {mesVillas.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">Aucun logement n&apos;est encore rattaché à votre compte. Contactez l&apos;agence.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {mesVillas.map((v) => {
            const p = prochaineParVilla.get(v.id);
            return (
              <Card key={v.id} className="overflow-hidden">
                {v.photoUrl ? (
                  <div className="aspect-[16/7] bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={v.photoUrl} alt="" className="h-full w-full object-cover" />
                  </div>
                ) : null}
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    {v.nom}
                  </CardTitle>
                  <CardDescription>
                    {v.type === "villa" ? "Villa" : "Appartement"} {v.numero}
                    {v.domaineNom ? ` · ${v.domaineNom}` : ""}
                    {p ? ` · ${p.enCours ? "Séjour en cours jusqu'au" : "Prochaine arrivée le"} ${p.enCours ? fmt(p.checkOut) : fmt(p.checkIn)}` : " · Aucune arrivée prévue"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <Lien href={`/cal/${calendrierToken(v.lienProprietaireToken)}`} icone={CalendarDays} titre="Calendrier et revenus" texte="Réservations, prix, chiffres du mois par canal, dépenses" />
                  <Lien href={`/p/${v.lienProprietaireToken}`} icone={FileText} titre="Bilans et suivi" texte="Paiements, interventions, états des lieux, échanges avec l'agence" />
                  <Lien href={`/p/${v.lienProprietaireToken}#travaux`} icone={Wrench} titre="Demander des travaux" texte="Signaler un problème ou une intervention à prévoir" />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Lien({ href, icone: Icone, titre, texte }: { href: string; icone: typeof CalendarDays; titre: string; texte: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-lg border p-3 text-sm transition-colors hover:bg-muted">
      <Icone className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{titre}</span>
        <span className="block text-xs text-muted-foreground">{texte}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
