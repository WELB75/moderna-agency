import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableEncaissements } from "@/lib/encaissements-db";
import { caisseDuPrenom, type CaissePerso } from "@/lib/caisses-perso";

// Espèces encaissées chez les clients (extras) par une personne et pas encore reversées au
// propriétaire : c'est de l'argent qu'elle a en main, donc dans SA caisse.
export type EncaisseARerverser = {
  id: string;
  reservationId: string;
  caisse: CaissePerso;
  montant: number;
  devise: string;
  le: string;
  client: string | null;
  logement: string | null;
  prestation: string | null;
};

export async function encaisseAReverser(): Promise<EncaisseARerverser[]> {
  await assurerTableEncaissements();
  const res = await getDb().execute(sql`
    SELECT e.id, e.reservation_id, e.montant, e.devise, e.par, e.created_at, e.cle_ligne, r.guest_name, v.nom AS villa_nom
    FROM reservation_encaissements e
    LEFT JOIN reservations r ON r.id = e.reservation_id
    LEFT JOIN villas v ON v.id = r.villa_id
    WHERE e.objet = 'extra' AND e.moyen = 'especes' AND e.reverse_mode IS NULL
    ORDER BY e.created_at DESC
  `);
  const out: EncaisseARerverser[] = [];
  for (const row of res.rows as { id: string; reservation_id: string; montant: string; devise: string; par: string | null; created_at: string | Date; cle_ligne: string | null; guest_name: string | null; villa_nom: string | null }[]) {
    const caisse = caisseDuPrenom(row.par);
    if (!caisse) continue;
    out.push({
      id: row.id,
      reservationId: row.reservation_id,
      caisse,
      montant: Number(row.montant),
      devise: row.devise,
      le: new Date(row.created_at).toISOString(),
      client: row.guest_name,
      logement: row.villa_nom,
      prestation: row.cle_ligne ? row.cle_ligne.replace(/^autre\|/, "") : null,
    });
  }
  return out;
}
