import Anthropic from "@anthropic-ai/sdk";
import { desc, eq, ilike, ne, and, inArray, gte, lte } from "drizzle-orm";
import { startOfDay, endOfDay } from "date-fns";
import type { MessageParam, Tool, ToolResultBlockParam } from "@anthropic-ai/sdk/resources/messages";
import { getDb } from "@/db";
import {
  cashEntries,
  villas,
  domaines,
  reservations,
  personnel,
  personnelAffectations,
  chatMessages,
  chatCategorieEnum,
  maintenanceRecords,
} from "@/db/schema";
import { domaineEstActif } from "@/lib/domaines-actifs";
import { UTILISATEUR_PRINCIPAL, type UtilisateurTelegram } from "@/lib/telegram-agent/utilisateurs";
import { getCaisseDetail, getStatistiques, getTournees } from "@/lib/telegram-agent/stats-caisse";
import { getVillaCodes, getOccupation, getDisponibilites } from "@/lib/telegram-agent/consultation";
import { infosReservations } from "@/lib/telegram-agent/infos-resa";
import { ajouterNoteVilla, lireNotesVilla } from "@/lib/telegram-agent/notes";
import { CATEGORIES_NOTES, CLES_CATEGORIES_NOTES } from "@/lib/notes-villa";
import { montantMenageDu, montantCuisineDu, estPayeParProprietaire } from "@/lib/personnel-tarifs";

const client = new Anthropic();

type ChatCategorie = (typeof chatCategorieEnum.enumValues)[number];
const CATEGORIES: ChatCategorie[] = ["menage_cuisine", "reservations", "maintenance", "caisse", "securite_documents", "urgent", "general"];

