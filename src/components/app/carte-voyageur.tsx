"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, ChevronDown, Minus, Plus, X } from "lucide-react";
import { envoyerDemandesServices } from "@/lib/actions/services-voyageur";
import { CREDITS_PHOTOS } from "@/lib/services-photos-credits";
import { CARTE_REPAS, CATEGORIES_SERVICES, CRENEAUX, DESCRIPTIONS, HEURE_FLEXIBLE, SERVICES, SERVICE_PAR_CLE, TARIFS, eurDepuisMad, montantEstime } from "@/lib/services-catalogue";
import { cn } from "@/lib/utils";

// La carte de l'espace voyageur, version 2 (Kamel, 2026-12-05 : « refais ça propre, revois le
// design et l'ergonomie surtout en version mobile »). Tout sur une seule page qui défile, pensée
// pour le pouce : la cuisinière en tête (deux formules par jour + menus dépliables, repris de la
// carte des repas Moderna Agency), puis les autres catégories en sections repliables, chaque
// prestation sur une ligne avec sa photo, son prix et un bouton « + » qui déplie le choix du jour,
// de l'heure et du nombre de personnes. Barre d'envoi fixe en bas. Même action serveur qu'avant
// (envoyerDemandesServices) : une ligne par prestation et par jour.

type Langue = "fr" | "en";
type Statut = "demandee" | "confirmee" | "refusee" | "terminee";
type DemandeExistante = { id: string; serviceKey: string; jour: string; heure: string; nbPersonnes: number; statut: Statut };
// Une formule cuisinière se demande pour plusieurs jours (une demande par jour) ; les autres
// prestations pour un seul jour avec une heure.
type Choix = { jours: string[]; heure: string; nb: number; note: string };

const T = {
  fr: {
    titre: "La carte",
    intro: "Choisissez, nous confirmons chaque demande sur WhatsApp.",
    mesDemandes: "Mes demandes",
    statuts: { demandee: "En attente", confirmee: "Confirmée", refusee: "Indisponible", terminee: "Terminée" } as Record<Statut, string>,
    parJour: "par jour",
    parPers: "/ pers.",
    des: "dès",
    offert: "Offert",
    devis: "Sur devis",
    menus: "Voir les menus",
    fermerMenus: "Masquer les menus",
    petitDej: "Petit-déjeuner",
    dejeuner: "Déjeuner",
    accompagnements: "Accompagnements & boissons",
    aNoter: "À noter",
    capacite: "Capacité des villas",
    quelsJours: "Quels jours ?",
    tousLesJours: "Tout le séjour",
    jour: "Jour",
    heure: "Heure",
    flexible: "Flexible",
    personnes: "Personnes",
    note: "Une précision ? (facultatif)",
    ajouter: "Ajouter",
    retirer: "Retirer",
    ajoute: "Ajouté",
    selection: (n: number) => (n > 1 ? `${n} demandes` : `${n} demande`),
    envoyer: "Envoyer",
    envoi: "Envoi…",
    manque: "Choisissez au moins un jour pour chaque prestation.",
    recu: "Demande envoyée",
    recuTexte: "Merci ! Nous revenons vers vous sur WhatsApp pour confirmer.",
    autre: "Faire une autre demande",
    erreur: "Une erreur est survenue, réessayez.",
    prixNote: "Prix en dirhams, équivalent en euros indicatif. Le prix final est confirmé avant toute prestation.",
    credits: "Crédits photos",
    pers: (n: number) => `${n} pers.`,
    nbJours: (n: number) => `${n} jour${n > 1 ? "s" : ""}`,
  },
  en: {
    titre: "The menu",
    intro: "Pick what you like, we confirm every request on WhatsApp.",
    mesDemandes: "My requests",
    statuts: { demandee: "Pending", confirmee: "Confirmed", refusee: "Unavailable", terminee: "Done" } as Record<Statut, string>,
    parJour: "per day",
    parPers: "/ guest",
    des: "from",
    offert: "Free",
    devis: "On request",
    menus: "See the menus",
    fermerMenus: "Hide the menus",
    petitDej: "Breakfast",
    dejeuner: "Lunch",
    accompagnements: "Sides & drinks",
    aNoter: "Good to know",
    capacite: "Villa capacity",
    quelsJours: "Which days?",
    tousLesJours: "Whole stay",
    jour: "Day",
    heure: "Time",
    flexible: "Flexible",
    personnes: "Guests",
    note: "Anything to add? (optional)",
    ajouter: "Add",
    retirer: "Remove",
    ajoute: "Added",
    selection: (n: number) => (n > 1 ? `${n} requests` : `${n} request`),
    envoyer: "Send",
    envoi: "Sending…",
    manque: "Choose at least one day for each service.",
    recu: "Request sent",
    recuTexte: "Thank you! We will get back to you on WhatsApp to confirm.",
    autre: "Make another request",
    erreur: "Something went wrong, please try again.",
    prixNote: "Prices in dirhams, euro equivalent is indicative. The final price is confirmed before any service.",
    credits: "Photo credits",
    pers: (n: number) => `${n} guest${n > 1 ? "s" : ""}`,
    nbJours: (n: number) => `${n} day${n > 1 ? "s" : ""}`,
  },
};
type Textes = (typeof T)["fr"];

