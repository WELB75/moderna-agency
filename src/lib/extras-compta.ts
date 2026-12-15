import { paiementsExtrasDesReservations } from "@/lib/encaissements-db";
import { cleLigneExtra, type PaiementExtra } from "@/lib/compta-reservation-format";
import { libelleMoyen } from "@/lib/encaissements";
import type { LigneRapport } from "@/lib/compta-rapport";

// Extras encaissés sur place, vus par la comptable (Kamel, 2026-12-15 : « il faut que ce soit clair
// dans les détails pour Sanaa »). Une ligne par paiement d'extra : prestation, note, montant, qui a
// encaissé, et où en est l'argent par rapport au propriétaire.
//  - « chez_encaisseur » : encaissé par Mohamed / Imane / … , le propriétaire n'a pas encore reçu ;
//  - « recu_proprio » : le propriétaire a reçu (virement ou espèces, avec la date et qui l'a saisi) ;
//  - « direct_proprio » : le client a payé directement le propriétaire.

export type StatutProprio = "chez_encaisseur" | "recu_proprio" | "direct_proprio";

export type ExtraCompta = {
  reservationId: string;
  depart: Date;
  client: string;
  logement: string;
  prestation: string;
  note: string | null;
  montant: number;
  devise: string;
  moyen: string; // libellé (Espèces, Virement…)
  encaissePar: string; // prénom, ou « Non renseigné »
  le: string;
  statut: StatutProprio;
  modeReversement: "virement" | "especes" | null;
  reverseLe: string | null;
  reversePar: string | null;
};

const prenom = (nom: string | null | undefined) => nom?.trim().split(/\s+/)[0] || null;

export function libelleStatutProprio(e: Pick<ExtraCompta, "statut" | "encaissePar" | "modeReversement" | "reverseLe" | "reversePar">): string {
  if (e.statut === "direct_proprio") return "Payé directement au propriétaire";
  if (e.statut === "recu_proprio") {
    const mode = e.modeReversement === "virement" ? "virement" : "espèces";
    const date = e.reverseLe ? ` le ${new Date(e.reverseLe).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" })}` : "";
    const par = e.reversePar ? ` (saisi par ${prenom(e.reversePar)})` : "";
    return `Reçu par le propriétaire : ${mode}${date}${par}`;
  }
  return `Encaissé par ${e.encaissePar}, pas encore reçu par le propriétaire`;
}

export async function extrasDuRapport(lignes: LigneRapport[]): Promise<ExtraCompta[]> {
  const paiements = await paiementsExtrasDesReservations(lignes.map((l) => l.id));
  const out: ExtraCompta[] = [];
  for (const l of lignes) {
    for (const p of paiements.get(l.id) ?? []) out.push(versExtra(l, p));
  }
  return out.sort((a, b) => a.depart.getTime() - b.depart.getTime() || a.le.localeCompare(b.le));
}

function versExtra(l: LigneRapport, p: PaiementExtra): ExtraCompta {
  const ligne = l.lignes.find((x) => cleLigneExtra(x) === p.cle);
  const statut: StatutProprio = p.moyen === "proprietaire" ? "direct_proprio" : p.reverseMode ? "recu_proprio" : "chez_encaisseur";
  return {
    reservationId: l.id,
    depart: l.depart,
    client: l.client,
    logement: l.logement,
    prestation: ligne?.libelle ?? p.cle.replace(/^autre\|/, ""),
    note: ligne?.note?.trim() || null,
    montant: p.montant,
    devise: p.devise,
    moyen: libelleMoyen(p.moyen),
    encaissePar: prenom(p.par) ?? "Non renseigné",
    le: p.le,
    statut,
    modeReversement: p.reverseMode ?? null,
    reverseLe: p.reverseLe ?? null,
    reversePar: p.reversePar ?? null,
  };
}

// « Encaissés mais pas encore reçus par le propriétaire », par personne et par devise.
export type RecapNonReverse = { personne: string; devise: string; nb: number; montant: number };

export function recapNonReverses(extras: ExtraCompta[]): RecapNonReverse[] {
  const m = new Map<string, RecapNonReverse>();
  for (const e of extras) {
    if (e.statut !== "chez_encaisseur") continue;
    const cle = `${e.encaissePar}|${e.devise}`;
    const g = m.get(cle) ?? { personne: e.encaissePar, devise: e.devise, nb: 0, montant: 0 };
    g.nb += 1;
    g.montant = Math.round((g.montant + e.montant) * 100) / 100;
    m.set(cle, g);
  }
  return [...m.values()].sort((a, b) => a.personne.localeCompare(b.personne) || a.devise.localeCompare(b.devise));
}

const csvCellule = (v: string | number) => {
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function extrasEnCsv(extras: ExtraCompta[]): string {
  const num = (n: number) => n.toFixed(2).replace(".", ",");
  const jour = (d: Date | string) => new Date(d).toISOString().slice(0, 10);
  const entetes = [
    "Départ", "Client", "Logement", "Prestation", "Note", "Montant", "Devise", "Moyen", "Encaissé par", "Date d'encaissement",
    "Statut propriétaire", "Mode de reversement", "Date de réception propriétaire", "Reversement saisi par",
  ];
  const rows = extras.map((e) => [
    jour(e.depart), e.client, e.logement, e.prestation, e.note ?? "", num(e.montant), e.devise, e.moyen, e.encaissePar, jour(e.le),
    e.statut === "direct_proprio" ? "Payé directement au propriétaire" : e.statut === "recu_proprio" ? "Reçu par le propriétaire" : "Pas encore reçu par le propriétaire",
    e.modeReversement === "virement" ? "Virement" : e.modeReversement === "especes" ? "Espèces" : "",
    e.reverseLe ? jour(e.reverseLe) : "", e.reversePar ?? "",
  ]);
  return "﻿" + [entetes, ...rows].map((ligne) => ligne.map(csvCellule).join(";")).join("\r\n");
}
