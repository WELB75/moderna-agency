import "server-only";
import { and, eq, gte, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personnelAffectations, reservations, villas } from "@/db/schema";
import { canalLabel } from "@/lib/canal";
import { sejourSansVoyageur } from "@/lib/conditions-sejour";
import { villaEstGeree } from "@/lib/domaines-actifs";
import { synchroniserMenageWimiliim, VILLA_WIMILIIM_ID } from "@/lib/equipe-villa-wimiliim";
import { chargerArriveesDocuments } from "@/lib/arrivees-documents";
import { calculerEcheance } from "@/lib/echeance-documents";
import { notifier } from "@/lib/notifications";
import { palierRetardVol } from "@/lib/notifications-regles";
import { nowInMorocco } from "@/lib/now";

// Les évènements de l'app qui deviennent des notifications (cloche + téléphones), hors espace
// voyageur (branché dans activite-voyageur.ts) et messages (inbox-pastille.ts). Aucune de ces
// fonctions ne lève : une alerte ratée ne doit rien casser autour.

function court(logement: string | null | undefined): string {
  return (logement ?? "Logement").replace(/^Villa\s+/i, "");
}

// « 18 → 25 déc. » — les dates des réservations sont l'heure marocaine posée telle quelle en UTC (lib/now.ts).
function plage(checkIn: Date, checkOut: Date): string {
  const jour = (d: Date) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "UTC" }).format(d);
  const jourMois = (d: Date) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  return checkIn.getUTCMonth() === checkOut.getUTCMonth() ? `${jour(checkIn)} → ${jourMois(checkOut)}` : `${jourMois(checkIn)} → ${jourMois(checkOut)}`;
}

// Nouvelle réservation ou annulation (Beds24, ou saisie dans l'app). Les blocages et séjours du
// propriétaire ne sont pas des réservations : rien.
export async function notifierReservation(reservationId: string, evenement: "nouvelle" | "annulee", options: { sauf?: string | null } = {}): Promise<void> {
  try {
    const [r] = await getDb()
      .select({ guestName: reservations.guestName, canal: reservations.canal, checkIn: reservations.checkIn, checkOut: reservations.checkOut, villaNom: villas.nom, villaType: villas.type })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .where(eq(reservations.id, reservationId))
      .limit(1);
    if (!r || sejourSansVoyageur({ canal: r.canal, guestName: r.guestName })) return;
    await notifier({
      categorie: "reservation",
      titre: evenement === "nouvelle" ? "Nouvelle réservation" : "Réservation annulée",
      corps: `${court(r.villaNom)} — ${r.guestName} · ${plage(new Date(r.checkIn), new Date(r.checkOut))} · ${canalLabel(r.canal)}`,
      lien: `/reservations/${reservationId}`,
      typeLogement: r.villaType,
      reservationId,
      cle: `resa-${evenement}-${reservationId}`,
      sauf: options.sauf ?? null,
      // Une réservation qui tombe = le « cha-ching » de la caisse, si l'app est ouverte.
      son: evenement === "nouvelle" ? "caisse" : undefined,
    });
  } catch (e) {
    console.error("[notifications] réservation :", e);
  }
}

// Vol d'arrivée en retard ou annulé (appelé à chaque relevé FlightAware, lib/vols.ts).
export async function notifierRetardVol(reservationId: string, numeroVol: string, retardMin: number | null, annule: boolean): Promise<void> {
  try {
    const palier = palierRetardVol(retardMin);
    if (!annule && palier === null) return;
    const [r] = await getDb()
      .select({ guestName: reservations.guestName, villaNom: villas.nom, villaType: villas.type })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .where(eq(reservations.id, reservationId))
      .limit(1);
    if (!r) return;
    const duree = retardMin === null ? "" : retardMin >= 60 ? `${Math.floor(retardMin / 60)} h ${String(retardMin % 60).padStart(2, "0")}` : `${retardMin} min`;
    await notifier({
      categorie: "urgence",
      titre: annule ? `Vol ${numeroVol} annulé` : `Vol ${numeroVol} en retard de ${duree}`,
      corps: `${court(r.villaNom)} — ${r.guestName}`,
      lien: `/reservations/${reservationId}`,
      typeLogement: r.villaType,
      reservationId,
      cle: annule ? `vol-annule-${reservationId}` : `vol-retard-${reservationId}-${palier}`,
    });
  } catch (e) {
    console.error("[notifications] vol :", e);
  }
}