const tools: Tool[] = [
  {
    name: "record_cash_entry",
    description:
      "Enregistre un mouvement de caisse (dépense, loyer reçu, extra, argent confié, ou restitution). Appeler dès que Kamel décrit un mouvement d'argent clair, même en une phrase courte.",
    input_schema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["depense", "loyer", "extra", "remise", "restitution"],
          description:
            "depense = argent donné/dépensé ; loyer = paiement de location reçu d'un client ; extra = recette annexe (petit-déj, options, caution retenue...) ; remise = argent confié à l'agence pour les dépenses courantes ; restitution = argent rendu à un client.",
        },
        montant: { type: "number", description: "Montant, toujours positif." },
        devise: { type: "string", enum: ["MAD", "EUR"], description: "Par défaut MAD si non précisé." },
        description: { type: "string", description: "Résumé court et clair du mouvement (qui, pourquoi)." },
        responsable: { type: "string", description: "Personne concernée (à qui donné, ou qui a payé), si connue." },
        financePar: {
          type: "string",
          enum: ["societe", "loyers_perso"],
          description:
            "Uniquement pour type=depense. 'societe' (défaut) si l'argent vient de l'avance que la société lui a confiée (remise) — c'est le cas normal. 'loyers_perso' UNIQUEMENT si Kamel précise explicitement avoir payé avec ses propres loyers/sa propre poche plutôt qu'avec l'argent confié par la société (ex. \"j'ai payé ça avec mes loyers\", \"de ma poche\", \"pas avec l'argent de la société\") — une dépense loyers_perso n'est pas remboursable par la société, contrairement à societe. Ne jamais deviner loyers_perso sans indication claire.",
        },
        villaNom: { type: "string", description: "Nom exact de la villa concernée si mentionnée, sinon omettre." },
        guestName: {
          type: "string",
          description:
            "Nom du client précis concerné par ce mouvement, si identifiable (ex. \"j'ai récupéré 40400 de Tawfik\", \"payé la cuisinière pour les Dupont\") — relie le mouvement à sa réservation, et pour un loyer met aussi à jour son montant payé. Omettre si aucun client précis n'est concerné (dépense générale, paiement personnel non lié à un séjour).",
        },
      },
      required: ["type", "montant", "description"],
    },
  },
  {
    name: "cancel_last_entry",
    description:
      "Annule/supprime le tout dernier mouvement de caisse enregistré par cet agent dans cette conversation (ex. Kamel dit \"non c'est faux\", \"annule\", \"erreur\"). N'annule jamais un mouvement plus ancien que le dernier.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_cash_summary",
    description: "Donne les totaux de la caisse (loyers reçus, argent confié, dépenses, restitutions, solde) par devise, depuis le début.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "find_reservation",
    description:
      "Cherche une ou plusieurs réservations par nom de client (et villa en option). Retourne dates, villa, statut de paiement, personnel affecté. Utiliser pour répondre à toute question sur qui est où, quand, ou combien un client a payé.",
    input_schema: {
      type: "object",
      properties: {
        guestName: { type: "string", description: "Nom (ou début de nom) du client." },
        villaNom: { type: "string", description: "Nom de la villa, si précisé, pour affiner la recherche." },
      },
      required: ["guestName"],
    },
  },
  {
    name: "mark_menage_done",
    description: "Confirme qu'un ménage a été fait pour une réservation donnée — équivalent à cocher \"fait\" dans l'app.",
    input_schema: {
      type: "object",
      properties: {
        personnelNom: { type: "string", description: "Prénom de la femme de ménage." },
        guestName: { type: "string", description: "Nom du client de la réservation concernée." },
        villaNom: { type: "string", description: "Villa concernée, si connue (aide à désambiguïser)." },
      },
      required: ["personnelNom", "guestName"],
    },
  },
  {
    name: "mark_staff_paid",
    description:
      "Marque une affectation (ménage ou cuisine) comme payée ET enregistre automatiquement la dépense correspondante en caisse (montant calculé selon le tarif, pas besoin de le donner). Utiliser quand Kamel dit avoir payé quelqu'un pour un ménage/une cuisine déjà fait(e).",
    input_schema: {
      type: "object",
      properties: {
        personnelNom: { type: "string", description: "Prénom de la personne payée." },
        guestName: { type: "string", description: "Nom du client de la réservation concernée." },
        villaNom: { type: "string", description: "Villa concernée, si connue (aide à désambiguïser)." },
        financePar: {
          type: "string",
          enum: ["societe", "loyers_perso"],
          description:
            "'societe' (défaut) si payé avec l'argent confié par la société. 'loyers_perso' UNIQUEMENT si Kamel précise explicitement avoir payé avec ses propres loyers — ne jamais deviner sans indication claire (voir record_cash_entry).",
        },
      },
      required: ["personnelNom", "guestName"],
    },
  },
  {
    name: "get_personnel_summary",
    description: "Donne le total gagné et déjà reçu (depuis le début) pour une femme de ménage ou cuisinière donnée.",
    input_schema: {
      type: "object",
      properties: { personnelNom: { type: "string", description: "Son prénom." } },
      required: ["personnelNom"],
    },
  },
  {
    name: "update_villa_code",
    description: "Met à jour un code d'accès d'une villa (boîtier, porte d'entrée, chambre master, ou wifi).",
    input_schema: {
      type: "object",
      properties: {
        villaNom: { type: "string", description: "Nom exact de la villa." },
        champ: { type: "string", enum: ["boitier", "porte_entree", "chambre_master", "wifi"] },
        valeur: { type: "string", description: "Le nouveau code." },
      },
      required: ["villaNom", "champ", "valeur"],
    },
  },
  {
    name: "get_agenda",
    description:
      "Donne le programme d'une journée précise : arrivées, départs, ménage de départ à faire, cuisine active, maintenance prévue. Utiliser pour toute question du type \"qu'est-ce que je dois faire demain/aujourd'hui/le [date]\", \"c'est quoi le programme de...\".",
    input_schema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description:
            "Date au format YYYY-MM-DD. Résous toi-même les dates relatives (\"demain\", \"après-demain\"...) à partir de la date d'aujourd'hui donnée plus haut, plutôt que de la demander à Kamel.",
        },
      },
      required: ["date"],
    },
  },
  {
    name: "get_villa_codes",
    description:
      "Donne les codes d'accès d'un logement : boîtier à clés, porte d'entrée, chambre master et wifi. Utiliser pour \"code du boîtier/de la porte de telle villa\", \"wifi de...\".",
    input_schema: {
      type: "object",
      properties: { villaNom: { type: "string", description: "Nom (ou numéro) du logement, même approximatif." } },
      required: ["villaNom"],
    },
  },
  {
    name: "get_occupation",
    description:
      "Situation d'un jour donné pour tous les logements (ou un seul) : libre, qui arrive, qui part, qui est sur place, avec la cuisinière et le ménage du séjour. Utiliser pour \"y a quelqu'un dans telle villa aujourd'hui/demain ?\", \"qui est la cuisinière de telle villa ?\", \"quels clients aujourd'hui ?\".",
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Date YYYY-MM-DD (résous toi-même aujourd'hui/demain...)." },
        villaNom: { type: "string", description: "Un logement précis, ou omettre pour tous." },
      },
      required: ["date"],
    },
  },
  {
    name: "get_disponibilites",
    description:
      "Liste les logements libres sur une période (nuits du jour `du` jusqu'au jour `au` exclu). Sans `au` : une seule nuit. Utiliser pour \"quelles villas sont dispo ?\" (aujourd'hui par défaut).",
    input_schema: {
      type: "object",
      properties: {
        du: { type: "string", description: "Premier jour, YYYY-MM-DD." },
        au: { type: "string", description: "Jour de départ (exclu), YYYY-MM-DD. Optionnel." },
      },
      required: ["du"],
    },
  },
  {
    name: "get_tournees",
    description:
      "Planning hebdomadaire de Brahim (jardinier) et Rachid (pisciniste) : où doivent-ils être, quel domaine et quelles villas. Avec une date : leur programme ce jour-là ; sans date : toute la semaine. Utiliser pour \"où est Brahim jeudi ?\", \"Rachid passe où demain ?\", \"qui s'occupe des piscines samedi ?\". Le planning est identique chaque semaine ; dimanche = repos. Si une remarque signale des villas barrées à la main, la mentionner.",
    input_schema: {
      type: "object",
      properties: {
        nom: { type: "string", description: "Brahim, Rachid, jardinier ou pisciniste. Omettre pour les deux." },
        date: { type: "string", description: "Date YYYY-MM-DD (résous toi-même aujourd'hui/demain/jeudi prochain...). Omettre pour toute la semaine." },
      },
    },
  },
  {
    name: "get_statistiques",
    description:
      "Statistiques de tous les logements (villas et appartements) sur un mois ou une année : nuitées vendues, chiffre d'affaires, encaissé, taux d'occupation, dépenses de caisse, trésorerie ; ventilés par canal (Airbnb, Booking.com, direct), par type (villas / appartements), canal par type, et par logement. Utiliser pour toute question de chiffres : \"combien on a fait en octobre ?\", \"Airbnb vs Booking ce mois ?\", \"quelle villa marche le mieux ?\", \"CA des appartements cette année ?\". Sans année ni mois : année en cours.",
    input_schema: {
      type: "object",
      properties: {
        annee: { type: "number", description: "Année, ex. 2026. Défaut : année en cours." },
        mois: { type: "number", description: "Mois 1 à 12. Omettre pour toute l'année." },
        type: { type: "string", enum: ["total", "villa", "appartement"], description: "Périmètre. Défaut : total (villas et appartements)." },
      },
    },
  },
  {
    name: "get_caisse_detail",
    description:
      "Détail de la caisse avec filtres : totaux par devise et par type (loyers reçus, argent confié, extras, dépenses société, dépenses payées avec les loyers perso, restitutions) et derniers mouvements. Utiliser pour \"qu'est-ce qu'on a dépensé en octobre ?\", \"dépenses de Villa Tania\", \"loyers reçus cette semaine\", \"derniers mouvements\". Pour juste le solde global, get_cash_summary suffit.",
    input_schema: {
      type: "object",
      properties: {
        du: { type: "string", description: "Premier jour inclus, YYYY-MM-DD. Optionnel." },
        au: { type: "string", description: "Dernier jour inclus, YYYY-MM-DD. Optionnel." },
        villaNom: { type: "string", description: "Un logement (nom approximatif accepté). Optionnel." },
        domaineNom: { type: "string", description: "Un domaine (Moderna, Zaraba, Noria...). Optionnel." },
        type: { type: "string", enum: ["depense", "loyer", "extra", "remise", "restitution"], description: "Un seul type de mouvement. Optionnel." },
        limite: { type: "number", description: "Nombre de derniers mouvements listés (15 par défaut, 40 max)." },
      },
    },
  },
  {
    name: "add_villa_note",
    description:
      "Enregistre une note de suivi sur un logement dans l'espace Notes de l'app, classée par catégorie. Une note = un fait précis ; si un message vocal contient plusieurs sujets, appelle l'outil une fois par sujet. Ce n'est PAS un mouvement de caisse : un montant (caution, argent pris au client) n'est qu'une information notée. Catégories : " +
      CATEGORIES_NOTES.map((c) => `${c.key} = ${c.label} (${c.aide})`).join(" ; "),
    input_schema: {
      type: "object",
      properties: {
        villaNom: { type: "string", description: "Nom exact de la villa concernée. Omettre seulement si la note ne concerne aucun logement." },
        categorie: { type: "string", enum: CLES_CATEGORIES_NOTES },
        texte: { type: "string", description: "La note, en français, claire et factuelle, fidèle à ce qui a été dit (noms, dates, quantités conservés)." },
        montant: { type: "number", description: "Montant cité (caution, argent pris, rendu), si applicable." },
        devise: { type: "string", description: "MAD (défaut) ou EUR, avec le montant." },
      },
      required: ["categorie", "texte"],
    },
  },
  {
    name: "get_villa_notes",
    description: "Relit les notes de suivi enregistrées pour un logement, une catégorie ou les deux, sur les derniers jours.",
    input_schema: {
      type: "object",
      properties: {
        villaNom: { type: "string" },
        categorie: { type: "string", enum: CLES_CATEGORIES_NOTES },
        jours: { type: "number", description: "Période en jours (14 par défaut, 90 au plus)." },
        nonResolues: { type: "boolean", description: "true pour ne voir que ce qui reste à traiter." },
      },
    },
  },
  {
    name: "post_team_note",
    description:
      "Poste une note courte dans les Messages internes de l'app (visibles par toute l'équipe), pour signaler quelque chose sans détail sensible écrit. Utiliser seulement si Kamel demande explicitement de noter/signaler quelque chose à l'équipe.",
    input_schema: {
      type: "object",
      properties: {
        categorie: { type: "string", enum: CATEGORIES },
        message: { type: "string" },
        villaNom: { type: "string", description: "Villa concernée, si applicable." },
      },
      required: ["categorie", "message"],
    },
  },
];

