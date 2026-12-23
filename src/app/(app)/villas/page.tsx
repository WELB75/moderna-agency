import Link from "@/components/app/link";
import { perimetreDuCompte, typeVisible } from "@/lib/vue-villas";
import Image from "next/image";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { villas, domaines } from "@/db/schema";
import { Card, CardContent } from "@/components/ui/card";
import { AddVillaDialog } from "@/components/app/add-villa-dialog";
import { AddDomaineDialog } from "@/components/app/add-domaine-dialog";
import { filtrerDomainesActifs, logementEstIntegre } from "@/lib/domaines-actifs";
import { Building2 } from "lucide-react";

export default async function VillasPage() {
  const db = getDb();
  const perimetre = await perimetreDuCompte();
  const allDomaines = filtrerDomainesActifs(await db.select().from(domaines).orderBy(domaines.nom));
  const allVillas = (
    await db
      .select({
        id: villas.id,
        numero: villas.numero,
        nom: villas.nom,
        adresse: villas.adresse,
        notes: villas.notes,
        photoUrl: villas.photoUrl,
        icalUrl: villas.icalUrl,
        domaineId: villas.domaineId,
        type: villas.type,
        beds24RoomId: villas.beds24RoomId,
        createdAt: villas.createdAt,
        updatedAt: villas.updatedAt,
        domaineNom: domaines.nom,
      })
      .from(villas)
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .orderBy(desc(villas.createdAt))
  )
    // Fouad, 2026-10-14 : les appartements Cosy (Amal, Jade, Nina, Mama, Maeva, Livia, Lina,
    // Mya...) doivent apparaître dans Hébergements. On y ajoute donc les appartements reliés à
    // Beds24 (ceux réellement loués sur Airbnb/Booking.com), même dans un domaine masqué ailleurs
    // (Noria) ; les villas suivent la règle habituelle des domaines actifs. Les logements retirés
    // (VILLAS_MASQUEES) n'apparaissent plus.
    // Fouad, 2026-10-14 : "prestigia on le met pas" — l'appartement du domaine Prestigia ne
    // figure pas dans Hébergements (il reste accessible depuis /appartements). Règle partagée
    // avec la page Sécurité : voir logementEstIntegre (domaines-actifs.ts).
    .filter((v) => logementEstIntegre(v) && typeVisible(perimetre, v.type))
    // Villas d'abord, puis appartements.
    .sort((a, b) => Number(a.type === "appartement") - Number(b.type === "appartement"));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Hébergements</h1>
          <p className="mt-1 text-sm text-muted-foreground">{resumeParc(allVillas)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/villas/hebergements" className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium">Réservation en direct</Link>
          <Link href="/villas/connexions" className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium">Nouveaux clients</Link>
          <AddDomaineDialog />
          <AddVillaDialog domaines={allDomaines} />
          <AddVillaDialog domaines={allDomaines} type="appartement" />
        </div>
      </div>

      {allVillas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <Building2 className="h-8 w-8" />
            <p>Aucune villa pour l&apos;instant. Ajoute ta première villa.</p>
          </CardContent>
        </Card>
      ) : (
        // 2026-12-04 (Kamel, passe design : « minimaliste, économiser l'espace tout en restant
        // aéré ») : la photo en grand, le nom, une ligne « Villa n°16 · Domaine Moderna II ».
        // Le badge « Beds24 lié » disparaît (c'est l'état normal de tous les logements) : seul un
        // logement NON relié au calendrier est signalé. Deux colonnes dès le téléphone.
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
          {allVillas.map((villa) => {
            const lie = Boolean(villa.beds24RoomId || villa.icalUrl);
            return (
              <Link
                key={villa.id}
                href={`/villas/${villa.id}`}
                className="group overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/50"
              >
                <div className="relative aspect-[16/10] w-full bg-muted">
                  {villa.photoUrl ? (
                    <Image
                      src={villa.photoUrl}
                      alt=""
                      fill
                      sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, 50vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-muted-foreground/50">
                      <Building2 className="h-7 w-7" aria-hidden />
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 px-3 py-2.5 sm:px-3.5 sm:py-3">
                  <p className="truncate text-sm font-semibold sm:text-[0.9375rem]">{villa.nom}</p>
                  <p className="truncate text-xs text-muted-foreground sm:text-sm">
                    {villa.type === "appartement" ? "Appartement" : "Villa"} n°{villa.numero}
                    {villa.domaineNom ? ` · ${villa.domaineNom}` : ""}
                  </p>
                  {!lie ? <p className="pt-1 text-xs font-medium text-amber-700 dark:text-amber-400">Pas relié au calendrier</p> : null}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

// « 12 villas · 3 appartements » (au lieu de « 15 hébergement(s) enregistré(s) »).
function resumeParc(liste: { type: string | null }[]): string {
  const appartements = liste.filter((v) => v.type === "appartement").length;
  const villas = liste.length - appartements;
  const morceaux = [villas > 0 ? `${villas} villa${villas > 1 ? "s" : ""}` : null, appartements > 0 ? `${appartements} appartement${appartements > 1 ? "s" : ""}` : null].filter(Boolean);
  return morceaux.length > 0 ? morceaux.join(" · ") : "Aucun hébergement";
}
