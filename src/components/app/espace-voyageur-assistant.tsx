"use client";

import { useState, useTransition } from "react";
import { Check, ChevronLeft, X } from "lucide-react";
import { envoyerDemandesServices } from "@/lib/actions/services-voyageur";
import { repondreProposition } from "@/lib/actions/espace-voyageur";
import { eurDepuisMad, HEURE_FLEXIBLE, TARIF_CUISINIERE_JOUR_MAD } from "@/lib/services-catalogue";
import { HEURES_PETIT_DEJ, HEURES_DEJEUNER } from "@/components/app/carte-cuisiniere";
import { TXT_ANNULATION } from "@/lib/sejour/textes-annulation";
import { PiscineAnimee } from "@/components/app/espace-voyageur-profil";
import type { DonneesEspaceVoyageur } from "@/components/app/espace-voyageur";
import type { Langue } from "@/lib/sejour/langue";
import { cn } from "@/lib/utils";

// Assistant « Préparez votre séjour » (Kamel, 2026-12-18, d'après le parcours en étapes du Kasbah
// Tamadot) : une question à la fois, avec la progression en haut, pour décider l'essentiel avant
// l'arrivée — fiche de police, piscine chauffée, cuisinière, transfert et bagages. Le reste
// (excursions, restaurants...) se choisit plus tard dans Extras. Chaque réponse est enregistrée et
// remonte à l'équipe (demandes, propositions acceptées ou refusées, journal d'activité).
type Etape = "fiche" | "piscine" | "cuisiniere" | "arrivee" | "fin";