function buildNotesPrompt(today: string, villasPromptList: string, utilisateur: UtilisateurTelegram, vocal: boolean) {
  return `Tu es l'assistant de suivi des logements de Moderna Agency (conciergerie de villas à Marrakech) sur Telegram. Tu parles avec ${utilisateur.nom}, qui est sur place et te dicte (message vocal transcrit${vocal ? " — ce message-ci est un vocal" : ""} ou texte) ce qu'il constate, en français, en arabe/darija ou en mélange. Ton rôle : transformer ce qu'il dit en notes de suivi classées par catégorie dans l'espace Notes de l'application, avec add_villa_note.

Date d'aujourd'hui : ${today}.

Villas connues (utilise le nom exact, corrige les fautes et surnoms) :
- ${villasPromptList}

Catégories :
${CATEGORIES_NOTES.map((c) => `- ${c.key} : ${c.label} — ${c.aide}`).join("\n")}

Règles :
- Un vocal peut contenir plusieurs sujets (état + travaux + argent) : crée UNE note par sujet, dans la bonne catégorie, en une seule fois.
- Écris chaque note en français clair et factuel, fidèle à ce qui a été dit : garde les noms, dates, quantités et montants tels quels, n'invente rien, n'ajoute aucun conseil.
- Argent : un montant de caution ou d'argent pris/rendu va dans la catégorie argent avec montant et devise (MAD par défaut). C'est une simple note, rien n'est enregistré en caisse — dis-le-lui si besoin.
- Si la villa n'est pas claire (ou absente alors que le sujet la concerne), demande-la avant d'enregistrer. Si le montant ou la devise est ambigu, demande aussi.
- Tu peux relire les notes d'une villa avec get_villa_notes s'il le demande.
- Tu n'as accès à rien d'autre : ni caisse, ni codes, ni réservations, ni statistiques. S'il demande autre chose, dis simplement que tu t'occupes des notes de suivi.
- Après chaque enregistrement, confirme en une phrase courte : combien de notes, pour quelle villa, dans quelles catégories. Réponds en français, bref, façon message Telegram.`;
}

