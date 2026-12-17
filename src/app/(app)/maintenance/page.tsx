import Link from "@/components/app/link";
import { filtreTypeLogement, perimetreDuCompte } from "@/lib/vue-villas";
import { desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { villas, technicians, interventions, domaines, proprieteContacts } from "@/db/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AddTechnicianDialog } from "@/components/app/add-technician-dialog";
import { AddInterventionDialog } from "@/components/app/add-intervention-dialog";
import { InterventionCard } from "@/components/app/intervention-card";
import { IncidentsRecents } from "@/components/app/incidents-recents";
import { VillaFilterView, type VillaGroup } from "@/components/app/villa-filter-view";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { CopyLinkButton } from "@/components/app/copy-link-button";
import { PhoneLink } from "@/components/app/phone-link";
import { deleteTechnician } from "@/lib/actions/technicians";
import { sortByUrgence } from "@/lib/intervention-urgence";
import { filtrerDomainesActifs, domaineEstActif, idsDomainesActifs, idsVillasActives, villaEstGeree } from "@/lib/domaines-actifs";
import { ArrowLeft, Users, ListTodo, CheckCircle2 } from "lucide-react";

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ villa?: string }> }) {
  const { villa: villaDemandee } = await searchParams;
  const db = getDb();

  const allDomaines = filtrerDomainesActifs(await db.select().from(domaines).orderBy(domaines.nom));
  const domaineIdsActifs = idsDomainesActifs(allDomaines);

  const allVillas = (
    await db
      .select({ id: villas.id, nom: villas.nom, numero: villas.numero, domaineId: villas.domaineId })
      .from(villas)
      .where(filtreTypeLogement(await perimetreDuCompte()))
  ).filter((v) => v.domaineId && domaineIdsActifs.has(v.domaineId) && villaEstGeree(v.nom));
  const villaIdsActifs = idsVillasActives(allVillas, domaineIdsActifs);

  const allTechnicians = await db.select().from(technicians).orderBy(technicians.nom);
  const allContacts = (
    await db
      .select({
        villaId: proprieteContacts.villaId,
        domaineId: proprieteContacts.domaineId,
        nom: proprieteContacts.nom,
        role: proprieteContacts.role,
      })
      .from(proprieteContacts)
  ).filter(
    (c) => (!c.villaId || villaIdsActifs.has(c.villaId)) && (!c.domaineId || domaineIdsActifs.has(c.domaineId))
  );

  const villaInterventions = (
    await db
      .select({
        id: interventions.id,
        titre: interventions.titre,
        probleme: interventions.probleme,
        lieu: interventions.lieu,
        villaId: interventions.villaId,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineId: interventions.domaineId,
        domaineNom: domaines.nom,
        domaineMapsUrl: domaines.mapsUrl,
        prestataire: interventions.prestataire,
        technicianId: interventions.technicianId,
        urgence: interventions.urgence,
        categorie: interventions.categorie,
        etape: interventions.etape,
        notes: interventions.notes,
        attachmentUrls: interventions.attachmentUrls,
        devis: interventions.devis,
        signaleAt: interventions.signaleAt,
        contacteAt: interventions.contacteAt,
        planifieAt: interventions.planifieAt,
        debutAt: interventions.debutAt,
        finAt: interventions.finAt,
        validationStatut: interventions.validationStatut,
        validationNote: interventions.validationNote,
        validationAt: interventions.validationAt,
        createdByName: interventions.createdByName,
        createdAt: interventions.createdAt,
      })
      .from(interventions)
      .leftJoin(villas, eq(interventions.villaId, villas.id))
      .leftJoin(domaines, eq(interventions.domaineId, domaines.id))
      .where(isNotNull(interventions.villaId))
      .orderBy(desc(interventions.createdAt))
  ).filter((i) => domaineEstActif(i.domaineNom));

  // Ce que le boss doit suivre en temps réel : combien reste à traiter, combien est fait.
  const tachesEnAttente = villaInterventions.filter((i) => i.etape !== "termine");
  const tachesTerminees = villaInterventions
    .filter((i) => i.etape === "termine")
    .sort((a, b) => new Date(b.finAt ?? b.createdAt).getTime() - new Date(a.finAt ?? a.createdAt).getTime());

  // Regroupe les tâches en attente par villa : au premier coup d'œil on voit où
  // ça se passe, on clique sur une villa pour voir le détail de ses tâches.
  function renderVillaGroups(list: typeof villaInterventions): VillaGroup[] {
    const villaIds = [...new Set(list.map((i) => i.villaId).filter((id): id is string => !!id))];
    return villaIds
      .map((villaId): VillaGroup => {
        const items = list.filter((i) => i.villaId === villaId);
        const { villaNom, villaNumero } = items[0];
        return {
          villaId,
          label: villaNom ? `${villaNom} (n°${villaNumero})` : "Villa inconnue",
          count: items.length,
          content: (
            <div className="space-y-2">
              {sortByUrgence(items).map((i) => (
                <InterventionCard key={i.id} intervention={i} technicians={allTechnicians} />
              ))}
            </div>
          ),
        };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }

  // Vue d'une seule villa, ouverte depuis sa carte d'arrivée ou de départ (Kamel, 2026-12-08).
  const villaChoisie = allVillas.find((v) => v.id === villaDemandee);
  if (villaChoisie) {
    const enAttente = sortByUrgence(tachesEnAttente.filter((i) => i.villaId === villaChoisie.id));
    const terminees = tachesTerminees.filter((i) => i.villaId === villaChoisie.id);
    return (
      <div className="space-y-4">
        <Link href="/maintenance" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          Toutes les villas
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">
            Maintenance · {villaChoisie.nom} (n°{villaChoisie.numero})
          </h1>
          <AddInterventionDialog
            key={villaChoisie.id}
            villas={allVillas}
            domaines={allDomaines}
            technicians={allTechnicians}
            contacts={allContacts}
            defaultVillaId={villaChoisie.id}
            defaultDomaineId={villaChoisie.domaineId ?? ""}
          />
        </div>
        <h2 className="text-sm font-medium text-muted-foreground">À faire ({enAttente.length})</h2>
        {enAttente.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Aucune tâche en attente.</p> : null}
        <div className="space-y-2">
          {enAttente.map((i) => (
            <InterventionCard key={i.id} intervention={i} technicians={allTechnicians} />
          ))}
        </div>
        {terminees.length > 0 ? (
          <>
            <h2 className="text-sm font-medium text-muted-foreground">Terminé ({terminees.length})</h2>
            <div className="space-y-2">
              {terminees.map((i) => (
                <InterventionCard key={i.id} intervention={i} technicians={allTechnicians} />
              ))}
            </div>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Maintenance</h1>
        <p className="text-sm text-muted-foreground">Tâches en cours et carnet des techniciens</p>
      </div>

      <Tabs defaultValue="taches">
        <TabsList className="w-full flex-nowrap justify-start overflow-x-auto">
          <TabsTrigger value="techniciens" className="shrink-0">
            <Users className="h-4 w-4" />
            Techniciens
          </TabsTrigger>
          <TabsTrigger value="taches" className="shrink-0">
            <ListTodo className="h-4 w-4" />
            Tâches
          </TabsTrigger>
        </TabsList>

        <TabsContent value="techniciens" className="space-y-6">
          <div className="flex justify-end">
            <AddTechnicianDialog />
          </div>

          {allTechnicians.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
                <Users className="h-8 w-8" />
                <p>Aucun technicien enregistré pour l&apos;instant.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {allTechnicians.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                  <div>
                    <p className="font-medium">{t.nom}</p>
                    <p className="text-sm text-muted-foreground">{t.fonction}</p>
                    {t.notes ? <p className="mt-1 text-sm text-muted-foreground">{t.notes}</p> : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <PhoneLink phone={t.telephone} />
                    <CopyLinkButton
                      path={`/t/${t.accessToken}`}
                      label="Copier le lien"
                      successMessage={`Lien copié — envoie-le à ${t.nom} sur WhatsApp.`}
                    />
                    <ConfirmDeleteButton
                      action={deleteTechnician.bind(null, t.id)}
                      title="Supprimer ce technicien ?"
                      description="Cette action est irréversible."
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="taches" className="space-y-6">
          <div className="flex justify-end">
            <AddInterventionDialog
              villas={allVillas}
              domaines={allDomaines}
              technicians={allTechnicians}
              contacts={allContacts}
            />
          </div>

          {villaInterventions.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
                <ListTodo className="h-8 w-8" />
                <p>Aucune tâche pour l&apos;instant.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <IncidentsRecents incidents={villaInterventions} />

              <Tabs defaultValue="a-faire">
                <TabsList>
                  <TabsTrigger value="a-faire">À faire ({tachesEnAttente.length})</TabsTrigger>
                  <TabsTrigger value="termine">Terminé ({tachesTerminees.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="a-faire" className="space-y-4">
                  {tachesEnAttente.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Tout est réglé, aucune tâche en attente.
                    </p>
                  ) : (
                    <VillaFilterView groups={renderVillaGroups(tachesEnAttente)} />
                  )}
                </TabsContent>

                <TabsContent value="termine" className="space-y-2">
                  {tachesTerminees.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">Aucune tâche terminée pour l&apos;instant.</p>
                  ) : (
                    tachesTerminees.map((i) => (
                      <InterventionCard key={i.id} intervention={i} technicians={allTechnicians} />
                    ))
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
