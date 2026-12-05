// Relevé mensuel des paiements prestataires (2026-12-05, « paiements prestataires calculés
// automatiquement à partir des tâches terminées » de SuperHote) : à partir des ménages confirmés
// faits, des jours de cuisine dus et des interventions de maintenance avec un coût, un tableau par
// personne pour le mois — missions, dû, déjà payé, reste — plus l'export CSV pour la comptable.
// Fichier sans import, testé avec node --test.

export type RoleReleve = "menage" | "cuisine" | "maintenance";

export type EvenementPaiement = {
  nom: string;
  role: RoleReleve;
  montant: number; // MAD
  jours: number | null;
  date: Date; // date qui rattache la mission au mois (ménage fait, check-out, intervention)
  payeAt: Date | null;
  villaNom: string | null;
  libelle: string; // voyageur, ou équipement pour la maintenance
};

export type LigneReleve = {
  nom: string;
  role: RoleReleve;
  missions: number;
  jours: number;
  du: number;
  paye: number;
  reste: number;
  details: { date: Date; villaNom: string | null; libelle: string; montant: number; paye: boolean; jours: number | null }[];
};

export type Releve = {
  annee: number;
  mois: number; // 0-11
  lignes: LigneReleve[];
  totalDu: number;
  totalPaye: number;
  totalReste: number;
};

export function dansLeMois(date: Date, annee: number, mois: number): boolean {
  return date.getUTCFullYear() === annee && date.getUTCMonth() === mois;
}

export function releveMensuel(evenements: EvenementPaiement[], annee: number, mois: number): Releve {
  const parCle = new Map<string, LigneReleve>();
  for (const e of evenements) {
    if (e.montant <= 0 || !dansLeMois(e.date, annee, mois)) continue;
    const cle = `${e.role}|${e.nom.trim().toLowerCase()}`;
    const ligne = parCle.get(cle) ?? { nom: e.nom.trim(), role: e.role, missions: 0, jours: 0, du: 0, paye: 0, reste: 0, details: [] };
    ligne.missions += 1;
    ligne.jours += e.jours ?? 0;
    ligne.du += e.montant;
    if (e.payeAt) ligne.paye += e.montant;
    ligne.details.push({ date: e.date, villaNom: e.villaNom, libelle: e.libelle, montant: e.montant, paye: Boolean(e.payeAt), jours: e.jours });
    parCle.set(cle, ligne);
  }
  const ordreRole: Record<RoleReleve, number> = { menage: 0, cuisine: 1, maintenance: 2 };
  const lignes = [...parCle.values()]
    .map((l) => ({ ...l, reste: l.du - l.paye, details: l.details.sort((a, b) => a.date.getTime() - b.date.getTime()) }))
    .sort((a, b) => ordreRole[a.role] - ordreRole[b.role] || b.du - a.du || a.nom.localeCompare(b.nom));
  const totalDu = lignes.reduce((s, l) => s + l.du, 0);
  const totalPaye = lignes.reduce((s, l) => s + l.paye, 0);
  return { annee, mois, lignes, totalDu, totalPaye, totalReste: totalDu - totalPaye };
}

export const LIBELLE_ROLE: Record<RoleReleve, string> = { menage: "Ménage", cuisine: "Cuisine", maintenance: "Maintenance" };

function csvCellule(v: string | number): string {
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// CSV (séparateur ; pour Excel en français), une ligne par mission + une ligne de total par
// personne — ce que la comptable attend pour rapprocher avec la caisse.
export function releveCsv(releve: Releve): string {
  const lignes: string[] = [["Mois", "Personne", "Rôle", "Date", "Logement", "Mission", "Jours", "Montant MAD", "Payé"].join(";")];
  const moisTexte = `${releve.annee}-${String(releve.mois + 1).padStart(2, "0")}`;
  for (const l of releve.lignes) {
    for (const d of l.details) {
      lignes.push(
        [moisTexte, l.nom, LIBELLE_ROLE[l.role], d.date.toISOString().slice(0, 10), d.villaNom ?? "", d.libelle, d.jours ?? "", d.montant, d.paye ? "oui" : "non"].map(csvCellule).join(";")
      );
    }
    lignes.push([moisTexte, l.nom, LIBELLE_ROLE[l.role], "", "", `TOTAL ${l.missions} mission${l.missions > 1 ? "s" : ""}`, l.jours || "", l.du, `${l.paye} payé / ${l.reste} reste`].map(csvCellule).join(";"));
  }
  lignes.push([moisTexte, "TOUS", "", "", "", "TOTAL", "", releve.totalDu, `${releve.totalPaye} payé / ${releve.totalReste} reste`].map(csvCellule).join(";"));
  return "﻿" + lignes.join("\r\n");
}