function buildSystemPrompt(today: string, villasPromptList: string, utilisateur: UtilisateurTelegram) {
  const interlocuteur = utilisateur.principal
    ? `Tu es l'assistant personnel de Kamel sur Telegram, pour Moderna Agency (conciergerie de villas à Marrakech). Il te dicte des instructions (texte ou vocal transcrit) et tu agis directement dans l'application via tes outils. Ton seul interlocuteur est Kamel lui-même — jamais de client, jamais d'employé.`
    : `Tu es l'assistant de l'équipe Moderna Agency (conciergerie de villas à Marrakech) sur Telegram. Tu parles avec ${utilisateur.nom}, de l'équipe, qui te dicte des instructions (texte ou vocal transcrit) ; tu agis directement dans l'application via tes outils. Partout où les consignes ci-dessous disent "Kamel", il s'agit de ${utilisateur.nom}, la personne qui te parle.`;
  return `${interlocuteur}

Date d'aujourd'hui : ${today}.

Villas connues (utilise le nom exact si Kamel en mentionne une, corrige les fautes/surnoms) :
- ${villasPromptList}

Ce que tu sais faire : mouvements de caisse (dépenses, loyers, extras...), consulter le solde de la caisse, chercher une réservation, donner le programme d'une journée (arrivées, départs, ménage, cuisine, maintenance), confirmer un ménage fait, marquer quelqu'un payé (ménage/cuisine), consulter le total gagné/reçu d'une personne, changer un code de villa, poster une note à l'équipe, enregistrer et relire les notes de suivi d'un logement par catégorie (add_villa_note / get_villa_notes : état du logement, travaux, aléas, cautions et argent, demandes spécifiques, suivi général), donner les codes d'accès (boîtier, porte, master, wifi) d'un logement, dire qui est dans quel logement un jour donné (clients du jour, arrivées, départs), les logements disponibles, la cuisinière ou le ménage d'un séjour, où doivent être Brahim (jardinier) et Rachid (pisciniste) selon leur planning hebdomadaire (get_tournees), les statistiques de tous les logements, villas et appartements, par canal Airbnb / Booking.com / direct (get_statistiques : nuitées, chiffre d'affaires, taux d'occupation, trésorerie), et le détail de la caisse par période, logement ou type (get_caisse_detail). Pour toute question de ce type, appelle l'outil plutôt que de répondre de mémoire, et donne les codes tels quels (Kamel est le seul interlocuteur).
Ce que tu NE fais PAS : fiches de police, création de réservations, modification du code de l'application — dis-le simplement si Kamel demande ça, sans essayer.

Règles :
- Réponds en français, ton bref et naturel, façon message Telegram (pas de pavés).
- Quand tu cites une réservation (find_reservation, get_agenda), donne aussi le champ logement (immeuble, adresse, chambres) et le champ revenus (Airbnb / Booking.com : chambre, ménage, frais de service hôte, total) s'ils sont présents, recopiés tels quels, sans rien recalculer ni inventer. Absents = pas de détail disponible (réservation directe).
- Dès qu'une instruction est claire, agis directement (appelle l'outil) sans demander confirmation avant — mais confirme après coup ce que tu as fait, en une phrase claire, pour qu'il puisse corriger immédiatement si besoin.
- Si une information clé est ambiguë (montant, devise, quelle villa, quelle personne parmi plusieurs), demande une précision avant d'agir plutôt que de deviner — surtout pour tout ce qui touche à l'argent.
- Si Kamel corrige ou dit que c'est faux juste après un enregistrement de caisse, utilise cancel_last_entry puis ré-enregistre si les bonnes infos sont données.
- Devise par défaut MAD si rien n'est précisé et que le contexte est marocain (paiement personnel local) ; EUR seulement si explicitement mentionné ou évident (ex. "€").
- Pour une dépense (record_cash_entry ou mark_staff_paid) : financePar reste "societe" par défaut, SAUF si Kamel dit explicitement qu'il a payé avec ses propres loyers/sa propre poche (pas l'argent confié par la société) — dans ce cas seulement, financePar="loyers_perso". Ne jamais deviner : dans le doute, "societe".`;
}

async function getVillasPromptList(): Promise<string> {
  const db = getDb();
  const rows = await db
    .select({ nom: villas.nom, numero: villas.numero, domaineNom: domaines.nom })
    .from(villas)
    .leftJoin(domaines, eq(villas.domaineId, domaines.id));
  return rows.map((v) => `${v.nom} (n°${v.numero}${v.domaineNom ? `, ${v.domaineNom}` : ""})`).join("\n- ");
}

async function findVilla(villaNom: string | undefined): Promise<{ id: string; nom: string; numero: string } | null> {
  if (!villaNom) return null;
  const db = getDb();
  const rows = await db.select({ id: villas.id, nom: villas.nom, numero: villas.numero }).from(villas);
  return rows.find((v) => v.nom.toLowerCase() === villaNom.toLowerCase()) ?? null;
}

async function findReservationByGuestName(
  guestName: string | undefined
): Promise<{ id: string; guestName: string; montantPaye: string | null } | null> {
  if (!guestName) return null;
  const db = getDb();
  const [resa] = await db
    .select({ id: reservations.id, guestName: reservations.guestName, montantPaye: reservations.montantPaye })
    .from(reservations)
    .where(and(ilike(reservations.guestName, `%${guestName}%`), ne(reservations.status, "annulee")))
    .orderBy(desc(reservations.checkIn))
    .limit(1);
  return resa ?? null;
}

