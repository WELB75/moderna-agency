"use server";

import { auth } from "@clerk/nextjs/server";
import { ilike, or, eq, desc, sql } from "drizzle-orm";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { getDb } from "@/db";
import { reservations, villas, domaines, interventions, maintenanceRecords, personnel } from "@/db/schema";
import { domaineEstActif, logementEstIntegre } from "@/lib/domaines-actifs";

export type SearchResult = {
  type: "logement" | "reservation" | "intervention" | "maintenance" | "personnel";
  id: string;
  title: string;
  subtitle: string;
  href: string;
};

const RESULTS_PAR_TYPE = 8;

// Recherche unique sur tout l'historique (pas seulement la semaine affichée à l'accueil) :
// client depuis le début, travaux (interventions + entretiens), et personnel ménage/cuisine.
export async function searchGlobal(query: string): Promise<SearchResult[]> {
  await auth.protect();
  const q = query.trim();
  if (q.length < 2) return [];
  const db = getDb();
  const like = `%${q}%`;

  const [logementRows, reservationRows, interventionRows, maintenanceRows, personnelRows] = await Promise.all([
    db
      .select({
        id: villas.id,
        nom: villas.nom,
        numero: villas.numero,
        type: villas.type,
        numeroImmeuble: villas.numeroImmeuble,
        beds24RoomId: villas.beds24RoomId,
        domaineNom: domaines.nom,
      })
      .from(villas)
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(or(ilike(villas.nom, like), ilike(villas.numero, like)))
      .limit(40),
    db
      .select({
        id: reservations.id,
        guestName: reservations.guestName,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        villaId: villas.id,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        villaType: villas.type,
        villaBeds24RoomId: villas.beds24RoomId,
        domaineNom: domaines.nom,
      })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      // Nom du voyageur, téléphone, nom ou numéro du logement. Les séjours les plus proches
      // d'aujourd'hui d'abord (en cours, à venir, ou tout juste passés), pas les plus anciens.
      .where(
        or(
          ilike(reservations.guestName, like),
          ilike(reservations.guestPhone, like),
          ilike(villas.nom, like),
          ilike(villas.numero, like)
        )
      )
      .orderBy(sql`abs(extract(epoch from (${reservations.checkIn} - now())))`)
      .limit(80),
    db
      .select({
        id: interventions.id,
        titre: interventions.titre,
        prestataire: interventions.prestataire,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
      })
      .from(interventions)
      .leftJoin(villas, eq(interventions.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(or(ilike(interventions.titre, like), ilike(interventions.probleme, like), ilike(interventions.prestataire, like)))
      .orderBy(desc(interventions.signaleAt))
      .limit(RESULTS_PAR_TYPE * 2),
    db
      .select({
        id: maintenanceRecords.id,
        equipement: maintenanceRecords.equipement,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
      })
      .from(maintenanceRecords)
      .leftJoin(villas, eq(maintenanceRecords.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(ilike(maintenanceRecords.equipement, like))
      .limit(RESULTS_PAR_TYPE * 2),
    db.select().from(personnel).where(ilike(personnel.nom, like)).limit(RESULTS_PAR_TYPE),
  ]);

  const results: SearchResult[] = [];

  // Logements : villas des domaines actifs + appartements reliés à Beds24 (Noria compris).
  const logementsVisibles = logementRows
    .filter((l) => logementEstIntegre({ nom: l.nom, type: l.type, beds24RoomId: l.beds24RoomId, domaineNom: l.domaineNom }))
    .sort((a, b) => Number(b.numero.trim() === q) - Number(a.numero.trim() === q))
    .slice(0, RESULTS_PAR_TYPE);
  for (const l of logementsVisibles) {
    results.push({
      type: "logement",
      id: l.id,
      title: l.nom,
      subtitle: `${l.type === "appartement" ? "Appartement" : "Villa"}${l.numero ? ` n°${l.numero}` : ""}${l.numeroImmeuble ? ` · immeuble ${l.numeroImmeuble}` : ""}${l.domaineNom ? ` · ${l.domaineNom}` : ""}`,
      href: `/villas/${l.id}`,
    });
  }

  const reservationsVisibles = reservationRows.filter((r) =>
    r.villaType === "appartement" && r.villaBeds24RoomId ? true : domaineEstActif(r.domaineNom)
  );
  for (const r of reservationsVisibles.slice(0, RESULTS_PAR_TYPE)) {
    results.push({
      type: "reservation",
      id: r.id,
      title: r.guestName,
      subtitle: `${r.villaNom ? `${r.villaNom} (n°${r.villaNumero})` : "Villa non renseignée"} · ${format(new Date(r.checkIn), "d MMM yyyy", { locale: fr })} → ${format(new Date(r.checkOut), "d MMM yyyy", { locale: fr })}`,
      href: `/reservations/${r.id}`,
    });
  }

  for (const i of interventionRows.filter((i) => domaineEstActif(i.domaineNom)).slice(0, RESULTS_PAR_TYPE)) {
    results.push({
      type: "intervention",
      id: i.id,
      title: i.titre,
      subtitle: `${i.villaNom ? `${i.villaNom} (n°${i.villaNumero})` : "Sans villa"}${i.prestataire ? ` · ${i.prestataire}` : ""}`,
      href: "/interventions",
    });
  }

  for (const m of maintenanceRows.filter((m) => domaineEstActif(m.domaineNom)).slice(0, RESULTS_PAR_TYPE)) {
    results.push({
      type: "maintenance",
      id: m.id,
      title: m.equipement,
      subtitle: m.villaNom ? `${m.villaNom} (n°${m.villaNumero})` : "Sans villa",
      href: "/maintenance",
    });
  }

  // Une même personne peut avoir une entrée "ménage" et une entrée "cuisine" séparées (ex.
  // Touria fait les deux) : un seul résultat par nom, la fiche /personnel/[id] regroupe déjà
  // tous les rôles de cette personne.
  const personnelParNom = new Map<string, (typeof personnelRows)[number]>();
  for (const p of personnelRows) {
    const cle = p.nom.trim().toLowerCase();
    const existant = personnelParNom.get(cle);
    if (!existant || (existant.role === "cuisine" && p.role === "menage")) {
      personnelParNom.set(cle, p);
    }
  }
  for (const p of personnelParNom.values()) {
    const roles = personnelRows.filter((r) => r.nom.trim().toLowerCase() === p.nom.trim().toLowerCase()).map((r) => r.role);
    const rolesUniques = Array.from(new Set(roles));
    results.push({
      type: "personnel",
      id: p.id,
      title: p.nom,
      subtitle: rolesUniques.map((r) => (r === "menage" ? "Femme de ménage" : "Cuisinière")).join(" & "),
      href: `/personnel/${p.id}`,
    });
  }

  return results;
}