const TX = {
  fr: {
    passer: "Plus tard",
    precedent: "Précédent",
    etapes: { fiche: "Fiche de police", piscine: "Piscine", cuisiniere: "Cuisinière", arrivee: "Arrivée", fin: "Récapitulatif" } as Record<Etape, string>,
    etapeSur: (n: number, t: number) => `Étape ${n} sur ${t}`,
    continuer: "Continuer",
    ficheTitre: "Votre fiche de police",
    ficheTexte: "Obligatoire pour chaque adulte avant l'arrivée : un passeport ou une pièce d'identité, une photo suffit. Cela prend 2 minutes.",
    ficheBtn: "Remplir la fiche maintenant",
    ficheApres: "Je le ferai plus tard",
    piscineTitre: "Piscine chauffée",
    piscineTexte: "La pompe à chaleur est activée pour tout le séjour, pas jour par jour : elle demande 72 h pour être relancée, ce serait une perte d'énergie. Nous la lançons 72 h avant votre arrivée.",
    piscineOui: "Oui, chauffer la piscine",
    piscineNon: "Non merci",
    joursTitre: "Quels jours ?",
    cuisiniereTitre: "Une cuisinière à la villa",
    cuisiniereTexte: "Choisissez petit-déjeuner, déjeuner ou les deux, puis l'heure. Vous composerez le menu ensuite, dans Extras.",
    heureRepas: "Heure",
    formules: { "cuisiniere-petit-dejeuner": "Petit-déjeuner", "cuisiniere-dejeuner": "Déjeuner", "cuisiniere-complet": "Petit-déjeuner et déjeuner" } as Record<string, string>,
    // Le prix se lit avant de valider (2027-01-01 : une voyageuse a réservé les deux repas sans voir aucun tarif).
    cuisinierePrix: (eur: number, mad: number) => `${eur} € par jour pour tout le groupe (${mad} MAD) : petit-déjeuner, déjeuner ou les deux, c'est le même prix.`,
    cuisiniereComprise: "La cuisinière est comprise dans votre séjour : vous ne payez que les courses.",
    petitDejOffert: "Le petit-déjeuner est offert.",
    cuisiniereOui: "Oui, réserver la cuisinière",
    cuisiniereNon: "Non merci",
    arriveeTitre: "Votre arrivée",
    arriveeTexte: "Un chauffeur à l'aéroport, des bagages livrés avant l'heure du check-in : dites-nous ce qui vous serait utile.",
    transfert: "Transfert depuis l'aéroport",
    transfertTexte: "Un chauffeur vous attend à l'arrivée et vous dépose à la villa.",
    vol: "Numéro de vol",
    heureVol: "Heure d'atterrissage",
    bagages: "Bagages livrés avant l'arrivée",
    bagagesTexte: "Vous arrivez tôt ? Nous récupérons vos bagages et les déposons à la villa. Vous précisez le nombre de bagages ensuite.",
    oui: "Oui",
    non: "Non",
    finTitre: "Votre séjour est prêt",
    finTexte: "Voici ce que nous avons noté. Le reste (excursions, restaurant, massage…) vous le choisissez quand vous voulez dans l'onglet Extras.",
    rien: "Aucun service demandé pour le moment.",
    terminer: "Accéder à mon espace",
    ficheRappel: "Il vous reste à remplir la fiche de police (obligatoire).",
    bagagesSuite: "Pour vos bagages, il reste à indiquer leur nombre dans Extras.",
    recapPiscine: () => "Piscine chauffée : tout le séjour",
    recapCuisiniere: (f: string, n: number) => `Cuisinière (${f.toLowerCase()}) : ${n} jour${n > 1 ? "s" : ""}`,
    recapTransfert: "Transfert depuis l'aéroport",
    recapBagages: "Bagages livrés avant l'arrivée (à préciser)",
    recapRefus: (x: string) => `${x} : non merci`,
    menuANoter: "Menu à composer dans Extras",
  },
  en: {
    passer: "Later",
    precedent: "Previous",
    etapes: { fiche: "Police form", piscine: "Pool", cuisiniere: "Cook", arrivee: "Arrival", fin: "Summary" } as Record<Etape, string>,
    etapeSur: (n: number, t: number) => `Step ${n} of ${t}`,
    continuer: "Continue",
    ficheTitre: "Your police registration form",
    ficheTexte: "Required for every adult before arrival: a passport or ID, a photo is enough. It takes 2 minutes.",
    ficheBtn: "Fill it in now",
    ficheApres: "I'll do it later",
    piscineTitre: "Heated pool",
    piscineTexte: "The heat pump is on for the whole stay, not day by day: it needs 72 h to restart, which would waste energy. We start it 72 h before you arrive.",
    piscineOui: "Yes, heat the pool",
    piscineNon: "No thanks",
    joursTitre: "Which days?",
    cuisiniereTitre: "A cook at the villa",
    cuisiniereTexte: "Choose breakfast, lunch or both, then the time. You will compose the menu afterwards, in Extras.",
    heureRepas: "Time",
    formules: { "cuisiniere-petit-dejeuner": "Breakfast", "cuisiniere-dejeuner": "Lunch", "cuisiniere-complet": "Breakfast and lunch" } as Record<string, string>,
    cuisinierePrix: (eur: number, mad: number) => `€${eur} per day for the whole group (${mad} MAD): breakfast, lunch or both, same price.`,
    cuisiniereComprise: "The cook is included in your stay: you only pay for the groceries.",
    petitDejOffert: "Breakfast is on us.",
    cuisiniereOui: "Yes, book the cook",
    cuisiniereNon: "No thanks",
    arriveeTitre: "Your arrival",
    arriveeTexte: "A driver at the airport, luggage delivered before check-in: tell us what would help.",
    transfert: "Airport transfer",
    transfertTexte: "A driver waits for you on arrival and takes you to the villa.",
    vol: "Flight number",
    heureVol: "Landing time",
    bagages: "Luggage delivered before arrival",
    bagagesTexte: "Arriving early? We collect your luggage and drop it at the villa. You give the number of bags afterwards.",
    oui: "Yes",
    non: "No",
    finTitre: "Your stay is ready",
    finTexte: "Here is what we noted. The rest (excursions, restaurant, massage…) you choose whenever you like in the Extras tab.",
    rien: "No service requested for now.",
    terminer: "Go to my space",
    ficheRappel: "You still need to fill in the police form (required).",
    bagagesSuite: "For your luggage, you still need to give the number of bags in Extras.",
    recapPiscine: () => "Heated pool: whole stay",
    recapCuisiniere: (f: string, n: number) => `Cook (${f.toLowerCase()}): ${n} day${n > 1 ? "s" : ""}`,
    recapTransfert: "Airport transfer",
    recapBagages: "Luggage delivered before arrival (details to give)",
    recapRefus: (x: string) => `${x}: no thanks`,
    menuANoter: "Menu to compose in Extras",
  },
};

const jourFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
function joursEntre(debut: string, fin: string, inclureFin: boolean): string[] {
  const out: string[] = [];
  const d = new Date(`${debut}T00:00:00Z`);
  const f = new Date(`${fin}T00:00:00Z`);
  while (d < f || (inclureFin && d.getTime() === f.getTime())) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function fmtJour(iso: string, langue: Langue): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(langue === "fr" ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function Jours({ jours, choisis, onChange, langue }: { jours: string[]; choisis: string[]; onChange: (j: string[]) => void; langue: Langue }) {
  return (
    <div className="flex flex-wrap gap-2">
      {jours.map((j) => {
        const actif = choisis.includes(j);
        return (
          <button
            key={j}
            type="button"
            onClick={() => onChange(actif ? choisis.filter((x) => x !== j) : [...choisis, j].sort())}
            className={cn("h-10 border px-3 text-sm font-medium", actif ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-700")}
          >
            {fmtJour(j, langue)}
          </button>
        );
      })}
    </div>
  );
}

function OuiNon({ valeur, onChange, oui, non }: { valeur: boolean | null; onChange: (v: boolean) => void; oui: string; non: string }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" onClick={() => onChange(true)} className={cn("h-10 border text-sm font-medium", valeur === true ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300")}>
        {oui}
      </button>
      <button type="button" onClick={() => onChange(false)} className={cn("h-10 border text-sm font-medium", valeur === false ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300")}>
        {non}
      </button>
    </div>
  );
}

export function AssistantSejour({
  d,
  langue,
  onFermer,
  versExtras,
}: {
  d: DonneesEspaceVoyageur;
  langue: Langue;
  onFermer: (recharger: boolean) => void;
  versExtras: () => void;
}) {
  const t = langue === "fr" ? TX.fr : TX.en;
  const a = (cle: string) => d.propositions.find((p) => p.cle === cle);
  const ficheAFaire = d.documents.fiche && d.documents.fiche.statut !== "fait" ? d.documents.fiche : null;
  const etapes: Etape[] = [
    ...(ficheAFaire ? (["fiche"] as Etape[]) : []),
    ...(a("piscine-chauffee") ? (["piscine"] as Etape[]) : []),
    ...(a("cuisiniere") ? (["cuisiniere"] as Etape[]) : []),
    ...(a("transfert-aeroport") || a("bagages-arrivee") ? (["arrivee"] as Etape[]) : []),
    "fin",
  ];
  const [i, setI] = useState(0);
  const etape = etapes[i];
  const [enCours, start] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [recap, setRecap] = useState<string[]>([]);
  const [bagagesOui, setBagagesOui] = useState(false);

    const joursCuisine = joursEntre(d.arrivee, d.depart, true).slice(1);
  const [joursCuis, setJoursCuis] = useState<string[]>(joursCuisine);
  const [repasChoisis, setRepasChoisis] = useState<Record<"cuisiniere-petit-dejeuner" | "cuisiniere-dejeuner", { actif: boolean; heure: string }>>({ "cuisiniere-petit-dejeuner": { actif: true, heure: "09:00" }, "cuisiniere-dejeuner": { actif: true, heure: "13:00" } });
  const repasActifs = (Object.keys(repasChoisis) as (keyof typeof repasChoisis)[]).filter((k) => repasChoisis[k].actif);
  const [transfert, setTransfert] = useState<boolean | null>(null);
  const [vol, setVol] = useState("");
  const [heureVol, setHeureVol] = useState("");
  const [bagages, setBagages] = useState<boolean | null>(null);

  function avancer() {
    setErreur(null);
    setI((x) => Math.min(x + 1, etapes.length - 1));
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }

  function envoyer(lignes: { serviceKey: string; jour: string; heure: string; nbPersonnes: number; note?: string }[], cle: string, texteRecap: string) {
    start(async () => {
      const r = await envoyerDemandesServices(d.reservationId, lignes);
      if (!r.ok) return setErreur(r.erreur);
      await repondreProposition(d.reservationId, cle, "accepte");
      setRecap((x) => [...x, texteRecap]);
      avancer();
    });
  }

  function refuser(cle: string, libelle: string) {
    start(async () => {
      await repondreProposition(d.reservationId, cle, "refuse");
      setRecap((x) => [...x, t.recapRefus(libelle)]);
      avancer();
    });
  }

  function validerArrivee() {
    start(async () => {
      setErreur(null);
      if (a("transfert-aeroport")) {
        if (transfert) {
          const r = await envoyerDemandesServices(d.reservationId, [
            { serviceKey: "transfert-aeroport", jour: d.arrivee, heure: HEURE_FLEXIBLE, nbPersonnes: d.personnesParDefaut, note: `Vol ${vol.trim()}${heureVol ? ` à ${heureVol}` : ""}` },
          ]);
          if (!r.ok) return setErreur(r.erreur);
          await repondreProposition(d.reservationId, "transfert-aeroport", "accepte");
          setRecap((x) => [...x, t.recapTransfert]);
        } else if (transfert === false) {
          await repondreProposition(d.reservationId, "transfert-aeroport", "refuse");
          setRecap((x) => [...x, t.recapRefus(t.transfert)]);
        }
      }
      if (a("bagages-arrivee")) {
        if (bagages) {
          await repondreProposition(d.reservationId, "bagages-arrivee", "accepte");
          setBagagesOui(true);
          setRecap((x) => [...x, t.recapBagages]);
        } else if (bagages === false) {
          await repondreProposition(d.reservationId, "bagages-arrivee", "refuse");
          setRecap((x) => [...x, t.recapRefus(t.bagages)]);
        }
      }
      avancer();
    });
  }

  const arriveePrete =
    (!a("transfert-aeroport") || transfert === false || (transfert === true && vol.trim() !== "")) && (!a("bagages-arrivee") || bagages !== null);

  const bouton = "h-12 w-full text-[0.6875rem] font-semibold uppercase tracking-[0.14em] disabled:opacity-40";
  const primaire = cn(bouton, "bg-neutral-900 text-white");
  const secondaire = cn(bouton, "border border-neutral-300 text-neutral-700");

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-white font-sans text-neutral-900">
      <div className="mx-auto min-h-full w-full max-w-xl pb-16">
        <div className="flex items-center justify-between px-5 pt-4 text-[0.6875rem] font-medium uppercase tracking-[0.2em]">
          {i > 0 && etape !== "fin" ? (
            <button type="button" onClick={() => setI((x) => Math.max(0, x - 1))} className="inline-flex items-center gap-1 text-neutral-600">
              <ChevronLeft className="h-4 w-4" /> {t.precedent}
            </button>
          ) : (
            <span className="text-neutral-500">Superhosts</span>
          )}
          <button type="button" onClick={() => onFermer(recap.length > 0)} className="inline-flex items-center gap-1 text-neutral-500">
            {t.passer} <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Progression : on sait toujours où on va. */}
        <div className="mt-5 px-5">
          <div className="flex items-start justify-between">
            {etapes.map((e, k) => {
              const fait = k < i;
              const actif = k === i;
              return (
                <div key={e} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <div className="flex w-full items-center">
                    <span className={cn("h-px flex-1", k === 0 ? "bg-transparent" : fait || actif ? "bg-neutral-900" : "bg-neutral-300")} />
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        actif ? "bg-neutral-900 text-white" : fait ? "border border-neutral-900 text-neutral-900" : "border border-neutral-300 text-neutral-400"
                      )}
                    >
                      {fait ? <Check className="h-3.5 w-3.5" /> : k + 1}
                    </span>
                    <span className={cn("h-px flex-1", k === etapes.length - 1 ? "bg-transparent" : fait ? "bg-neutral-900" : "bg-neutral-300")} />
                  </div>
                  <span className={cn("max-w-full truncate text-[0.625rem] font-semibold uppercase tracking-[0.08em]", actif ? "text-neutral-900" : "text-neutral-400")}>{t.etapes[e]}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 pt-8">
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.3em] text-neutral-500">{t.etapeSur(i + 1, etapes.length)}</p>

          {etape === "fiche" && ficheAFaire ? (
            <div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{t.ficheTitre}</h2>
              <p className="mt-2 text-[0.9375rem] leading-snug text-neutral-600">{t.ficheTexte}</p>
              {ficheAFaire.attendus ? (
                <p className="mt-3 text-sm font-medium">
                  {ficheAFaire.recus}/{ficheAFaire.attendus}
                </p>
              ) : null}
              <a href={ficheAFaire.lien} className={cn(primaire, "mt-6 flex items-center justify-center")}>
                {t.ficheBtn}
              </a>
              <button type="button" onClick={avancer} className={cn(secondaire, "mt-3")}>
                {t.ficheApres}
              </button>
            </div>
          ) : null}

          {etape === "piscine" ? (
            <div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{t.piscineTitre}</h2>
              <p className="mt-2 text-[0.9375rem] leading-snug text-neutral-600">{t.piscineTexte}</p>
              <div className="mt-4">{d.piscineAnimee ? <PiscineAnimee temperature={d.piscineTemperature} langue={langue} reponse={null} /> : null}</div>
              <p className="mt-4 rounded-xl bg-neutral-100 px-4 py-3 text-[0.8125rem] leading-snug text-neutral-700">{TXT_ANNULATION[langue].piscineRegle}</p>
              {erreur ? <p className="mt-3 text-sm text-red-700">{erreur}</p> : null}
              <button
                type="button"
                disabled={enCours}
                onClick={() => envoyer([{ serviceKey: "piscine-chauffee", jour: d.arrivee, heure: HEURE_FLEXIBLE, nbPersonnes: d.personnesParDefaut, note: TXT_ANNULATION.fr.piscineNote(jourFr(d.arrivee), jourFr(d.depart)) }], "piscine-chauffee", t.recapPiscine())}
                className={cn(primaire, "mt-6")}
              >
                {t.piscineOui}
              </button>
              <button type="button" disabled={enCours} onClick={() => refuser("piscine-chauffee", t.piscineTitre)} className={cn(secondaire, "mt-3")}>
                {t.piscineNon}
              </button>
            </div>
          ) : null}

          {etape === "cuisiniere" ? (
            <div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{t.cuisiniereTitre}</h2>
              <p className="mt-2 text-[0.9375rem] leading-snug text-neutral-600">{t.cuisiniereTexte}</p>
              <p className="mt-3 rounded-xl border border-neutral-900 px-4 py-3 text-[0.9375rem] font-medium leading-snug text-neutral-900">
                {d.cuisiniereIncluse ? t.cuisiniereComprise : t.cuisinierePrix(eurDepuisMad(TARIF_CUISINIERE_JOUR_MAD), TARIF_CUISINIERE_JOUR_MAD)}
                {!d.cuisiniereIncluse && d.petitDejOffert ? ` ${t.petitDejOffert}` : ""}
              </p>
              <div className="mt-4 grid gap-2">
                {(["cuisiniere-petit-dejeuner", "cuisiniere-dejeuner"] as const).map((cle) => {
                  const r = repasChoisis[cle];
                  const heures = cle === "cuisiniere-petit-dejeuner" ? HEURES_PETIT_DEJ : HEURES_DEJEUNER;
                  return (
                    <div key={cle} className={cn("border", r.actif ? "border-neutral-900" : "border-neutral-300")}>
                      <button type="button" onClick={() => setRepasChoisis((x) => ({ ...x, [cle]: { ...x[cle], actif: !x[cle].actif } }))} className={cn("flex h-11 w-full items-center justify-between px-4 text-left text-sm font-medium", r.actif ? "bg-neutral-900 text-white" : "")}>
                        {t.formules[cle]}
                        {r.actif ? <Check className="h-4 w-4" /> : null}
                      </button>
                      {r.actif ? (
                        <div className="px-3 py-3">
                          <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.heureRepas}</p>
                          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            {heures.map((h) => (
                              <button key={h} type="button" onClick={() => setRepasChoisis((x) => ({ ...x, [cle]: { ...x[cle], heure: h } }))} className={cn("h-9 shrink-0 rounded-full border px-3.5 text-xs", r.heure === h ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white")}>
                                {h}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 rounded-xl bg-neutral-100 px-4 py-3 text-[0.8125rem] leading-snug text-neutral-700">{TXT_ANNULATION[langue].regle}</p>
              <p className="mb-2 mt-5 text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-neutral-500">{t.joursTitre}</p>
              <Jours jours={joursCuisine} choisis={joursCuis} onChange={setJoursCuis} langue={langue} />
              {erreur ? <p className="mt-3 text-sm text-red-700">{erreur}</p> : null}
              <button
                type="button"
                disabled={enCours || joursCuis.length === 0 || repasActifs.length === 0}
                onClick={() =>
                  envoyer(
                    joursCuis.flatMap((jour) => repasActifs.map((k) => ({ serviceKey: k, jour, heure: repasChoisis[k].heure, nbPersonnes: d.personnesParDefaut, note: t.menuANoter }))),
                    "cuisiniere",
                    t.recapCuisiniere(repasActifs.map((k) => `${t.formules[k].toLowerCase()} ${repasChoisis[k].heure}`).join(" + "), joursCuis.length)
                  )
                }
                className={cn(primaire, "mt-6")}
              >
                {t.cuisiniereOui}
              </button>
              <button type="button" disabled={enCours} onClick={() => refuser("cuisiniere", t.cuisiniereTitre)} className={cn(secondaire, "mt-3")}>
                {t.cuisiniereNon}
              </button>
            </div>
          ) : null}

          {etape === "arrivee" ? (
            <div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{t.arriveeTitre}</h2>
              <p className="mt-2 text-[0.9375rem] leading-snug text-neutral-600">{t.arriveeTexte}</p>

              {a("transfert-aeroport") ? (
                <div className="mt-5 border border-neutral-900 p-4">
                  <p className="text-base font-semibold">{t.transfert}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-neutral-600">{t.transfertTexte}</p>
                  <OuiNon valeur={transfert} onChange={setTransfert} oui={t.oui} non={t.non} />
                  {transfert ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="mb-1 block text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-neutral-500">{t.vol}</span>
                        <input value={vol} onChange={(e) => setVol(e.target.value)} placeholder="AT 123" className="h-11 w-full border border-neutral-300 px-3 text-base uppercase" />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-neutral-500">{t.heureVol}</span>
                        <input type="time" value={heureVol} onChange={(e) => setHeureVol(e.target.value)} className="h-11 w-full border border-neutral-300 px-3 text-base" />
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {a("bagages-arrivee") ? (
                <div className="mt-4 border border-neutral-900 p-4">
                  <p className="text-base font-semibold">{t.bagages}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-neutral-600">{t.bagagesTexte}</p>
                  <OuiNon valeur={bagages} onChange={setBagages} oui={t.oui} non={t.non} />
                </div>
              ) : null}

              {erreur ? <p className="mt-3 text-sm text-red-700">{erreur}</p> : null}
              <button type="button" disabled={enCours || !arriveePrete} onClick={validerArrivee} className={cn(primaire, "mt-6")}>
                {t.continuer}
              </button>
            </div>
          ) : null}

          {etape === "fin" ? (
            <div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{t.finTitre}</h2>
              <p className="mt-2 text-[0.9375rem] leading-snug text-neutral-600">{t.finTexte}</p>
              <ul className="mt-5 divide-y divide-neutral-200 border border-neutral-900">
                {recap.length === 0 ? <li className="px-4 py-3 text-sm text-neutral-500">{t.rien}</li> : null}
                {recap.map((x) => (
                  <li key={x} className="flex items-center gap-2 px-4 py-3 text-sm">
                    <Check className="h-4 w-4 shrink-0 text-emerald-700" />
                    {x}
                  </li>
                ))}
              </ul>
              {ficheAFaire ? <p className="mt-4 text-sm font-medium text-red-700">{t.ficheRappel}</p> : null}
              {bagagesOui ? <p className="mt-2 text-sm text-neutral-700">{t.bagagesSuite}</p> : null}
              <button
                type="button"
                onClick={() => {
                  onFermer(true);
                  if (bagagesOui) versExtras();
                }}
                className={cn(primaire, "mt-6")}
              >
                {t.terminer}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