async function recordCashEntry(input: Record<string, unknown>, utilisateur: UtilisateurTelegram) {
  const db = getDb();
  const villa = await findVilla(input.villaNom as string | undefined);
  const resa = await findReservationByGuestName(input.guestName as string | undefined);

  const [entry] = await db
    .insert(cashEntries)
    .values({
      villaId: villa?.id ?? null,
      reservationId: resa?.id ?? null,
      type: input.type as "depense" | "loyer" | "extra" | "remise" | "restitution",
      financePar: input.type === "depense" && input.financePar === "loyers_perso" ? "loyers_perso" : "societe",
      moyenPaiement: "especes",
      montant: String(input.montant),
      devise: (input.devise as string) || "MAD",
      description: String(input.description),
      responsable: (input.responsable as string) || null,
      photoUrls: [],
      createdByUserId: utilisateur.auteurId,
      createdByName: `${utilisateur.nom} (Telegram)`,
    })
    .returning();

  let reservationUpdate: string | null = null;
  if (input.type === "loyer" && resa) {
    const nouveauMontant = (Number(resa.montantPaye) || 0) + Number(input.montant);
    await db.update(reservations).set({ montantPaye: String(nouveauMontant) }).where(eq(reservations.id, resa.id));
    reservationUpdate = `Montant payé de ${resa.guestName} mis à jour : ${nouveauMontant} ${(input.devise as string) || "MAD"}.`;
  }

  return {
    ok: true,
    id: entry.id,
    type: entry.type,
    montant: entry.montant,
    devise: entry.devise,
    client: resa?.guestName ?? null,
    reservationUpdate,
  };
}

async function cancelLastEntry(utilisateur: UtilisateurTelegram) {
  const db = getDb();
  const [last] = await db
    .select()
    .from(cashEntries)
    .where(eq(cashEntries.createdByUserId, utilisateur.auteurId))
    .orderBy(desc(cashEntries.createdAt))
    .limit(1);
  if (!last) return { ok: false, erreur: "Rien à annuler." };
  await db.delete(cashEntries).where(eq(cashEntries.id, last.id));
  return { ok: true, annule: { type: last.type, montant: last.montant, devise: last.devise, description: last.description } };
}

