// Résumé « au premier coup d'œil » de ce que les voyageurs ont fait dans leur espace, pour le bloc
// « Espace voyageur » du tableau de bord (Kamel, 2026-12-18 : « ça prend trop de place », « clair,
// uniforme, pas que ça déborde », « toujours dans le minimalisme », « si les clients choisissent la
// cuisinière qu'on puisse avoir les infos directement »).
//
// Avant : une phrase complète par évènement (« Piscine chauffée : intéressé — Le voyageur a répondu
// oui à la proposition (il choisit ensuite les jours dans Extras). · 18 déc. 2026 à 16:12 »), donc
// 3 à 5 longues lignes par voyageur. Ici chaque évènement devient un repère court (icône + deux ou
// trois mots) et les doublons se fondent (« Souhaite une réduction » + « Code promo remis » = un
// seul repère « −10 % »). Fonctions pures, testées dans nouveautes-voyageur-resume.test.ts.

export type EvenementVoyageur = {
  type: string;
  cle: string | null;
  titre: string;
  detail: string | null;
  createdAt: string; // ISO
};

export type IconeRepere = "piscine" | "transfert" | "bagages" | "cuisine" | "promo" | "whatsapp" | "fiche" | "horaires" | "paiement" | "service";

// - oui : le voyageur veut quelque chose (à traiter) ; - non : il a décliné ; - info : pour mémoire.
export type TonRepere = "oui" | "non" | "info";

export type Repere = {
  id: string;
  icone: IconeRepere;
  texte: string;
  ton: TonRepere;
  // Phrase complète d'origine, gardée pour l'infobulle et les lecteurs d'écran.
  titreComplet: string;
  // Numéro WhatsApp à ouvrir d'un toucher (repère « coordonnées » seulement).
  whatsapp?: string;
};

const PROPOSITIONS_COURTES: Record<string, { texte: string; icone: IconeRepere }> = {
  "transfert-aeroport": { texte: "Transfert", icone: "transfert" },
  "bagages-arrivee": { texte: "Bagages", icone: "bagages" },
  "piscine-chauffee": { texte: "Piscine chauffée", icone: "piscine" },
  cuisiniere: { texte: "Cuisinière", icone: "cuisine" },
};

const ORDRE_TON: Record<TonRepere, number> = { oui: 0, info: 1, non: 2 };

function phrase(e: EvenementVoyageur): string {
  return e.detail ? `${e.titre} — ${e.detail}` : e.titre;
}

// Une demande de service qui parle de la cuisinière : son détail est affiché à part, complet
// (jours, heures, menu), à partir des vraies lignes de la commande.
export function concerneCuisiniere(e: EvenementVoyageur): boolean {
  return e.type === "service" && /cuisini[èe]re/i.test(`${e.titre} ${e.detail ?? ""}`);
}

function repereDe(e: EvenementVoyageur, i: number): Repere | null {
  const base = { id: `${e.type}-${e.cle ?? i}`, titreComplet: phrase(e) };
  switch (e.type) {
    case "proposition": {
      const cle = (e.cle ?? "").replace(/^proposition-/, "");
      const p = PROPOSITIONS_COURTES[cle] ?? { texte: e.titre.replace(/\s*:\s*(intéressé|refusé)$/i, ""), icone: "service" as const };
      return { ...base, icone: p.icone, texte: p.texte, ton: /refus/i.test(e.titre) ? "non" : "oui" };
    }
    case "coordonnees": {
      const numero = e.detail?.match(/WhatsApp\s+(@?[+\d][\w .+-]*?)(?:,|$)/)?.[1]?.trim();
      return { ...base, icone: "whatsapp", texte: numero ?? "Coordonnées", ton: "info", whatsapp: numero };
    }
    case "fiche_police": {
      const m = e.detail?.match(/(\d+)(?:\s*\/\s*(\d+))?/);
      const fini = /termin/i.test(e.titre);
      const compte = m ? (m[2] ? `${m[1]}/${m[2]}` : m[1]) : "";
      return { ...base, icone: "fiche", texte: fini ? "Fiche police terminée" : `Fiche police ${compte}`.trim(), ton: fini ? "oui" : "info" };
    }
    case "horaires":
      return { ...base, icone: "horaires", texte: (e.detail ?? e.titre).replace(/,\s*/, " · "), ton: "info" };
    case "paiement": {
      const montant = e.detail?.match(/\(([^)]+)\)/)?.[1];
      return { ...base, icone: "paiement", texte: montant ? `Payé en ligne · ${montant}` : "Extras payés en ligne", ton: "oui" };
    }
    case "service": {
      if (/annul/i.test(e.titre)) return { ...base, icone: "service", texte: `Annulé : ${e.detail ?? "une demande"}`, ton: "non" };
      if (/modifi/i.test(e.titre)) return { ...base, icone: "service", texte: `Modifié : ${e.detail ?? "une demande"}`, ton: "oui" };
      const texte = e.detail ?? e.titre;
      // Piscine chauffée : toujours tout le séjour (Kamel, 2026-12-19), donc ni jours ni personnes.
      // Couvre aussi les anciens évènements (« Piscine chauffée : 6 jours (19/12, …), 3 pers. »).
      if (/^piscine chauff[ée]e\s*:/i.test(texte)) return { ...base, icone: "piscine", texte: "Piscine chauffée · tout le séjour", ton: "oui" };
      return { ...base, icone: "service", texte, ton: "oui" };
    }
    default:
      return { ...base, icone: "service", texte: e.titre, ton: "info" };
  }
}

