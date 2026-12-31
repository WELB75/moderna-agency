// Les demandes du voyageur deviennent des extras de sa fiche (Kamel, 2026-12-31 : « ça note tout
// directement sans que Mohamed ou Imane ait à noter quoi que ce soit »). Règles sans accès base,
// testées avec node --test ; l'écriture est dans extras-demandes.ts.

export type CategorieDemande = "piscine" | "cuisine" | "autre";

export type DemandePrix = { id: string; serviceKey: string; serviceLabel: string; jour: string; montantMad: number | null; statut: string; paiementStatut: string };

export function categorieDemande(serviceKey: string): CategorieDemande {
  if (serviceKey === "piscine-chauffee") return "piscine";
  if (serviceKey.startsWith("cuisiniere")) return "cuisine";
  return "autre";
}

const TRANSPORT = /transfert|navette/i;

export type GroupeDemandes = { categorie: CategorieDemande; libelle: string; demandes: DemandePrix[]; totalMad: number; jours: number };

// Demandes retenues (confirmées ou terminées, avec un prix) regroupées comme les lignes de la fiche :
// une ligne « piscine », une ligne « cuisinière », une par autre service.
export function grouperDemandes(demandes: DemandePrix[]): GroupeDemandes[] {
  const groupes = new Map<string, GroupeDemandes>();
  for (const d of demandes) {
    if (d.statut !== "confirmee" && d.statut !== "terminee") continue;
    if (!d.montantMad || d.montantMad <= 0) continue;
    const categorie = categorieDemande(d.serviceKey);
    const cle = categorie === "autre" ? `autre|${d.serviceLabel.toLowerCase()}` : categorie;
    const g = groupes.get(cle) ?? { categorie, libelle: categorie === "piscine" ? "Piscine chauffée" : categorie === "cuisine" ? "Service cuisinière" : d.serviceLabel, demandes: [], totalMad: 0, jours: 0 };
    g.demandes.push(d);
    g.totalMad += d.montantMad;
    g.jours = new Set(g.demandes.map((x) => x.jour)).size;
    groupes.set(cle, g);
  }
  return [...groupes.values()];
}

type Ligne = { categorie: string; libelle: string };

// La ligne de la fiche qui porte déjà ce service, saisie à la main ou créée par une demande.
export function ligneDuGroupe<L extends Ligne>(lignes: L[], g: Pick<GroupeDemandes, "categorie" | "libelle">): L | undefined {
  if (g.categorie !== "autre") return lignes.find((l) => l.categorie === g.categorie);
  const exacte = lignes.find((l) => l.categorie === "autre" && l.libelle.trim().toLowerCase() === g.libelle.trim().toLowerCase());
  if (exacte) return exacte;
  return TRANSPORT.test(g.libelle) ? lignes.find((l) => l.categorie === "autre" && TRANSPORT.test(l.libelle)) : undefined;
}

// « 5 j × 330 MAD » quand le total se divise juste, sinon « 1 × total ».
export function quantiteEtPrix(total: number, jours: number): { quantite: number; prixUnitaire: number } {
  if (jours > 1 && total % jours === 0) return { quantite: jours, prixUnitaire: total / jours };
  return { quantite: 1, prixUnitaire: total };
}