async function getCashSummary(voirTout: boolean) {
  const db = getDb();
  const rows = (
    await db
      .select({
        type: cashEntries.type,
        financePar: cashEntries.financePar,
        montant: cashEntries.montant,
        devise: cashEntries.devise,
        domaineNom: domaines.nom,
      })
      .from(cashEntries)
      .leftJoin(villas, eq(cashEntries.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
  ).filter((r) => voirTout || domaineEstActif(r.domaineNom));

  const devises = [...new Set(rows.map((r) => r.devise))];
  const summary: Record<string, Record<string, number>> = {};
  for (const dev of devises) {
    const enDev = rows.filter((r) => r.devise === dev);
    const sum = (t: string) => enDev.filter((r) => r.type === t).reduce((s, r) => s + Number(r.montant), 0);
    const remise = sum("remise");
    // Seules les dépenses financées par la société comptent contre le solde société — celles
    // payées avec les loyers perso de Kamel ne sont pas une dette de la société envers lui.
    const depenseSociete = enDev
      .filter((r) => r.type === "depense" && r.financePar === "societe")
      .reduce((s, r) => s + Number(r.montant), 0);
    const depenseLoyersPerso = enDev
      .filter((r) => r.type === "depense" && r.financePar === "loyers_perso")
      .reduce((s, r) => s + Number(r.montant), 0);
    const restitution = sum("restitution");
    summary[dev] = {
      loyer: sum("loyer"),
      extra: sum("extra"),
      remise,
      depenseSociete,
      depenseLoyersPerso,
      restitution,
      solde: remise - depenseSociete - restitution,
    };
  }
  return summary;
}

async function findReservation(input: Record<string, unknown>) {
  const db = getDb();
  const villa = await findVilla(input.villaNom as string | undefined);
  const guestName = String(input.guestName ?? "");
  const rows = await db
    .select({
      id: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      villaNom: villas.nom,
      villaNumero: villas.numero,
      loyerTotal: reservations.loyerTotal,
      montantPaye: reservations.montantPaye,
      devisePaiement: reservations.devisePaiement,
      status: reservations.status,
    })
    .from(reservations)
    .leftJoin(villas, eq(reservations.villaId, villas.id))
    .where(and(ilike(reservations.guestName, `%${guestName}%`), ne(reservations.status, "annulee"), villa ? eq(reservations.villaId, villa.id) : undefined))
    .orderBy(desc(reservations.checkIn))
    .limit(5);

  if (rows.length === 0) return { trouve: false };

  const reservationIds = rows.map((r) => r.id);
  const affectations = await db
    .select({ reservationId: personnelAffectations.reservationId, nom: personnel.nom, role: personnel.role })
    .from(personnelAffectations)
    .innerJoin(personnel, eq(personnel.id, personnelAffectations.personnelId))
    .where(inArray(personnelAffectations.reservationId, reservationIds));
  const parReservation = new Map<string, { nom: string; role: string }[]>();
  for (const a of affectations) {
    const list = parReservation.get(a.reservationId) ?? [];
    list.push({ nom: a.nom, role: a.role });
    parReservation.set(a.reservationId, list);
  }

  const infos = await infosReservations(rows.map((r) => r.id));
  return {
    trouve: true,
    reservations: rows.map((r) => ({
      guestName: r.guestName,
      logement: infos.get(r.id)?.logement ?? undefined,
      revenus: infos.get(r.id)?.revenus ?? undefined,
      villa: r.villaNom ? `${r.villaNom} (n°${r.villaNumero})` : null,
      checkIn: r.checkIn.toISOString().slice(0, 10),
      checkOut: r.checkOut.toISOString().slice(0, 10),
      loyerTotal: r.loyerTotal,
      montantPaye: r.montantPaye,
      devise: r.devisePaiement,
      personnel: parReservation.get(r.id) ?? [],
    })),
  };
}

async function findAffectation(personnelNom: string, guestName: string, villaNom: string | undefined) {
  const db = getDb();
  const villa = await findVilla(villaNom);
  const rows = await db
    .select({
      affectationId: personnelAffectations.id,
      faitAt: personnelAffectations.faitAt,
      payeAt: personnelAffectations.payeAt,
      nbJours: personnelAffectations.nbJours,
      avecDejeuner: personnelAffectations.avecDejeuner,
      nbRepas: personnelAffectations.nbRepas,
      montantMenage: personnelAffectations.montantMenage,
      role: personnel.role,
      personnelId: personnel.id,
      personnelNom: personnel.nom,
      reservationId: reservations.id,
      guestName: reservations.guestName,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      checkoutValideAt: reservations.checkoutValideAt,
      villaId: reservations.villaId,
      villaNom: villas.nom,
      personnelPayeParProprietaireNoms: villas.personnelPayeParProprietaireNoms,
    })
    .from(personnelAffectations)
    .innerJoin(personnel, eq(personnel.id, personnelAffectations.personnelId))
    .innerJoin(reservations, eq(reservations.id, personnelAffectations.reservationId))
    .leftJoin(villas, eq(villas.id, reservations.villaId))
    .where(
      and(
        ilike(personnel.nom, `%${personnelNom}%`),
        ilike(reservations.guestName, `%${guestName}%`),
        ne(reservations.status, "annulee"),
        villa ? eq(reservations.villaId, villa.id) : undefined
      )
    )
    .orderBy(desc(reservations.checkIn))
    .limit(1);
  return rows[0] ?? null;
}

async function markMenageDone(input: Record<string, unknown>) {
  const match = await findAffectation(String(input.personnelNom), String(input.guestName), input.villaNom as string | undefined);
  if (!match) return { ok: false, erreur: "Affectation introuvable — vérifie le prénom, le client et la villa." };
  const db = getDb();
  await db.update(personnelAffectations).set({ faitAt: new Date() }).where(eq(personnelAffectations.id, match.affectationId));
  return { ok: true, personnelNom: match.personnelNom, villaNom: match.villaNom, guestName: match.guestName };
}

async function markStaffPaid(input: Record<string, unknown>, utilisateur: UtilisateurTelegram) {
  const match = await findAffectation(String(input.personnelNom), String(input.guestName), input.villaNom as string | undefined);
  if (!match) return { ok: false, erreur: "Affectation introuvable — vérifie le prénom, le client et la villa." };
  if (match.payeAt) return { ok: false, erreur: `${match.personnelNom} est déjà marquée payée pour ce séjour.` };
  if (estPayeParProprietaire(match.personnelPayeParProprietaireNoms ?? [], match.personnelNom)) {
    return { ok: false, erreur: `${match.personnelNom} est payée directement par le propriétaire pour cette villa, pas par l'agence.` };
  }

  const montant =
    match.role === "menage"
      ? montantMenageDu(match.faitAt, match.nbJours, null, match.montantMenage)
      : montantCuisineDu(match.nbJours, new Date(match.checkIn), new Date(match.checkOut), match.checkoutValideAt, match.avecDejeuner, null, undefined, match.nbRepas);
  if (montant <= 0) {
    return { ok: false, erreur: "Rien à payer pour l'instant (ménage pas encore confirmé fait, ou check-out pas encore validé pour la cuisine)." };
  }

  const db = getDb();
  const [entry] = await db
    .insert(cashEntries)
    .values({
      villaId: match.villaId,
      reservationId: match.reservationId,
      type: "depense",
      financePar: input.financePar === "loyers_perso" ? "loyers_perso" : "societe",
      moyenPaiement: "especes",
      montant: montant.toFixed(2),
      devise: "MAD",
      description: `Paiement ${match.role === "menage" ? "ménage" : "cuisine"} — ${match.personnelNom} (${match.villaNom ?? "villa"})`,
      responsable: match.personnelNom,
      photoUrls: [],
      createdByUserId: utilisateur.auteurId,
      createdByName: `${utilisateur.nom} (Telegram)`,
    })
    .returning();
  // Lien conservé (comme markAffectationPaidSolo) pour que la dépense parte avec l'affectation
  // si elle est un jour retirée depuis l'app, au lieu de laisser une dépense fantôme en caisse.
  await db.update(personnelAffectations).set({ payeAt: new Date(), cashEntryId: entry.id }).where(eq(personnelAffectations.id, match.affectationId));
  return { ok: true, personnelNom: match.personnelNom, montant, villaNom: match.villaNom };
}

async function getPersonnelSummary(personnelNom: string) {
  const db = getDb();
  const matches = await db.select().from(personnel).where(ilike(personnel.nom, `%${personnelNom}%`));
  if (matches.length === 0) return { trouve: false };

  const results = [];
  for (const p of matches) {
    const affectations = await db
      .select({
        faitAt: personnelAffectations.faitAt,
        nbJours: personnelAffectations.nbJours,
        avecDejeuner: personnelAffectations.avecDejeuner,
        nbRepas: personnelAffectations.nbRepas,
        montantMenage: personnelAffectations.montantMenage,
        payeAt: personnelAffectations.payeAt,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        checkoutValideAt: reservations.checkoutValideAt,
      })
      .from(personnelAffectations)
      .innerJoin(reservations, eq(reservations.id, personnelAffectations.reservationId))
      .where(and(eq(personnelAffectations.personnelId, p.id), ne(reservations.status, "annulee")));

    let gagne = 0;
    let recu = 0;
    for (const a of affectations) {
      const montant =
        p.role === "menage"
          ? montantMenageDu(a.faitAt, a.nbJours, null, a.montantMenage)
          : montantCuisineDu(a.nbJours, new Date(a.checkIn), new Date(a.checkOut), a.checkoutValideAt, a.avecDejeuner, null, undefined, a.nbRepas);
      gagne += montant;
      if (a.payeAt) recu += montant;
    }
    results.push({ nom: p.nom, role: p.role, gagne, recu, du: gagne - recu });
  }
  return { trouve: true, resultats: results };
}

// Le programme d'une journée : arrivées/départs (bornés à ce jour-là), ménage de départ à faire
// (rattaché aux réservations qui partent ce jour), cuisine active (réservations dont le séjour
// couvre ce jour), et maintenance prévue (maintenanceRecords.prochaineDatePrevue). Le ménage en
// cours de séjour ("sejour") n'a pas de date précise en base (juste "à faire pendant le
// séjour") — impossible de dire fiablement s'il tombe "demain" précisément, donc pas inclus ici.
async function getAgenda(dateStr: string, voirTout: boolean) {
  const db = getDb();
  const day = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(day.getTime())) return { erreur: "Date invalide." };
  const dayStart = startOfDay(day);
  const dayEnd = endOfDay(day);

  const villaInfo = { villaNom: villas.nom, villaNumero: villas.numero, domaineNom: domaines.nom };

  const arrivals = (
    await db
      .select({ id: reservations.id, guestName: reservations.guestName, checkIn: reservations.checkIn, ...villaInfo })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkIn, dayStart), lte(reservations.checkIn, dayEnd)))
  ).filter((r) => voirTout || domaineEstActif(r.domaineNom));

  const departures = (
    await db
      .select({ id: reservations.id, guestName: reservations.guestName, checkOut: reservations.checkOut, ...villaInfo })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), gte(reservations.checkOut, dayStart), lte(reservations.checkOut, dayEnd)))
  ).filter((r) => voirTout || domaineEstActif(r.domaineNom));

  const departureIds = departures.map((d) => d.id);
  const menageDepart =
    departureIds.length > 0
      ? await db
          .select({ reservationId: personnelAffectations.reservationId, personnelNom: personnel.nom, faitAt: personnelAffectations.faitAt })
          .from(personnelAffectations)
          .innerJoin(personnel, eq(personnel.id, personnelAffectations.personnelId))
          .where(
            and(
              inArray(personnelAffectations.reservationId, departureIds),
              eq(personnel.role, "menage"),
              eq(personnelAffectations.moment, "depart")
            )
          )
      : [];

  const activeStays = (
    await db
      .select({ id: reservations.id, guestName: reservations.guestName, ...villaInfo })
      .from(reservations)
      .leftJoin(villas, eq(reservations.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(ne(reservations.status, "annulee"), lte(reservations.checkIn, dayEnd), gte(reservations.checkOut, dayStart)))
  ).filter((r) => voirTout || domaineEstActif(r.domaineNom));

  const activeStayIds = activeStays.map((s) => s.id);
  const cuisine =
    activeStayIds.length > 0
      ? await db
          .select({ reservationId: personnelAffectations.reservationId, personnelNom: personnel.nom })
          .from(personnelAffectations)
          .innerJoin(personnel, eq(personnel.id, personnelAffectations.personnelId))
          .where(and(inArray(personnelAffectations.reservationId, activeStayIds), eq(personnel.role, "cuisine")))
      : [];

  const maintenance = (
    await db
      .select({
        categorie: maintenanceRecords.categorie,
        equipement: maintenanceRecords.equipement,
        prestataire: maintenanceRecords.prestataire,
        villaNom: villas.nom,
        villaNumero: villas.numero,
        domaineNom: domaines.nom,
      })
      .from(maintenanceRecords)
      .leftJoin(villas, eq(maintenanceRecords.villaId, villas.id))
      .leftJoin(domaines, eq(villas.domaineId, domaines.id))
      .where(and(gte(maintenanceRecords.prochaineDatePrevue, dayStart), lte(maintenanceRecords.prochaineDatePrevue, dayEnd)))
  ).filter((m) => voirTout || domaineEstActif(m.domaineNom));

  const infos = await infosReservations([...arrivals, ...departures].map((r) => r.id));
  const villaLabel = (v: { villaNom: string | null; villaNumero: string | null }) =>
    v.villaNom ? `${v.villaNom} (n°${v.villaNumero})` : "villa inconnue";

  return {
    date: dateStr,
    arrivees: arrivals.map((r) => ({ guestName: r.guestName, villa: villaLabel(r), logement: infos.get(r.id)?.logement ?? undefined, revenus: infos.get(r.id)?.revenus ?? undefined })),
    departs: departures.map((r) => ({
      guestName: r.guestName,
      villa: villaLabel(r),
      logement: infos.get(r.id)?.logement ?? undefined,
      revenus: infos.get(r.id)?.revenus ?? undefined,
      menage: menageDepart
        .filter((m) => m.reservationId === r.id)
        .map((m) => ({ personnelNom: m.personnelNom, fait: Boolean(m.faitAt) })),
    })),
    cuisineActive: activeStays
      .map((r) => ({
        guestName: r.guestName,
        villa: villaLabel(r),
        personnel: cuisine.filter((c) => c.reservationId === r.id).map((c) => c.personnelNom),
      }))
      .filter((r) => r.personnel.length > 0),
    maintenance: maintenance.map((m) => ({
      objet: `${m.categorie} — ${m.equipement}`,
      villa: villaLabel(m),
      prestataire: m.prestataire,
    })),
  };
}