// Réduction : « Souhaite une réduction — Mon prochain séjour » et « Code promo -10 % remis — SH10-… »
// racontent la même chose ; un seul repère « −10 % · prochain séjour ». « Pas de réduction
// demandée » n'apprend rien à l'équipe : pas de repère.
function repereReduction(evts: EvenementVoyageur[]): Repere | null {
  const code = evts.find((e) => e.type === "avantage" && e.cle === "code-promo");
  const souhait = evts.find((e) => e.type === "avantage" && e.cle !== "code-promo");
  const veut = souhait && !/^pas de/i.test(souhait.titre);
  if (!code && !veut) return null;
  const pour = (souhait?.detail ?? "").split(" — ")[0].trim();
  const usage = /s[ée]jour|stay/i.test(pour) ? "prochain séjour" : /service/i.test(pour) ? "un service" : "";
  const pourcent = code?.titre.match(/-\s?(\d+)\s?%/)?.[1];
  const texte = pourcent ? `−${pourcent} %${usage ? ` · ${usage}` : ""}` : `Réduction demandée${usage ? ` · ${usage}` : ""}`;
  const titreComplet = [souhait && veut ? phrase(souhait) : null, code ? phrase(code) : null].filter(Boolean).join(" · ");
  return { id: "reduction", icone: "promo", texte, ton: "info", titreComplet };
}

// Les repères d'un voyageur, les « oui » d'abord, les refus à la fin. `sansCuisine` retire les
// demandes de cuisinière quand le bloc détaillé de la commande est affiché à leur place.
export function reperesDuVoyageur(evts: EvenementVoyageur[], options: { sansCuisine?: boolean } = {}): Repere[] {
  const reperes: Repere[] = [];
  evts.forEach((e, i) => {
    if (e.type === "avantage") return;
    if (options.sansCuisine && concerneCuisiniere(e)) return;
    // « Cuisinière : intéressé » devient inutile dès que la commande elle-même est affichée.
    if (options.sansCuisine && e.type === "proposition" && e.cle === "proposition-cuisiniere" && !/refus/i.test(e.titre)) return;
    const r = repereDe(e, i);
    if (r) reperes.push(r);
  });
  const reduction = repereReduction(evts);
  if (reduction) reperes.push(reduction);
  // « Piscine chauffée » (réponse à la proposition) et la demande elle-même disent la même chose :
  // un seul repère, celui de la demande.
  const piscineDemandee = reperes.some((r) => r.icone === "piscine" && r.id.startsWith("service-"));
  if (piscineDemandee) {
    for (let i = reperes.length - 1; i >= 0; i--) if (reperes[i].icone === "piscine" && reperes[i].id.startsWith("proposition-") && reperes[i].ton === "oui") reperes.splice(i, 1);
  }
  return reperes.map((r, i) => ({ r, i })).sort((a, b) => ORDRE_TON[a.r.ton] - ORDRE_TON[b.r.ton] || a.i - b.i).map((x) => x.r);
}

// ---------------------------------------------------------------------------------------------
// Commande de la cuisinière : une ligne par repas et par jour en base (demandes_services), la
// composition dans la note (« Courses : … | Petit-déjeuner : … | Boissons : … | Précision : … »,
// voir carte-cuisiniere.tsx). Regroupée ici en deux lignes au plus : petit-déjeuner et déjeuner.

export type LigneCuisine = { serviceKey: string; jour: string; heure: string; nbPersonnes: number; note: string | null; statut: string };

export type RepasCuisine = {
  repas: "petit-dejeuner" | "dejeuner";
  jours: string; // « 20 → 26/12 » ou « 20/12, 22/12 »
  nbJours: number;
  heure: string | null; // « 9h00 », null si flexible
  // Même composition tous les jours : une seule phrase. Sinon le plat de chaque jour.
  menu: string | null;
  menuParJour: { jour: string; menu: string }[];
  // Accompagnements du déjeuner (les mêmes chaque jour), sortis du plat pour ne pas les répéter.
  accompagnements: string | null;
};

export type CommandeCuisine = {
  nbPersonnes: number;
  courses: "voyageurs" | "coursier" | null;
  repas: RepasCuisine[];
  boissons: string | null;
  precision: string | null;
  aConfirmer: boolean;
};