const CRENEAUX_RAPIDES: { h: string; fr: string; en: string }[] = [
  { h: "09:00", fr: "Matin", en: "Morning" },
  { h: "12:30", fr: "Midi", en: "Noon" },
  { h: "15:00", fr: "Après-midi", en: "Afternoon" },
  { h: "20:00", fr: "Soir", en: "Evening" },
];

const fmt = (n: number) => n.toLocaleString("fr-FR").replace(/ /g, " ");

function joursDuSejour(arrivee: string, depart: string): string[] {
  const jours: string[] = [];
  const fin = Date.parse(`${depart}T00:00:00Z`);
  for (let t = Date.parse(`${arrivee}T00:00:00Z`); t <= fin && jours.length < 31; t += 86400000) jours.push(new Date(t).toISOString().slice(0, 10));
  return jours;
}

function jourCourt(iso: string, langue: Langue): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(langue === "fr" ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });
}

function prixTexte(key: string, t: Textes, langue: Langue): string {
  const tarif = TARIFS[key];
  if (!tarif) return "";
  if (tarif.unite === "offert") return t.offert;
  if (tarif.unite === "devis") return t.devis;
  const unite = tarif.unite === "pers" ? ` ${t.parPers}` : tarif.unite === "jour" ? ` ${t.parJour}` : "";
  const duree = tarif.duree ? ` · ${tarif.duree[langue]}` : "";
  return `${tarif.aPartirDe ? `${t.des} ` : ""}${fmt(tarif.mad)} MAD${unite}${duree}`;
}