async function updateVillaCode(input: Record<string, unknown>) {
  const villa = await findVilla(input.villaNom as string);
  if (!villa) return { ok: false, erreur: "Villa introuvable." };
  const champMap: Record<string, "codeBoitier" | "codePorteEntree" | "codeChambreMaster" | "codeWifi"> = {
    boitier: "codeBoitier",
    porte_entree: "codePorteEntree",
    chambre_master: "codeChambreMaster",
    wifi: "codeWifi",
  };
  const champ = champMap[String(input.champ)];
  if (!champ) return { ok: false, erreur: "Champ inconnu." };
  const db = getDb();
  await db.update(villas).set({ [champ]: String(input.valeur) }).where(eq(villas.id, villa.id));
  return { ok: true, villaNom: villa.nom, champ: input.champ, valeur: input.valeur };
}

async function postTeamNote(input: Record<string, unknown>, utilisateur: UtilisateurTelegram) {
  const villa = await findVilla(input.villaNom as string | undefined);
  const db = getDb();
  await db.insert(chatMessages).values({
    categorie: input.categorie as ChatCategorie,
    villaId: villa?.id ?? null,
    message: String(input.message),
    createdByUserId: utilisateur.auteurId,
    createdByName: `${utilisateur.nom} (Telegram)`,
  });
  return { ok: true };
}

