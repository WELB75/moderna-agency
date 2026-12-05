import { asc, ne, eq } from "drizzle-orm";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { getDb } from "@/db";
import { clients, reservations, villas, domaines } from "@/db/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddClientDialog } from "@/components/app/add-client-dialog";
import { EditClientDialog } from "@/components/app/edit-client-dialog";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { PhoneLink } from "@/components/app/phone-link";
import { deleteClient } from "@/lib/actions/clients";
import { domaineEstActif } from "@/lib/domaines-actifs";
import { phonesMatch } from "@/lib/phone";
import { FidelisationSection, type SejourTermine } from "@/components/app/fidelisation-section";
import { listerCodesPromo } from "@/lib/fidelisation";
import { nowInMorocco } from "@/lib/now";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";

export default async function ClientsPage() {
  const db = getDb();

  const allClients = await db.select().from(clients).orderBy(asc(clients.nom));

  // Rapprochement par téléphone (pas par nom, trop instable) avec les séjours passés, pour
  // afficher directement "3 séjours" et l'historique sur la fiche client sans ressaisie.
  const pastStays = (
    await db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        guestPhone: reservations.guestPhone,
        canal: reservations.canal,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(ne(reservations.status, "annulee"))
      .orderBy(asc(reservations.checkIn))
  ).filter((r) => domaineEstActif(r.domaineNom));

  // Fidélisation (2026-12-05) : séjours terminés depuis moins de 6 mois (voyageurs réels, pas les
  // blocages ni les séjours propriétaire), du plus récent au plus ancien, et codes déjà offerts.
  const now = nowInMorocco();
  const limite = new Date(now.getTime() - 183 * 86_400_000);
  const sejoursTermines: SejourTermine[] = pastStays
    .filter((r) => new Date(r.checkOut) <= now && new Date(r.checkOut) >= limite && !sejourSansVoyageur({ canal: r.canal, guestName: r.guestName }))
    .sort((a, b) => new Date(b.checkOut).getTime() - new Date(a.checkOut).getTime())
    .map((r) => ({ id: r.id, guestName: r.guestName, guestPhone: r.guestPhone, villaNom: r.villaNom, checkOut: new Date(r.checkOut).toISOString() }));
  const codesPromo = (await listerCodesPromo().catch(() => [])).map((c) => ({
    ...c,
    expireAt: c.expireAt.toISOString(),
    envoyeAt: c.envoyeAt?.toISOString() ?? null,
    utiliseAt: c.utiliseAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
  }));

  const clientsWithStays = allClients.map((c) => {
    const stays = c.telephone ? pastStays.filter((r) => phonesMatch(c.telephone, r.guestPhone)) : [];
    return { ...c, stays: stays.reverse() };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Clients</h1>
          <p className="text-sm text-muted-foreground">
            Habitudes et préférences des voyageurs, pour les reconnaître s&apos;ils reviennent.
          </p>
        </div>
        <AddClientDialog />
      </div>

      <FidelisationSection sejours={sejoursTermines} codes={codesPromo} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{allClients.length} client{allClients.length > 1 ? "s" : ""}</CardTitle>
        </CardHeader>
        <CardContent>
          {clientsWithStays.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun client enregistré pour l&apos;instant.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {clientsWithStays.map((c) => (
                <div key={c.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="break-words font-medium">{c.nom}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {c.telephone ? <PhoneLink phone={c.telephone} /> : null}
                        {c.email ? <span className="break-all text-sm text-muted-foreground">{c.email}</span> : null}
                        {c.stays.length > 0 ? (
                          <span className="text-sm text-muted-foreground">
                            {c.stays.length} séjour{c.stays.length > 1 ? "s" : ""}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <EditClientDialog clientId={c.id} nom={c.nom} telephone={c.telephone} email={c.email} notes={c.notes} />
                      <ConfirmDeleteButton
                        action={deleteClient.bind(null, c.id)}
                        title={`Supprimer ${c.nom} ?`}
                        description="Ses habitudes et son historique de rapprochement seront perdus."
                      />
                    </div>
                  </div>

                  {c.notes ? (
                    <p className="text-sm text-muted-foreground">
                      {c.notes}
                    </p>
                  ) : null}

                  {c.stays.length > 0 ? (
                    <div className="space-y-0.5 text-sm text-muted-foreground">
                      {c.stays.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                          <span className="min-w-0 break-words">
                            {s.villaNom ? `${s.villaNom} (n°${s.villaNumero})` : "Villa non renseignée"}
                            {s.guestName !== c.nom ? ` · réservé au nom de ${s.guestName}` : ""}
                          </span>
                          <span>
                            {format(new Date(s.checkIn), "d MMM", { locale: fr })} →{" "}
                            {format(new Date(s.checkOut), "d MMM yyyy", { locale: fr })}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