function liste(noms: string[]): string {
  return noms.length <= 3 ? noms.join(", ") : `${noms.slice(0, 3).join(", ")} et ${noms.length - 3} autre${noms.length - 3 > 1 ? "s" : ""}`;
}

// Urgences du jour, relevées par les crons du matin (7 h : aujourd'hui) et du soir (18 h : demain) :
// - arrivées dont la fiche de police ou le contrat a dépassé la limite J-1 ;
// - départs sans ménage assigné.
// Une notification par sujet et par type de logement (pas une par réservation), pour ne pas faire
// sonner dix fois le téléphone.
export async function notifierUrgencesDuJour(moment: "matin" | "soir"): Promise<{ documents: number; menages: number }> {
  const bilan = { documents: 0, menages: 0 };
  try {
    const maintenant = nowInMorocco();
    const jourCle = maintenant.toISOString().slice(0, 10);
    const decalage = moment === "soir" ? 1 : 0;
    const debut = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate() + decalage));
    const fin = new Date(debut.getTime() + 86_400_000);
    const quand = moment === "soir" ? "demain" : "aujourd'hui";

    // Documents en retard : arrivées des deux prochains jours, limite J-1 dépassée.
    const arrivees = (await chargerArriveesDocuments(maintenant, 2)).filter((a) => !a.sejourProprietaire && villaEstGeree(a.villaNom ?? ""));
    const enRetard = arrivees.filter((a) => {
      const cautionStatut = a.cautionPayee ? "recue" : Number(a.caution) > 0 ? "a_recevoir" : "aucune";
      const etat = calculerEcheance({ checkIn: a.checkIn, ficheStatut: a.ficheStatut, contratStatut: a.contratStatut, cautionStatut }, maintenant).etat;
      return etat === "retard" || etat === "arrive";
    });
    for (const type of ["villa", "appartement"] as const) {
      const lot = enRetard.filter((a) => (a.villaType ?? "villa") === type);
      if (lot.length === 0) continue;
      bilan.documents += lot.length;
      await notifier({
        categorie: "urgence",
        titre: lot.length === 1 ? "Fiche police / contrat en retard" : `${lot.length} arrivées sans documents à J-1`,
        corps: liste(lot.map((a) => `${court(a.villaNom)} (${a.guestName})`)),
        lien: "/dashboard",
        typeLogement: type,
        cle: `urgence-documents-${type}-${jourCle}-${moment}`,
      });
    }

    // Départs sans ménage assigné. D'abord la femme de ménage fixe de la Villa Wimiliim : elle n'est
    // posée sur un séjour qu'à l'affichage du tableau de bord (equipe-villa-wimiliim.ts) ; sans ce
    // passage, le cron de 7 h signalerait à tort ses départs comme « non assignés ».
    const departsWimiliim = await getDb()
      .select({ id: reservations.id })
      .from(reservations)
      .where(and(eq(reservations.villaId, VILLA_WIMILIIM_ID), ne(reservations.status, "annulee"), gte(reservations.checkOut, debut), lt(reservations.checkOut, fin)));
    await synchroniserMenageWimiliim(getDb(), departsWimiliim.map((d) => d.id));
    const departs = await getDb()
      .select({ id: reservations.id, guestName: reservations.guestName, canal: reservations.canal, villaNom: villas.nom, villaType: villas.type })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .where(
        and(
          ne(reservations.status, "annulee"),
          gte(reservations.checkOut, debut),
          lt(reservations.checkOut, fin),
          sql`NOT EXISTS (SELECT 1 FROM ${personnelAffectations} pa WHERE pa.reservation_id = ${reservations.id} AND pa.moment = 'depart')`
        )
      );
    // Ni les blocages (travaux…), ni les logements retirés de la gestion (lib/domaines-actifs.ts).
    const sansMenage = departs.filter((d) => !(d.canal ?? "").startsWith("Blocage") && villaEstGeree(d.villaNom ?? ""));
    for (const type of ["villa", "appartement"] as const) {
      const lot = sansMenage.filter((d) => (d.villaType ?? "villa") === type);
      if (lot.length === 0) continue;
      bilan.menages += lot.length;
      await notifier({
        categorie: "urgence",
        titre: lot.length === 1 ? `Ménage de départ non assigné (${quand})` : `${lot.length} ménages de départ non assignés (${quand})`,
        corps: liste(lot.map((d) => court(d.villaNom))),
        lien: "/dashboard",
        typeLogement: type,
        cle: `urgence-menage-${type}-${jourCle}-${moment}`,
      });
    }
  } catch (e) {
    console.error("[notifications] urgences du jour :", e);
  }
  return bilan;
}