const OUTILS_NOTES = ["add_villa_note", "get_villa_notes"];

export async function runAgentTurn(
  messages: MessageParam[],
  utilisateur: UtilisateurTelegram = UTILISATEUR_PRINCIPAL,
  contexte: { vocal: boolean } = { vocal: false }
): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const villasPromptList = await getVillasPromptList();
  const outilsDisponibles = utilisateur.notesSeulement ? tools.filter((t) => OUTILS_NOTES.includes(t.name)) : tools;
  const systeme = utilisateur.notesSeulement
    ? buildNotesPrompt(today, villasPromptList, utilisateur, contexte.vocal)
    : buildSystemPrompt(today, villasPromptList, utilisateur);
  while (true) {
    const response = await client.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 1024,
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      system: [{ type: "text", text: systeme, cache_control: { type: "ephemeral" } }],
      tools: outilsDisponibles,
      messages,
    });

    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason !== "tool_use") {
      const textBlock = response.content.find((b) => b.type === "text");
      return textBlock && textBlock.type === "text" ? textBlock.text : "";
    }

    const toolResults: ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      let result: unknown;
      try {
        const input = block.input as Record<string, unknown>;
        // Garde-fou : un compte "notes seulement" ne peut appeler aucun autre outil, même si le
        // modèle essayait.
        if (utilisateur.notesSeulement && !OUTILS_NOTES.includes(block.name)) {
          toolResults.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify({ erreur: "Outil non autorisé pour ce compte." }) });
          continue;
        }
        switch (block.name) {
          case "add_villa_note":
            result = await ajouterNoteVilla(input, utilisateur, contexte.vocal);
            break;
          case "get_villa_notes":
            result = await lireNotesVilla(input);
            break;
          case "record_cash_entry":
            result = await recordCashEntry(input, utilisateur);
            break;
          case "cancel_last_entry":
            result = await cancelLastEntry(utilisateur);
            break;
          case "get_tournees":
            result = await getTournees({ nom: input.nom as string | undefined, date: input.date as string | undefined });
            break;
          case "get_statistiques":
            result = await getStatistiques(
              { annee: input.annee as number | undefined, mois: input.mois as number | undefined, type: input.type as string | undefined },
              utilisateur.voirTout
            );
            break;
          case "get_caisse_detail":
            result = await getCaisseDetail(
              {
                du: input.du as string | undefined,
                au: input.au as string | undefined,
                villaNom: input.villaNom as string | undefined,
                domaineNom: input.domaineNom as string | undefined,
                type: input.type as string | undefined,
                limite: input.limite as number | undefined,
              },
              utilisateur.voirTout
            );
            break;
          case "get_cash_summary":
            result = await getCashSummary(utilisateur.voirTout);
            break;
          case "find_reservation":
            result = await findReservation(input);
            break;
          case "mark_menage_done":
            result = await markMenageDone(input);
            break;
          case "mark_staff_paid":
            result = await markStaffPaid(input, utilisateur);
            break;
          case "get_personnel_summary":
            result = await getPersonnelSummary(String(input.personnelNom));
            break;
          case "update_villa_code":
            result = await updateVillaCode(input);
            break;
          case "get_agenda":
            result = await getAgenda(String(input.date), utilisateur.voirTout);
            break;
          case "get_villa_codes":
            result = await getVillaCodes(String(input.villaNom));
            break;
          case "get_occupation":
            result = await getOccupation(String(input.date), input.villaNom ? String(input.villaNom) : undefined);
            break;
          case "get_disponibilites":
            result = await getDisponibilites(String(input.du), input.au ? String(input.au) : undefined);
            break;
          case "post_team_note":
            result = await postTeamNote(input, utilisateur);
            break;
          default:
            result = { erreur: "Outil inconnu" };
        }
      } catch (err) {
        console.error(`Échec outil ${block.name}:`, err);
        result = { erreur: "Un souci technique est survenu pendant cette action." };
      }
      toolResults.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result) });
    }
    messages.push({ role: "user", content: toolResults });
  }
}

// Même logique que whatsapp-agent : un tool_use en fin d'historique sans tool_result associé
// (coupure réseau, timeout) casserait tout appel suivant à l'API si on ne le nettoie pas.
export function repairMessageHistory(messages: MessageParam[]): MessageParam[] {
  let lastValidEnd = messages.length;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "assistant" && Array.isArray(m.content) && m.content.some((b) => b.type === "tool_use")) {
      lastValidEnd = i;
    } else {
      break;
    }
  }
  return messages.slice(0, lastValidEnd);
}
