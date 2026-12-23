"use server";

import { randomBytes } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { notifierKamelTelegram } from "@/lib/telegram";
import { ajouterAnnonce, changerEtapeDb, clientParToken, clientsCreesRecemment, compterAnnonces, creerClient, demanderAppelDb } from "@/lib/connexion-client-db";
import { etapeValide, lireAnnonce, verifierClient } from "@/lib/connexion-client-regles";

const MAX_ANNONCES = 30;

// Une ligne par annonce : un lien Airbnb / Booking, ou un nom de logement saisi à la main.
async function enregistrerLignes(clientId: string, lignes: string): Promise<{ ajoutees: number; refusees: string[] }> {
  let deja = await compterAnnonces(clientId);
  const refusees: string[] = [];
  let ajoutees = 0;
  for (const brut of lignes.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, MAX_ANNONCES)) {
    if (deja >= MAX_ANNONCES) break;
    const estLien = /^(https?:\/\/|www\.)|airbnb\.|booking\.com/i.test(brut);
    if (estLien) {
      const a = lireAnnonce(brut);
      if (!a.ok) {
        refusees.push(brut.slice(0, 80));
        continue;
      }
      await ajouterAnnonce(clientId, { plateforme: a.plateforme, url: a.url, reference: a.reference, titre: null });
    } else {
      await ajouterAnnonce(clientId, { plateforme: "manuel", url: null, reference: null, titre: brut.slice(0, 120) });
    }
    ajoutees++;
    deja++;
  }
  return { ajoutees, refusees };
}

export type ResultatCreation = { ok: true; token: string; refusees: string[] } | { ok: false; erreur: string; champ?: string };

export async function creerEspaceClient(entree: { nom?: string; societe?: string; email?: string; telephone?: string; annonces?: string; site?: string }): Promise<ResultatCreation> {
  if (entree.site) return { ok: false, erreur: "Demande refusée." };
  const v = verifierClient(entree);
  if (!v.ok) return { ok: false, erreur: "Vérifiez vos coordonnées.", champ: v.champ };
  if ((await clientsCreesRecemment()) >= 20) return { ok: false, erreur: "Trop de demandes pour le moment. Réessayez dans une heure." };
  const token = randomBytes(24).toString("base64url");
  const id = await creerClient({ token, ...v.valeur });
  const { ajoutees, refusees } = await enregistrerLignes(id, String(entree.annonces ?? ""));
  await notifierKamelTelegram(`Nouveau client à connecter : ${v.valeur.nom}${v.valeur.societe ? ` (${v.valeur.societe})` : ""}, ${ajoutees} annonce(s). À traiter dans Hébergements > Nouveaux clients.`);
  return { ok: true, token, refusees };
}

export async function ajouterAnnoncesClient(token: string, lignes: string): Promise<{ ok: boolean; refusees: string[] }> {
  const c = await clientParToken(token);
  if (!c) return { ok: false, refusees: [] };
  const r = await enregistrerLignes(c.id, lignes);
  revalidatePath(`/connecter/${token}`);
  return { ok: true, refusees: r.refusees };
}

export async function demanderAppelClient(token: string): Promise<{ ok: boolean }> {
  const c = await clientParToken(token);
  if (!c) return { ok: false };
  const premiere = !c.appelDemandeAt;
  await demanderAppelDb(c.id);
  if (premiere) await notifierKamelTelegram(`${c.nom} demande un appel pour connecter ses annonces (${c.telephone}).`);
  revalidatePath(`/connecter/${token}`);
  return { ok: true };
}

export async function changerEtapeAnnonce(annonceId: string, etape: string, note: string): Promise<{ ok: boolean }> {
  await auth.protect();
  if (!etapeValide(etape) || !/^[0-9a-f-]{36}$/i.test(annonceId)) return { ok: false };
  await changerEtapeDb(annonceId, etape, note.trim().slice(0, 500) || null);
  revalidatePath("/villas/connexions");
  return { ok: true };
}