function jj(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

function lendemain(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// « 20 → 26/12 » pour des jours qui se suivent, la liste sinon.
export function plageDeJours(joursIso: string[]): string {
  const jours = [...new Set(joursIso)].sort();
  if (jours.length === 0) return "";
  if (jours.length === 1) return jj(jours[0]);
  const consecutifs = jours.every((j, i) => i === 0 || lendemain(jours[i - 1]) === j);
  if (!consecutifs) return jours.map(jj).join(", ");
  const [debut, fin] = [jours[0], jours[jours.length - 1]];
  return debut.slice(5, 7) === fin.slice(5, 7) ? `${debut.slice(8, 10)} → ${jj(fin)}` : `${jj(debut)} → ${jj(fin)}`;
}

function heureCourte(heure: string): string | null {
  return /^\d{2}:\d{2}$/.test(heure) ? heure.replace(":", "h").replace(/^0/, "") : null;
}

// Découpe la note en ses rubriques ; un « | » tapé par le voyageur dans sa précision reste dedans.
export function rubriquesNote(note: string | null): Record<string, string> {
  const rubriques: Record<string, string> = {};
  let derniere: string | null = null;
  for (const morceau of (note ?? "").split(" | ")) {
    const m = morceau.match(/^(Courses|Petit-déjeuner|Déjeuner|Boissons|Précision)\s*:\s*([\s\S]*)$/);
    if (m) {
      derniere = m[1];
      rubriques[derniere] = m[2].trim();
    } else if (derniere) {
      rubriques[derniere] += ` | ${morceau}`;
    }
  }
  return rubriques;
}

export function resumerCommandeCuisine(lignes: LigneCuisine[]): CommandeCuisine | null {
  const actives = lignes.filter((l) => l.serviceKey.startsWith("cuisiniere") && l.statut !== "refusee");
  if (actives.length === 0) return null;
  const notes = actives.map((l) => rubriquesNote(l.note));
  const premiere = (cle: string) => notes.map((n) => n[cle]).find(Boolean) ?? null;
  // Les courses du petit-déjeuner sont comprises dans la formule : le choix du voyageur (déjeuner) prime.
  const courses = notes.map((n) => n["Courses"]).find((c) => c && !/comprises/i.test(c)) ?? premiere("Courses");

  const repas: RepasCuisine[] = [];
  for (const type of ["petit-dejeuner", "dejeuner"] as const) {
    const rubrique = type === "petit-dejeuner" ? "Petit-déjeuner" : "Déjeuner";
    // La formule « complet » (ancienne) sert les deux repas : elle compte dans chacun.
    const duRepas = actives
      .map((l, i) => {
        const [plat, acc] = (notes[i][rubrique] ?? "").split(/\s*·\s*accompagnements\s+/);
        return { l, menu: plat?.trim() || null, acc: acc?.trim() || null };
      })
      .filter(({ l }) => l.serviceKey === `cuisiniere-${type}` || l.serviceKey === "cuisiniere-complet" || l.serviceKey === "cuisiniere")
      .sort((a, b) => a.l.jour.localeCompare(b.l.jour));
    if (duRepas.length === 0) continue;
    const menus = [...new Set(duRepas.map((x) => x.menu ?? ""))];
    const heures = [...new Set(duRepas.map((x) => x.l.heure))];
    const accs = [...new Set(duRepas.map((x) => x.acc ?? ""))];
    repas.push({
      repas: type,
      jours: plageDeJours(duRepas.map((x) => x.l.jour)),
      nbJours: new Set(duRepas.map((x) => x.l.jour)).size,
      heure: heures.length === 1 ? heureCourte(heures[0]) : null,
      menu: menus.length === 1 ? menus[0] || null : null,
      menuParJour: menus.length > 1 ? duRepas.filter((x) => x.menu).map((x) => ({ jour: jj(x.l.jour), menu: x.menu! })) : [],
      accompagnements: accs.length === 1 ? accs[0] || null : null,
    });
  }

  return {
    nbPersonnes: Math.max(...actives.map((l) => l.nbPersonnes)),
    courses: courses ? (/voyageurs/i.test(courses) ? "voyageurs" : "coursier") : null,
    repas,
    boissons: premiere("Boissons"),
    precision: premiere("Précision"),
    aConfirmer: actives.some((l) => l.statut === "demandee"),
  };
}

// Heure compacte d'une nouveauté : « 16:12 » aujourd'hui, « hier 23:59 », « 16/12 » avant.
export function quandCourt(iso: string, maintenant: Date = new Date()): string {
  const fuseau = "Africa/Casablanca";
  const jour = (d: Date) => new Intl.DateTimeFormat("fr-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const d = new Date(iso);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, hour: "2-digit", minute: "2-digit" }).format(d);
  if (jour(d) === jour(maintenant)) return heure;
  if (jour(d) === jour(new Date(maintenant.getTime() - 86_400_000))) return `hier ${heure}`;
  return new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, day: "2-digit", month: "2-digit" }).format(d);
}
