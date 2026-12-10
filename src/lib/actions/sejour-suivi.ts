"use server";

import { after } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { origineVisite } from "@/lib/consultations-lien";
import { assurerTableEvenements, TYPES_EVENEMENT } from "@/lib/sejour-evenements";

// Enregistre un clic du voyageur dans son espace (voir sejour-evenements.ts). Public comme la page
// elle-même ; tout est borné ici : types connus, cible courte, jamais d'erreur renvoyée au voyageur.
// Ignorés : les robots (aperçus de liens, tests automatiques) et l'équipe connectée qui prévisualise.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CIBLE_RE = /^[a-z0-9][a-z0-9:_.-]{0,59}$/i;
const LANGUES = new Set(["fr", "en", "es", "de", "it", "pt"]);

function creneauMaroc(): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour") === "24" ? "00" : g("hour")}`;
}

export async function noterEvenementSejour(reservationId: string, type: string, cible: string, langue?: string): Promise<void> {
  try {
    if (!UUID_RE.test(reservationId) || !(TYPES_EVENEMENT as readonly string[]).includes(type) || !CIBLE_RE.test(cible)) return;
    const [origine, session] = await Promise.all([origineVisite(), auth().catch(() => null)]);
    if (origine.robot || session?.userId) return;
    const creneau = creneauMaroc();
    const lang = langue && LANGUES.has(langue) ? langue : null;
    after(async () => {
      try {
        await assurerTableEvenements();
        await getDb().execute(sql`
          INSERT INTO sejour_evenements (reservation_id, type, cible, langue, creneau)
          VALUES (${reservationId}, ${type}, ${cible.toLowerCase()}, ${lang}, ${creneau})
          ON CONFLICT (reservation_id, type, cible, creneau) DO UPDATE SET nb = sejour_evenements.nb + 1, derniere = now()
        `);
      } catch (err) {
        console.error("Échec enregistrement événement séjour:", err);
      }
    });
  } catch {
    // le suivi ne doit jamais gêner le voyageur
  }
}
