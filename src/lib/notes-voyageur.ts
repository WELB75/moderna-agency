import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reservations } from "@/db/schema";
import { demandesServices } from "@/db/schema-services";
import { lireCoordonnees, lirePropositions } from "@/lib/activite-voyageur";
import { LIBELLE_PROPOSITION } from "@/lib/propositions-voyageur";

// Reporte automatiquement dans les notes de la réservation ce que le voyageur a choisi dans son
// espace (piscine chauffée et nombre de jours, repas, transfert...) : chaque ligne commence par
// « [Espace voyageur] » pour qu'on voie d'où elle vient. Ces lignes sont recalculées à chaque
// changement ; le reste des notes (écrit par l'équipe) n'est jamais touché.
export const PREFIXE_NOTE = "[Espace voyageur]";

const STATUT = { demandee: "en attente", confirmee: "confirmée", refusee: "indisponible", terminee: "terminée" } as const;

function jj(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export async function synchroniserNotesVoyageur(reservationId: string): Promise<void> {
  try {
    const db = getDb();
    const [resa] = await db.select({ notes: reservations.notes }).from(reservations).where(eq(reservations.id, reservationId)).limit(1);
    if (!resa) return;

    const demandes = await db.select().from(demandesServices).where(eq(demandesServices.reservationId, reservationId));
    const parService = new Map<string, typeof demandes>();
    for (const d of demandes) parService.set(d.serviceLabel, [...(parService.get(d.serviceLabel) ?? []), d]);

    const lignes: string[] = [];
    for (const [label, ds] of parService) {
      const jours = [...new Set(ds.map((d) => d.jour))].sort();
      const statuts = [...new Set(ds.map((d) => STATUT[d.statut]))].join(" / ");
      const nbJours = jours.length;
      const dates = jours.length <= 6 ? jours.map(jj).join(", ") : `${jj(jours[0])} au ${jj(jours[jours.length - 1])}`;
      const pers = Math.max(...ds.map((d) => d.nbPersonnes));
      lignes.push(`${PREFIXE_NOTE} ${label} : ${nbJours} jour${nbJours > 1 ? "s" : ""} (${dates}), ${pers} pers. — ${statuts}`);
    }

    const coord = await lireCoordonnees(reservationId);
    if (coord) {
      lignes.push(`${PREFIXE_NOTE} WhatsApp ${coord.whatsapp}${coord.email ? `, e-mail ${coord.email}` : ", pas d'e-mail"}`);
      if (coord.veutAvantage) lignes.push(`${PREFIXE_NOTE} Souhaite une réduction${coord.avantagePour ? ` (${coord.avantagePour})` : ""}`);
    }
    for (const p of await lirePropositions(reservationId)) {
      if (p.reponse === "refuse") lignes.push(`${PREFIXE_NOTE} ${LIBELLE_PROPOSITION[p.cle] ?? p.cle} : refusé par le voyageur`);
    }

    const autres = (resa.notes ?? "").split("\n").filter((l) => !l.startsWith(PREFIXE_NOTE));
    const avant = autres.join("\n").trimEnd();
    const nouvelles = [avant, ...lignes].filter(Boolean).join("\n");
    if (nouvelles === (resa.notes ?? "")) return;
    await db.update(reservations).set({ notes: nouvelles || null, updatedAt: new Date() }).where(and(eq(reservations.id, reservationId)));
  } catch (e) {
    console.error("[notes-voyageur] synchro impossible :", e);
  }
}
