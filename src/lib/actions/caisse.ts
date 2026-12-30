"use server";

import { estFactureDuLogement } from "@/lib/facture-logement";
import { sejourNommeDans } from "@/lib/caisse-lien";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cashEntries, caisseReconciliations, reservations, villas } from "@/db/schema";
import { analyzeCashReceipt } from "@/lib/caisse-receipt-ai";
import { tracer } from "@/lib/journal";
import { AGENCE_CHOIX, AGENCE_LIBELLE, descriptionAgence } from "@/lib/depense-agence";
import { isoJourMaroc } from "@/lib/bilan-proprietaire";
import { dateValide, reglerDepense } from "@/lib/depenses-releve-db";
import { moisEstValide } from "@/lib/releve-db";
import { assurerTablesControle } from "@/lib/caisses-controle-db";
import { estCaissePerso, nomCaissePerso, type CaissePerso } from "@/lib/caisses-perso";
import { caisseSeuleDuCompte, exigerAccesCaisse } from "@/lib/caisses-perso-acces";

// Renvoie { erreur } pour un refus que l'équipe doit comprendre (Next masque le texte des exceptions).
export async function createCashEntry(formData: FormData): Promise<{ erreur: string } | undefined> {
  await auth.protect();
  const user = await currentUser();

  const villaIdsBruts = (() => {
    try {
      const v = JSON.parse(String(formData.get("villaIds") ?? "[]"));
      return Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  })();
  // « Moderna Agency » coché : une part sans logement, au même titre que les logements cochés.
  const pourAgence = villaIdsBruts.includes(AGENCE_CHOIX);
  const villaIds = Array.from(new Set(villaIdsBruts)).filter((id) => id !== AGENCE_CHOIX);
  const villaId = (villaIds[0] ?? String(formData.get("villaId") ?? "").trim()) || null;
  let reservationId = String(formData.get("reservationId") ?? "").trim() || null;
  const type = String(formData.get("type") ?? "");
  let categorie = String(formData.get("categorie") ?? "").trim() || null;
  const caisse = String(formData.get("caisse") ?? "societe");
  const financePar = String(formData.get("financePar") ?? "societe");
  const moyenPaiement = String(formData.get("moyenPaiement") ?? "especes");
  const montant = String(formData.get("montant") ?? "").trim();
  const devise = String(formData.get("devise") ?? "MAD").trim() || "MAD";
  const description = String(formData.get("description") ?? "").trim();
  const responsable = String(formData.get("responsable") ?? "").trim() || null;
  const photoUrlsRaw = String(formData.get("photoUrls") ?? "").trim();
  const photoUrls = photoUrlsRaw ? (JSON.parse(photoUrlsRaw) as string[]) : [];

  if (!["remise", "loyer", "extra", "depense", "restitution"].includes(type)) {
    throw new Error("Type de mouvement invalide.");
  }
  if (caisse !== "societe" && !estCaissePerso(caisse)) {
    throw new Error("Caisse invalide.");
  }
  await exigerAccesCaisse(caisse);
  // Un compte limité à sa caisse ne se remet pas d'argent lui-même : la remise vient de la société.
  if (type === "remise" && (await caisseSeuleDuCompte())) throw new Error("Seul un administrateur peut confier de l'argent.");
  if (!["societe", "loyers_perso"].includes(financePar)) {
    throw new Error("Source de financement invalide.");
  }
  if (
    categorie &&
    !["femmes_menage", "cuisinieres", "jardinier", "coursier", "bureau", "hebergement", "autre"].includes(categorie)
  ) {
    throw new Error("Catégorie de dépense invalide.");
  }
  if (type === "depense" && !categorie) {
    throw new Error("Choisis une catégorie pour cette dépense.");
  }
  if (categorie === "hebergement" && !villaId) {
    throw new Error("Choisis le bien concerné pour une dépense d'hébergement.");
  }
  if (!["especes", "virement", "carte"].includes(moyenPaiement)) {
    throw new Error("Moyen de paiement invalide.");
  }
  const montantNum = Number(montant.replace(",", "."));
  if (!montantNum || montantNum <= 0) {
    throw new Error("Le montant doit être un nombre positif.");
  }
  if (type === "depense" && villaId && categorie === "coursier" && estFactureDuLogement(description)) categorie = "hebergement";
  // Voyageur nommé dans la description mais non choisi : on relie au séjour s'il n'y en a qu'un.
  if (!reservationId && villaId && villaIds.length <= 1 && description) {
    const sejours = await getDb()
      .select({ id: reservations.id, guestName: reservations.guestName, checkIn: reservations.checkIn })
      .from(reservations)
      .where(and(eq(reservations.villaId, villaId), ne(reservations.status, "annulee")));
    reservationId = sejourNommeDans(description, sejours, new Date());
  }

  // Date réelle de la dépense, si elle n'est pas du jour : c'est elle qui choisit le mois du relevé propriétaire.
  const aujourdhui = isoJourMaroc(new Date());
  const dateSaisie = type === "depense" ? String(formData.get("dateDepense") ?? "").trim() : "";
  const dateDepense = dateSaisie && dateSaisie !== aujourdhui ? dateSaisie : null;
  if (dateDepense) {
    if (!dateValide(dateDepense) || dateDepense > aujourdhui) return { erreur: "La date de la dépense est invalide ou dans le futur." };
    for (const id of new Set([villaId, ...villaIds])) {
      if (id && (await moisEstValide(id, dateDepense.slice(0, 7)))) return { erreur: "Le relevé propriétaire de ce mois est déjà validé pour ce logement. Rouvre-le d'abord, ou choisis une date du mois en cours." };
    }
  }

  const db = getDb();
  const agence = type === "depense" && pourAgence;
  const repartition = type === "depense" && villaIds.length + (agence ? 1 : 0) > 1;
  if (repartition && villaIds.length > 20) throw new Error("Trop de logements pour une seule dépense.");
  // Plusieurs logements : le montant est réparti à parts égales (au centime, le reste sur la première
  // ligne), une ligne par logement, pour que chaque logement porte sa part dans les comptes.
  const cibles: (string | null)[] = repartition ? [...villaIds, ...(agence ? [null] : [])] : [villaId];
  const centimes = Math.round(montantNum * 100);
  const part = Math.floor(centimes / cibles.length);
  const groupeDepense = repartition ? crypto.randomUUID() : null;
  for (let i = 0; i < cibles.length; i++) {
    const cents = part + (i === 0 ? centimes - part * cibles.length : 0);
    const texte = repartition ? `${description ? `${description} ` : ""}(part ${i + 1}/${cibles.length} de ${montantNum.toFixed(2)} ${devise})` : description || null;
    const [creee] = await db.insert(cashEntries).values({
    villaId: cibles[i],
    groupeDepense,
    reservationId,
    type: type as "remise" | "loyer" | "extra" | "depense" | "restitution",
    categorie:
      type === "depense"
        ? (categorie as "femmes_menage" | "cuisinieres" | "jardinier" | "coursier" | "bureau" | "hebergement" | "autre")
        : null,
    caisse: ["remise", "depense", "restitution"].includes(type) ? (caisse as "societe" | CaissePerso) : "societe",
    financePar: type === "depense" ? (financePar as "societe" | "loyers_perso") : "societe",
    moyenPaiement: moyenPaiement as "especes" | "virement" | "carte",
    montant: (cents / 100).toFixed(2),
    devise,
    description: agence && !cibles[i] ? descriptionAgence(texte) : texte,
    responsable,
    photoUrls,
    createdByUserId: user?.id ?? "inconnu",
    createdByName: user?.fullName ?? user?.username ?? "Équipe",
    }).returning({ id: cashEntries.id });
    if (dateDepense) await reglerDepense(creee.id, { date: dateDepense });
  }

  const [villa] = villaId ? await db.select({ nom: villas.nom }).from(villas).where(eq(villas.id, villaId)).limit(1) : [];
  await tracer({
    categorie: "caisse",
    action: "mouvement_caisse_cree",
    libelle: type === "depense" ? "Dépense enregistrée en caisse" : `Mouvement de caisse enregistré (${type})`,
    resume: `${montantNum.toFixed(2)} ${devise} · ${type}${categorie && type === "depense" ? ` (${categorie})` : ""} · caisse ${caisse} · ${moyenPaiement}${agence ? ` · ${AGENCE_LIBELLE}` : ""}${description ? ` · ${description}` : ""}`,
    villaId,
    villaNom: villa?.nom ?? null,
    reservationId,
  });

  revalidatePath("/caisse");
}

// Kamel, 2026-09-09 : "c'est moi qui ai donné l'argent de la caisse à Brahim, donc c'est en -
// des 6100 MAD" — l'argent remis à Brahim sort réellement de la caisse société en espèces, donc
// chaque remise doit AUSSI apparaître comme une dépense société du même montant, sinon le solde
// société reste faussement gonflé de tout ce qui a été donné à Brahim. Les deux écritures sont
// liées (linkedEntryId) pour pouvoir les supprimer ensemble depuis la corbeille.
export async function donnerArgentPersonne(personne: string, montant: number, photoUrls: string[]) {
  await auth.protect();
  if (!estCaissePerso(personne)) throw new Error("Caisse invalide.");
  if (await caisseSeuleDuCompte()) throw new Error("Seul un administrateur peut confier de l'argent.");
  const nom = nomCaissePerso(personne);
  const user = await currentUser();
  if (!montant || montant <= 0) {
    throw new Error("Le montant doit être un nombre positif.");
  }

  const db = getDb();
  const montantStr = montant.toFixed(2);
  const createdByUserId = user?.id ?? "inconnu";
  const createdByName = user?.fullName ?? user?.username ?? "Équipe";

  const [remise] = await db
    .insert(cashEntries)
    .values({
      type: "remise",
      caisse: personne,
      financePar: "societe",
      moyenPaiement: "especes",
      montant: montantStr,
      devise: "MAD",
      responsable: nom,
      photoUrls,
      createdByUserId,
      createdByName,
    })
    .returning({ id: cashEntries.id });

  const [depenseSociete] = await db
    .insert(cashEntries)
    .values({
      type: "depense",
      categorie: "coursier",
      caisse: "societe",
      financePar: "societe",
      moyenPaiement: "especes",
      montant: montantStr,
      devise: "MAD",
      description: `Avance donnée à ${nom}`,
      responsable: nom,
      photoUrls,
      linkedEntryId: remise.id,
      createdByUserId,
      createdByName,
    })
    .returning({ id: cashEntries.id });

  await db.update(cashEntries).set({ linkedEntryId: depenseSociete.id }).where(eq(cashEntries.id, remise.id));

  await tracer({ categorie: "caisse", action: "argent_donne_personne", libelle: `Argent donné à ${nom}`, resume: `${montantStr} MAD (remise + dépense société liée)` });

  revalidatePath("/caisse");
}

// Ancien nom, gardé pour les appels existants.
export async function donnerArgentBrahim(montant: number, photoUrls: string[]) {
  return donnerArgentPersonne("brahim", montant, photoUrls);
}

export async function addCashEntryPhotos(entryId: string, photoUrls: string[]) {
  await auth.protect();
  const db = getDb();
  const [entry] = await db.select().from(cashEntries).where(eq(cashEntries.id, entryId)).limit(1);
  if (!entry) throw new Error("Mouvement introuvable.");
  await exigerAccesCaisse(entry.caisse);

  await db
    .update(cashEntries)
    .set({ photoUrls: [...(entry.photoUrls ?? []), ...photoUrls] })
    .where(eq(cashEntries.id, entryId));

  revalidatePath("/caisse");
}

// Préremplissage IA d'une dépense à partir des photos du reçu (voir AddCashEntryDialog) —
// renvoie les champs extraits pour que Kamel les relise et les corrige si besoin avant
// d'enregistrer, jamais une écriture directe en caisse. Kamel, 2026-09-07 : "j'aimerais que
// l'IA elle puisse vraiment très bien les analyser [...] on verra avec les tests".
export async function analyzeCashReceiptPhotos(photoUrls: string[]) {
  await auth.protect();
  const extraction = await analyzeCashReceipt(photoUrls);

  let villaId: string | null = null;
  let villaLabel: string | null = null;
  const warnings = [...extraction.warnings];

  if (extraction.villaNumero) {
    const db = getDb();
    const [match] = await db.select({ id: villas.id, nom: villas.nom, numero: villas.numero }).from(villas).where(eq(villas.numero, extraction.villaNumero)).limit(1);
    if (match) {
      villaId = match.id;
      villaLabel = `${match.nom} (n°${match.numero})`;
    } else {
      warnings.push(`Numéro de villa "${extraction.villaNumero}" lu sur le reçu mais introuvable dans la liste des villas.`);
    }
  }

  return {
    montant: extraction.montant,
    description: extraction.description,
    villaId,
    villaLabel,
    warnings,
  };
}

// Marque "on repart de zéro" pour le solde société d'un moyen de paiement, sans toucher aux
// mouvements existants (gardés pour l'historique) — Kamel, 2026-09-16 : après un règlement réel
// avec le boss, le solde société ne doit plus compter les mouvements antérieurs.
export async function reconcilierCaisseSociete(moyenPaiement: string) {
  await auth.protect();
  await exigerAccesCaisse("societe");
  if (!["especes", "virement", "carte"].includes(moyenPaiement)) {
    throw new Error("Moyen de paiement invalide.");
  }
  const user = await currentUser();
  const db = getDb();
  await db.insert(caisseReconciliations).values({
    moyenPaiement: moyenPaiement as "especes" | "virement" | "carte",
    createdByName: user?.fullName ?? user?.username ?? "Équipe",
  });
  await tracer({ categorie: "caisse", action: "caisse_reconciliee", libelle: "Caisse société remise à zéro", resume: `Moyen de paiement : ${moyenPaiement}` });
  revalidatePath("/caisse");
}

export async function deleteCashEntry(entryId: string) {
  await auth.protect();
  const db = getDb();
  const user = await currentUser();
  // Une remise à Brahim et sa dépense société liée (voir donnerArgentBrahim) doivent disparaître
  // ensemble — sinon supprimer l'une des deux fausse de nouveau le solde société.
  const [entry] = await db.select().from(cashEntries).where(eq(cashEntries.id, entryId)).limit(1);
  if (!entry) return;
  await exigerAccesCaisse(entry.caisse);
  // Un compte limité à sa caisse ne corrige que SA saisie, dans les 10 minutes : au-delà, un
  // administrateur (Kamel, 2026-12-14 : plus de suppression silencieuse, avis des comptables).
  if (await caisseSeuleDuCompte()) {
    const recent = Date.now() - new Date(entry.createdAt).getTime() < 10 * 60_000;
    if (entry.createdByUserId !== (user?.id ?? "inconnu") || !recent) throw new Error("Seul un administrateur peut supprimer ce mouvement (tu ne peux corriger que ta saisie des 10 dernières minutes).");
  }
  let liee: typeof entry | undefined;
  if (entry.linkedEntryId) [liee] = await db.select().from(cashEntries).where(eq(cashEntries.id, entry.linkedEntryId)).limit(1);

  // Copie dans la corbeille avant de supprimer : rien ne disparaît sans trace, un administrateur peut restaurer.
  await assurerTablesControle();
  await db.execute(sql`
    INSERT INTO caisse_corbeille (caisse, entree, liee, supprime_par)
    VALUES (${entry.caisse}, ${JSON.stringify(entry)}::jsonb, ${liee ? JSON.stringify(liee) : null}::jsonb, ${user?.fullName ?? user?.username ?? "Équipe"})
  `);
  // Dépense répartie sur plusieurs logements : les autres lignes du groupe disparaissent avec elle (et
  // vont aussi dans la corbeille), sinon il resterait des parts orphelines.
  let nbGroupe = 0;
  if (entry.groupeDepense) {
    const autres = await db.select().from(cashEntries).where(and(eq(cashEntries.groupeDepense, entry.groupeDepense), ne(cashEntries.id, entryId)));
    for (const a of autres) {
      await db.execute(sql`
        INSERT INTO caisse_corbeille (caisse, entree, liee, supprime_par)
        VALUES (${a.caisse}, ${JSON.stringify(a)}::jsonb, ${null}::jsonb, ${user?.fullName ?? user?.username ?? "Équipe"})
      `);
      await db.delete(cashEntries).where(eq(cashEntries.id, a.id));
      nbGroupe++;
    }
  }
  await db.delete(cashEntries).where(eq(cashEntries.id, entryId));
  if (entry.linkedEntryId) await db.delete(cashEntries).where(eq(cashEntries.id, entry.linkedEntryId));
  await tracer({
    categorie: "caisse",
    action: "mouvement_caisse_supprime",
    libelle: "Mouvement de caisse supprimé (corbeille)",
    resume: `${entry.montant} ${entry.devise} · ${entry.type}${entry.description ? ` · ${entry.description}` : ""}${entry.linkedEntryId ? " (+ écriture liée)" : ""}${nbGroupe > 0 ? ` (+ ${nbGroupe} autre(s) part(s) du même groupe)` : ""}`,
    villaId: entry.villaId ?? null,
  });
  revalidatePath("/caisse");
}
