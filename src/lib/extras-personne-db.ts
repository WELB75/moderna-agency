// Extras par personne sur une période, pour l'onglet « Défi extras » (même modèle que la Caisse :
// Kamel, 2026-12-15). Rien n'est modifié ni converti : chaque montant garde sa devise, les totaux
// sont séparés par devise.
//  - « vendu » : les extras facturés dont la personne est la vendeuse (registre extras_ventes) ;
//  - « encaissé » : les paiements d'extras qu'elle a encaissés (reservation_encaissements, colonne par).
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { assurerTableEncaissements } from "@/lib/encaissements-db";
import { assurerTableVentes, rattraperVentesAnciennes } from "@/lib/extras-ventes-db";
import { caisseDuPrenom, type CaissePerso } from "@/lib/caisses-perso";
import { cleLigneExtra } from "@/lib/compta-reservation-format";

export type ExtraVendu = {
  id: string;
  reservationId: string;
  le: string;
  prestation: string;
  quantite: number;
  montant: number;
  devise: string;
  client: string | null;
  logement: string | null;
  note: string | null;
};

export type ExtraEncaisse = {
  id: string;
  reservationId: string;
  le: string;
  prestation: string;
  montant: number;
  devise: string;
  moyen: string;
  client: string | null;
  logement: string | null;
  note: string | null;
  reverseMode: "virement" | "especes" | null;
  reverseLe: string | null;
  reversePar: string | null;
  proprietaire: boolean; // payé directement au propriétaire : rien à lui reverser
};

export type ExtrasPersonne = { vendus: ExtraVendu[]; encaisses: ExtraEncaisse[] };

const libelleCle = (cle: string | null) => (cle ? cle.replace(/^autre\|/, "") : "Extra");

type LigneVente = {
  id: string;
  reservation_id: string;
  cle_ligne: string;
  libelle: string;
  quantite: string;
  prix_total: string;
  devise: string;
  vendeur_caisse: string;
  cree_le: string | Date;
  guest_name: string | null;
  logement: string | null;
};

type LigneEncaissement = {
  id: string;
  reservation_id: string;
  cle_ligne: string | null;
  par: string | null;
  moyen: string;
  montant: string;
  devise: string;
  reverse_mode: string | null;
  reverse_le: string | Date | null;
  reverse_par: string | null;
  created_at: string | Date;
  guest_name: string | null;
  logement: string | null;
};

export async function extrasParPersonne(debut: Date, finExclusive: Date): Promise<Record<CaissePerso, ExtrasPersonne>> {
  await Promise.all([assurerTableVentes(), assurerTableEncaissements()]);
  await rattraperVentesAnciennes();
  const db = getDb();
  const d = debut.toISOString();
  const f = finExclusive.toISOString();
  const [ventes, encs] = await Promise.all([
    db.execute(sql`
      SELECT v.id, v.reservation_id, v.cle_ligne, v.libelle, v.quantite, v.prix_total, v.devise, v.vendeur_caisse, v.cree_le,
             r.guest_name, vl.nom AS logement
      FROM extras_ventes v
      JOIN reservations r ON r.id = v.reservation_id
      LEFT JOIN villas vl ON vl.id = r.villa_id
      WHERE v.cree_le >= ${d}::timestamptz AND v.cree_le < ${f}::timestamptz AND v.vendeur_caisse IS NOT NULL
      ORDER BY v.cree_le DESC
    `),
    db.execute(sql`
      SELECT e.id, e.reservation_id, e.cle_ligne, e.par, e.moyen, e.montant, e.devise, e.reverse_mode, e.reverse_le, e.reverse_par, e.created_at,
             r.guest_name, vl.nom AS logement
      FROM reservation_encaissements e
      JOIN reservations r ON r.id = e.reservation_id
      LEFT JOIN villas vl ON vl.id = r.villa_id
      WHERE e.objet = 'extra' AND e.created_at >= ${d}::timestamptz AND e.created_at < ${f}::timestamptz
      ORDER BY e.created_at DESC
    `),
  ]);
  const lignesVentes = ventes.rows as unknown as LigneVente[];
  const lignesEncs = encs.rows as unknown as LigneEncaissement[];

  // Notes de prestation (le petit crayon) des réservations concernées, retrouvées par clé de ligne.
  const ids = Array.from(new Set([...lignesVentes, ...lignesEncs].map((r) => r.reservation_id)));
  const notes = new Map<string, string>();
  if (ids.length > 0) {
    const res = await db.execute(sql`
      SELECT reservation_id, categorie, libelle, note FROM reservation_lignes
      WHERE note IS NOT NULL AND reservation_id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)})
    `);
    for (const l of res.rows as unknown as { reservation_id: string; categorie: string; libelle: string; note: string }[]) {
      notes.set(`${l.reservation_id}|${cleLigneExtra({ categorie: l.categorie as never, libelle: l.libelle })}`, l.note);
    }
  }

  const out: Record<CaissePerso, ExtrasPersonne> = {
    kamel: { vendus: [], encaisses: [] },
    mohamed: { vendus: [], encaisses: [] },
    imane: { vendus: [], encaisses: [] },
    brahim: { vendus: [], encaisses: [] },
  };
  for (const r of lignesVentes) {
    const p = out[r.vendeur_caisse as CaissePerso];
    if (!p) continue;
    p.vendus.push({
      id: r.id,
      reservationId: r.reservation_id,
      le: new Date(r.cree_le).toISOString(),
      prestation: r.libelle,
      quantite: Number(r.quantite),
      montant: Number(r.prix_total),
      devise: r.devise,
      client: r.guest_name,
      logement: r.logement,
      note: notes.get(`${r.reservation_id}|${r.cle_ligne}`) ?? null,
    });
  }
  for (const r of lignesEncs) {
    const caisse = caisseDuPrenom(r.par);
    if (!caisse) continue;
    out[caisse].encaisses.push({
      id: r.id,
      reservationId: r.reservation_id,
      le: new Date(r.created_at).toISOString(),
      prestation: libelleCle(r.cle_ligne),
      montant: Number(r.montant),
      devise: r.devise,
      moyen: r.moyen,
      client: r.guest_name,
      logement: r.logement,
      note: r.cle_ligne ? (notes.get(`${r.reservation_id}|${r.cle_ligne}`) ?? null) : null,
      reverseMode: r.reverse_mode === "virement" || r.reverse_mode === "especes" ? r.reverse_mode : null,
      reverseLe: r.reverse_le ? new Date(r.reverse_le).toISOString() : null,
      reversePar: r.reverse_par,
      proprietaire: r.moyen === "proprietaire",
    });
  }
  return out;
}