export function CarteVoyageur({
  reservationId,
  arrivee,
  depart,
  personnesParDefaut,
  demandes,
  langue,
}: {
  reservationId: string;
  arrivee: string;
  depart: string;
  personnesParDefaut: number;
  demandes: DemandeExistante[];
  langue: Langue;
}) {
  const t = T[langue];
  const jours = useMemo(() => joursDuSejour(arrivee, depart), [arrivee, depart]);
  const [choix, setChoix] = useState<Record<string, Choix>>({});
  const [ouvert, setOuvert] = useState<string | null>(null); // prestation dépliée
  const [sections, setSections] = useState<Record<string, boolean>>({ villa: true });
  const [menusOuverts, setMenusOuverts] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const [enCours, startTransition] = useTransition();

  const estFormule = (key: string) => SERVICE_PAR_CLE.get(key)?.categorie === "villa";

  function ouvrir(key: string) {
    setOuvert((o) => (o === key ? null : key));
    setChoix((c) => (c[key] ? c : { ...c, [key]: { jours: jours.length === 1 ? [jours[0]] : [], heure: estFormule(key) ? HEURE_FLEXIBLE : "", nb: personnesParDefaut, note: "" } }));
  }
  function retirer(key: string) {
    setChoix((c) => {
      const n = { ...c };
      delete n[key];
      return n;
    });
    setOuvert((o) => (o === key ? null : o));
  }
  function maj(key: string, patch: Partial<Choix>) {
    setChoix((c) => ({ ...c, [key]: { ...c[key], ...patch } }));
  }
  function basculerJour(key: string, jour: string, multi: boolean) {
    const actuel = choix[key]?.jours ?? [];
    if (!multi) return maj(key, { jours: [jour] });
    maj(key, { jours: actuel.includes(jour) ? actuel.filter((j) => j !== jour) : [...actuel, jour].sort() });
  }

  // Demandes prêtes (au moins un jour, et une heure pour les prestations à l'heure).
  const pretes = Object.entries(choix).filter(([k, c]) => c.jours.length > 0 && (estFormule(k) || c.heure));
  const nbDemandes = pretes.reduce((s, [, c]) => s + c.jours.length, 0);
  const total = pretes.reduce((s, [k, c]) => s + (montantEstime(k, c.nb) ?? 0) * (TARIFS[k]?.unite === "jour" ? c.jours.length : 1), 0);

  function envoyer() {
    const incomplets = Object.entries(choix).filter(([k, c]) => c.jours.length === 0 || (!estFormule(k) && !c.heure));
    if (incomplets.length > 0) {
      setErreur(t.manque);
      setOuvert(incomplets[0][0]);
      setTimeout(() => document.getElementById(`presta-${incomplets[0][0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
      return;
    }
    setErreur(null);
    startTransition(async () => {
      try {
        const lignes = pretes.flatMap(([serviceKey, c]) => c.jours.map((jour) => ({ serviceKey, jour, heure: c.heure || HEURE_FLEXIBLE, nbPersonnes: c.nb, note: c.note })));
        const res = await envoyerDemandesServices(reservationId, lignes);
        if (!res.ok) {
          setErreur(res.erreur);
          return;
        }
        setEnvoye(true);
        setChoix({});
        setOuvert(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        setErreur(t.erreur);
      }
    });
  }

  const categoriesAutres = CATEGORIES_SERVICES.filter((c) => c.key !== "villa");

  return (
    <div className={cn("pb-6", nbDemandes > 0 && "pb-36")}>
      <div className="px-6 pb-5 pt-8 text-center">
        <h1 className="font-serif text-4xl font-normal italic leading-none tracking-tight">{t.titre}</h1>
        <p className="mx-auto mt-3 max-w-[20rem] font-serif text-[15px] italic leading-relaxed text-neutral-600">{t.intro}</p>
      </div>

      {envoye ? (
        <div className="mx-6 mb-5 border border-neutral-900 p-5 text-center">
          <p className="font-serif text-2xl italic">{t.recu}</p>
          <p className="mt-2 text-sm text-neutral-600">{t.recuTexte}</p>
          <button type="button" onClick={() => setEnvoye(false)} className="mt-4 text-xs font-medium uppercase tracking-[0.18em] underline underline-offset-4">
            {t.autre}
          </button>
        </div>
      ) : null}

      {demandes.length > 0 ? (
        <details className="group mx-6 mb-5 border border-neutral-200">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium uppercase tracking-[0.18em]">
            <span>
              {t.mesDemandes} ({demandes.length})
            </span>
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="divide-y divide-neutral-200 border-t border-neutral-200 text-sm">
            {demandes.map((d) => {
              const sv = SERVICE_PAR_CLE.get(d.serviceKey);
              return (
                <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif text-base">{sv ? sv[langue] : d.serviceKey}</span>
                    <span className="block text-xs text-neutral-500">
                      {jourCourt(d.jour, langue)} · {d.heure === HEURE_FLEXIBLE ? t.flexible : d.heure} · {t.pers(d.nbPersonnes)}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em]", d.statut === "confirmee" ? "text-emerald-700" : d.statut === "refusee" ? "text-red-700" : "text-neutral-500")}>{t.statuts[d.statut]}</span>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}

      {/* La cuisinière */}
      <section className="mx-6 border border-neutral-900">
        <header className="px-5 pb-3 pt-5">
          <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-neutral-500">{CATEGORIES_SERVICES[0][langue]}</p>
          <p className="mt-1 font-serif text-[15px] italic leading-snug text-neutral-600">{CATEGORIES_SERVICES[0].description[langue]}</p>
        </header>
        <div className="grid grid-cols-2 gap-px border-t border-neutral-900 bg-neutral-900">
          {CARTE_REPAS.formules.map((f) => {
            const sel = Boolean(choix[f.key]);
            return (
              <button
                key={f.key}
                type="button"
                id={`presta-${f.key}`}
                onClick={() => ouvrir(f.key)}
                className={cn("flex flex-col items-center bg-white px-3 py-4 text-center transition-colors", sel && "bg-neutral-900 text-white")}
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">{f[langue]}</span>
                <span className="mt-1.5 font-serif text-3xl leading-none tabular-nums">
                  {f.mad} <span className="text-base">MAD</span>
                </span>
                <span className={cn("mt-1 text-[11px]", sel ? "text-neutral-300" : "text-neutral-500")}>{t.parJour}</span>
                <span className={cn("mt-2 inline-flex h-6 w-6 items-center justify-center rounded-full border", sel ? "border-white bg-white text-neutral-900" : "border-neutral-900")}>{sel ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}</span>
              </button>
            );
          })}
        </div>
        {CARTE_REPAS.formules.map((f) =>
          choix[f.key] && ouvert === f.key ? (
            <ChoixPanneau key={f.key} serviceKey={f.key} choix={choix[f.key]} jours={jours} langue={langue} t={t} multiJours sansHeure onJour={(j) => basculerJour(f.key, j, true)} onTous={() => maj(f.key, { jours: [...jours] })} onHeure={(h) => maj(f.key, { heure: h })} onNb={(n) => maj(f.key, { nb: n })} onNote={(n) => maj(f.key, { note: n })} onRetirer={() => retirer(f.key)} onValider={() => setOuvert(null)} />
          ) : null
        )}
        <button type="button" onClick={() => setMenusOuverts((m) => !m)} className="flex w-full items-center justify-between border-t border-neutral-900 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.16em]">
          {menusOuverts ? t.fermerMenus : t.menus}
          <ChevronDown className={cn("h-4 w-4 transition-transform", menusOuverts && "rotate-180")} />
        </button>
        {menusOuverts ? (
          <div className="border-t border-neutral-200 px-5 py-4 text-[13px] leading-relaxed">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="font-serif text-xl italic">{t.petitDej}</p>
                <p className="mt-1.5 text-neutral-600">{CARTE_REPAS.petitDejeuner[langue].join(" · ")}</p>
              </div>
              <div>
                <p className="font-serif text-xl italic">{t.dejeuner}</p>
                <p className="mt-1.5 text-xs text-neutral-500">{CARTE_REPAS.dejeunerNote[langue]}</p>
                <p className="mt-1.5 text-neutral-600">{CARTE_REPAS.dejeuner[langue].join(" · ")}</p>
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.accompagnements}</p>
                <p className="mt-1 text-neutral-600">{CARTE_REPAS.accompagnements[langue].join(" · ")}</p>
              </div>
            </div>
            <div className="mt-5 border-t border-neutral-200 pt-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.aNoter}</p>
              <ul className="mt-1.5 space-y-1 text-neutral-600">
                {CARTE_REPAS.notes[langue].map((n) => (
                  <li key={n}>· {n}</li>
                ))}
              </ul>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.capacite}</p>
              <ul className="mt-1.5 space-y-1 text-neutral-600">
                {CARTE_REPAS.capacite[langue].map((n) => (
                  <li key={n}>· {n}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </section>

      {/* Autres catégories */}
      {categoriesAutres.map((cat) => {
        const ouverte = Boolean(sections[cat.key]);
        const services = SERVICES.filter((s) => s.categorie === cat.key);
        const nbSel = services.filter((s) => choix[s.key]).length;
        return (
          <section key={cat.key} className="mx-6 mt-4 border border-neutral-900">
            <button type="button" onClick={() => setSections((s) => ({ ...s, [cat.key]: !ouverte }))} className="flex w-full items-center gap-4 px-5 py-4 text-left">
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-2xl italic leading-tight">{cat[langue]}</span>
                <span className="mt-1 block text-[13px] text-neutral-500">{cat.description[langue]}</span>
              </span>
              {nbSel > 0 ? <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-neutral-900 px-1.5 text-[11px] font-bold text-white">{nbSel}</span> : null}
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-neutral-500 transition-transform", ouverte && "rotate-180")} />
            </button>
            {ouverte ? (
              <ul className="divide-y divide-neutral-200 border-t border-neutral-900">
                {services.map((s) => {
                  const sel = Boolean(choix[s.key]);
                  const estOuvert = ouvert === s.key;
                  return (
                    <li key={s.key} id={`presta-${s.key}`}>
                      <button type="button" onClick={() => ouvrir(s.key)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/sejour/${s.key}.jpg`} alt="" loading="lazy" className="h-14 w-14 shrink-0 object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-serif text-[17px] leading-snug">{s[langue]}</span>
                          <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-neutral-500">{DESCRIPTIONS[s.key]?.[langue]}</span>
                          <span className="mt-1 block text-xs font-medium tabular-nums">{prixTexte(s.key, t, langue)}</span>
                        </span>
                        <span className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300")}>{sel ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</span>
                      </button>
                      {sel && estOuvert ? (
                        <ChoixPanneau serviceKey={s.key} choix={choix[s.key]} jours={jours} langue={langue} t={t} onJour={(j) => basculerJour(s.key, j, false)} onHeure={(h) => maj(s.key, { heure: h })} onNb={(n) => maj(s.key, { nb: n })} onNote={(n) => maj(s.key, { note: n })} onRetirer={() => retirer(s.key)} onValider={() => setOuvert(null)} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        );
      })}

      <p className="px-6 pt-6 text-center text-xs text-neutral-500">{t.prixNote}</p>
      <details className="px-6 pt-4 text-center">
        <summary className="cursor-pointer list-none text-[11px] uppercase tracking-[0.18em] text-neutral-400">{t.credits}</summary>
        <ul className="mt-3 space-y-1 text-left text-[10px] leading-snug text-neutral-400">
          {CREDITS_PHOTOS.map((c) => (
            <li key={c.url}>
              <a href={c.url} target="_blank" rel="noreferrer" className="underline">
                {c.titre}
              </a>{" "}
              · {c.auteur} · {c.licence}
            </li>
          ))}
        </ul>
      </details>

      {nbDemandes > 0 || Object.keys(choix).length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto max-w-xl">
            {erreur ? <p className="bg-red-700 px-4 py-2 text-center text-sm text-white">{erreur}</p> : null}
            <div className="flex items-center gap-4 bg-neutral-900 px-5 py-3.5 text-white">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">{t.selection(Math.max(nbDemandes, Object.keys(choix).length))}</p>
                {total > 0 ? (
                  <p className="truncate font-serif text-lg tabular-nums">
                    {fmt(total)} MAD <span className="font-sans text-xs text-neutral-400">≈ {fmt(eurDepuisMad(total))} €</span>
                  </p>
                ) : (
                  <p className="font-serif text-lg italic">{t.devis}</p>
                )}
              </div>
              <button type="button" onClick={envoyer} disabled={enCours} className="h-11 shrink-0 bg-white px-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-900 disabled:opacity-60">
                {enCours ? t.envoi : t.envoyer}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ChoixPanneau({
  serviceKey,
  choix,
  jours,
  langue,
  t,
  multiJours,
  sansHeure,
  onJour,
  onTous,
  onHeure,
  onNb,
  onNote,
  onRetirer,
  onValider,
}: {
  serviceKey: string;
  choix: Choix;
  jours: string[];
  langue: Langue;
  t: Textes;
  multiJours?: boolean;
  sansHeure?: boolean;
  onJour: (j: string) => void;
  onTous?: () => void;
  onHeure: (h: string) => void;
  onNb: (n: number) => void;
  onNote: (n: string) => void;
  onRetirer: () => void;
  onValider: () => void;
}) {
  const sv = SERVICE_PAR_CLE.get(serviceKey);
  const [autreHeure, setAutreHeure] = useState(false);
  const pret = choix.jours.length > 0 && (sansHeure || Boolean(choix.heure));
  return (
    <div className="space-y-4 border-t border-neutral-200 bg-neutral-50 px-4 py-4">
      <div className="flex items-center justify-between">
        <p className="font-serif text-lg italic">{sv?.[langue]}</p>
        <button type="button" onClick={onRetirer} className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">
          <X className="h-3.5 w-3.5" /> {t.retirer}
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{multiJours ? t.quelsJours : t.jour}</p>
          {multiJours && onTous ? (
            <button type="button" onClick={onTous} className="text-[11px] font-medium underline underline-offset-4">
              {t.tousLesJours}
            </button>
          ) : null}
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {jours.map((j) => {
            const sel = choix.jours.includes(j);
            return (
              <button key={j} type="button" onClick={() => onJour(j)} className={cn("h-9 shrink-0 border px-3 text-xs capitalize", sel ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                {jourCourt(j, langue)}
              </button>
            );
          })}
        </div>
      </div>

      {!sansHeure ? (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.heure}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CRENEAUX_RAPIDES.map((c) => (
              <button key={c.h} type="button" onClick={() => { onHeure(c.h); setAutreHeure(false); }} className={cn("h-9 border px-3 text-xs", choix.heure === c.h && !autreHeure ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                {c[langue]} · {c.h}
              </button>
            ))}
            <button type="button" onClick={() => { onHeure(HEURE_FLEXIBLE); setAutreHeure(false); }} className={cn("h-9 border px-3 text-xs", choix.heure === HEURE_FLEXIBLE ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
              {t.flexible}
            </button>
            {autreHeure ? (
              <select value={CRENEAUX.includes(choix.heure) ? choix.heure : ""} onChange={(e) => onHeure(e.target.value)} className="h-9 border border-neutral-900 bg-white px-2 text-xs">
                <option value="">--:--</option>
                {CRENEAUX.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            ) : (
              <button type="button" onClick={() => setAutreHeure(true)} className="h-9 border border-neutral-300 bg-white px-3 text-xs">
                …
              </button>
            )}
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.personnes}</p>
        <div className="inline-flex items-center border border-neutral-300 bg-white">
          <button type="button" onClick={() => onNb(Math.max(1, choix.nb - 1))} className="flex h-9 w-9 items-center justify-center" aria-label="-">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-8 text-center text-sm tabular-nums">{choix.nb}</span>
          <button type="button" onClick={() => onNb(Math.min(30, choix.nb + 1))} className="flex h-9 w-9 items-center justify-center" aria-label="+">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <input value={choix.note} onChange={(e) => onNote(e.target.value)} maxLength={300} placeholder={t.note} className="h-10 w-full border border-neutral-300 bg-white px-3 text-sm placeholder:text-neutral-400" />

      <button type="button" onClick={onValider} disabled={!pret} className="h-11 w-full bg-neutral-900 text-[11px] font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-40">
        {t.ajouter}
        {multiJours && choix.jours.length > 0 ? ` · ${t.nbJours(choix.jours.length)}` : ""}
      </button>
    </div>
  );
}
