"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { auteurConnecte, tracer } from "@/lib/journal";
import { devisParId, insererDevis, majStatutDevis, supprimerDevisDb, type Devis } from "@/lib/devis-db";
import { calculerTotauxDevis, libelleStatutDevis, STATUTS_SUIVANTS, type LigneDevis, type StatutDevis, type TypeLigneDevis } from "@/lib/devis-calcul";
import { formaterTotaux } from "@/lib/compta-reservation-format";

// Devis complets : création, changement de statut, suppression d'un brouillon.

export type SaisieDevis = {
  clientNom: string;
  clientTelephone: string;
  clientEmail: string;
  villaId: string | null;
  villaNom: string | null;
  debut: string | null;
  fin: string | null;
  nuits: number;
  devise: string;
  lignes: LigneDevis[];
  remisePourcentage: number;
  remiseCode: string | null;
  valideJusqu: string | null;
  note: string;
};

const TYPES: TypeLigneDevis[] = ["nuits", "menage", "extra", "libre"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function nombre(n: unknown, borne: number): number {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0 || v > borne) throw new Error("Montant ou quantité invalide.");
  return v;
}

export async function creerDevis(s: SaisieDevis): Promise<{ id: string; numero: string }> {
  await auth.protect();
  const clientNom = String(s.clientNom ?? "").trim().slice(0, 120);
  if (!clientNom) throw new Error("Le nom du client est obligatoire.");
  if (!Array.isArray(s.lignes) || s.lignes.length === 0) throw new Error("Ajoutez au moins une ligne au devis.");
  if (s.lignes.length > 60) throw new Error("Trop de lignes.");
  const lignes: LigneDevis[] = s.lignes.map((l) => {
    const libelle = String(l.libelle ?? "").trim().slice(0, 160);
    if (!libelle) throw new Error("Chaque ligne doit avoir un libellé.");
    if (!TYPES.includes(l.type)) throw new Error("Type de ligne invalide.");
    return { type: l.type, libelle, quantite: nombre(l.quantite, 10000), prixUnitaire: nombre(l.prixUnitaire, 100_000_000), devise: String(l.devise ?? "EUR").trim().toUpperCase().slice(0, 5) || "EUR" };
  });
  const debut = s.debut && DATE_RE.test(s.debut) ? s.debut : null;
  const fin = s.fin && DATE_RE.test(s.fin) ? s.fin : null;
  const valideJusqu = s.valideJusqu && DATE_RE.test(s.valideJusqu) ? s.valideJusqu : null;
  const pct = Math.min(100, Math.max(0, Number(s.remisePourcentage) || 0));
  const remise = pct > 0 ? { pourcentage: pct, code: s.remiseCode ? String(s.remiseCode).slice(0, 30) : null } : null;
  const auteur = await auteurConnecte();

  const devis = await insererDevis({
    clientNom,
    clientTelephone: String(s.clientTelephone ?? "").trim().slice(0, 40) || null,
    clientEmail: String(s.clientEmail ?? "").trim().slice(0, 120) || null,
    villaId: s.villaId || null,
    villaNom: s.villaNom ? String(s.villaNom).slice(0, 120) : null,
    debut,
    fin,
    nuits: Math.max(0, Math.round(Number(s.nuits) || 0)),
    devise: String(s.devise ?? "EUR").trim().toUpperCase().slice(0, 5) || "EUR",
    lignes,
    remise,
    valideJusqu,
    note: String(s.note ?? "").trim().slice(0, 500) || null,
    crePar: auteur.nom,
  });
  const t = calculerTotauxDevis(devis.lignes, devis.devise, devis.remise);
  await tracer({ categorie: "devis", action: "devis_cree", libelle: `Devis ${devis.numero} créé`, resume: `${devis.clientNom}${devis.villaNom ? ` · ${devis.villaNom}` : ""} · ${formaterTotaux(t.totaux, devis.devise)}`, villaId: devis.villaId, villaNom: devis.villaNom, auteur });
  revalidatePath("/devis");
  revalidatePath("/devis/liste");
  return { id: devis.id, numero: devis.numero };
}

export async function changerStatutDevis(id: string, statut: StatutDevis): Promise<Devis> {
  await auth.protect();
  const actuel = await devisParId(id);
  if (!actuel) throw new Error("Devis introuvable.");
  // « expiré » se calcule à la date de validité, il ne se pose pas à la main.
  if (statut === "expire" || !["brouillon", "envoye", "accepte", "refuse"].includes(statut)) throw new Error("Statut invalide.");
  if (statut !== actuel.statut && !STATUTS_SUIVANTS[actuel.statut].includes(statut)) throw new Error(`Un devis ${libelleStatutDevis(actuel.statut).toLowerCase()} ne peut pas passer en ${libelleStatutDevis(statut).toLowerCase()}.`);
  const maj = await majStatutDevis(id, statut);
  if (!maj) throw new Error("Devis introuvable.");
  const auteur = await auteurConnecte();
  await tracer({ categorie: "devis", action: "devis_statut", libelle: `Devis ${maj.numero} : ${libelleStatutDevis(statut).toLowerCase()}`, resume: `${maj.clientNom}`, villaId: maj.villaId, villaNom: maj.villaNom, auteur });
  revalidatePath("/devis/liste");
  revalidatePath(`/devis/${id}`);
  return maj;
}

export async function supprimerDevis(id: string): Promise<void> {
  await auth.protect();
  const d = await devisParId(id);
  if (!d) return;
  if (d.statutBrut !== "brouillon") throw new Error("Seul un brouillon peut être supprimé.");
  await supprimerDevisDb(id);
  await tracer({ categorie: "devis", action: "devis_supprime", libelle: `Devis ${d.numero} supprimé`, resume: d.clientNom, auteur: await auteurConnecte() });
  revalidatePath("/devis/liste");
}
