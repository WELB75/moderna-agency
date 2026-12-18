"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Loader2, MessageCircle, Plane, PlaneLanding, PlaneTakeoff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { enregistrerNumeroVol, rafraichirVol } from "@/lib/actions/vols";
import type { VolReservation } from "@/lib/vols";
import { etatVol, hhmmFuseau, hhmmMaroc, LIBELLE_ETAT, libelleRetard, progressionVol, retardArriveeMin, retardDepartMin, type EtatVol } from "@/lib/vol-etat";
import { messageChauffeur, type LangueMessage } from "@/lib/message-chauffeur-vol";
import { CHAUFFEUR_TELEPHONE } from "@/lib/chauffeur";
import { useVolEnDirect } from "@/components/app/use-vol-en-direct";
import { TableauVol } from "@/components/app/tableau-vol";

const ETAPES: { cle: EtatVol[]; libelle: string }[] = [
  { cle: ["programme"], libelle: "Programmé" },
  { cle: ["decolle", "en_vol", "deroute"], libelle: "Décollé" },
  { cle: ["en_vol", "deroute"], libelle: "En vol" },
  { cle: ["atterri"], libelle: "Atterri" },
];
const RANG: Record<EtatVol, number> = { programme: 0, decolle: 1, en_vol: 2, deroute: 2, atterri: 3, annule: 0 };

function ilYa(iso: string | null, maintenant: number): string {
  if (!iso) return "";
  const s = Math.max(0, Math.round((maintenant - new Date(iso).getTime()) / 1000));
  if (s < 90) return "à l'instant";
  return `il y a ${Math.round(s / 60)} min`;
}

export function SuiviVol({ reservationId, clientNom, villaNom, nbVoyageurs, volInitial, arriveeIso }: {
  reservationId: string;
  clientNom: string;
  villaNom: string;
  nbVoyageurs: number | null;
  volInitial: VolReservation | null;
  arriveeIso: string;
}) {
  const { vol, setVol } = useVolEnDirect(reservationId, volInitial, new Date(arriveeIso).getTime());
  const [saisie, setSaisie] = useState(volInitial?.numero ?? "");
  const [charge, setCharge] = useState(false);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [langue, setLangue] = useState<LangueMessage>("fr");
  const [texteModifie, setTexteModifie] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const telChauffeur = useRef(CHAUFFEUR_TELEPHONE);

  useEffect(() => {
    const i = setInterval(() => setMaintenant(Date.now()), 15_000);
    return () => clearInterval(i);
  }, []);

  const d = vol?.donnees ?? null;
  const etat = d ? etatVol(d) : null;
  const p = d ? progressionVol(d, maintenant) : 0;
  const retardArr = d ? retardArriveeMin(d) : null;
  const retardDep = d ? retardDepartMin(d) : null;
  const enVol = etat === "en_vol" || etat === "decolle" || etat === "deroute";

  const texteAuto = useMemo(
    () => (vol ? messageChauffeur(langue, { client: clientNom, villa: villaNom, nbVoyageurs, numeroVol: vol.numero, vol: d }) : ""),
    [vol, d, langue, clientNom, villaNom, nbVoyageurs],
  );
  const texte = texteModifie ?? texteAuto;

  async function enregistrer() {
    setCharge(true);
    setErreurAction(null);
    try {
      const v = await enregistrerNumeroVol(reservationId, saisie);
      setVol(v);
      setTexteModifie(null);
    } catch (e) {
      setErreurAction(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setCharge(false);
    }
  }
  async function actualiser() {
    setCharge(true);
    try {
      const v = await rafraichirVol(reservationId, true);
      if (v) setVol(v);
    } finally {
      setCharge(false);
    }
  }
  async function copier() {
    await navigator.clipboard.writeText(texte);
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }
  function whatsapp() {
    const base = telChauffeur.current ? `https://wa.me/${telChauffeur.current}` : "https://wa.me/";
    window.open(`${base}?text=${encodeURIComponent(texte)}`, "_blank", "noopener");
  }

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm" aria-label="Suivi du vol">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Plane className="h-4 w-4 rotate-45 fill-current text-primary" />
          Suivi du vol
          {vol ? <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs font-medium">{vol.numero}</span> : null}
        </h2>
        {d ? (
          <button type="button" onClick={actualiser} disabled={charge} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
            <RefreshCw className={cn("h-3 w-3", charge && "animate-spin")} />
            Mis à jour {ilYa(vol?.majLe ?? d.recuLe, maintenant)}
          </button>
        ) : null}
      </div>

      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void enregistrer(); }}>
        <Input value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="Numéro de vol (ex. EJU6008)" className="h-10 max-w-60 font-mono uppercase" autoCapitalize="characters" />
        <Button type="submit" size="sm" disabled={charge} className="h-10">
          {charge ? <Loader2 className="h-4 w-4 animate-spin" /> : vol ? "Mettre à jour" : "Suivre ce vol"}
        </Button>
      </form>
      {erreurAction ? <p className="mt-2 text-sm text-destructive">{erreurAction}</p> : null}

      {vol && !d ? (
        <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
          {vol.erreur ?? "Vol pas encore visible chez FlightAware."} Il sera suivi automatiquement dès qu&apos;il apparaît (environ 2 jours avant l&apos;arrivée).
        </p>
      ) : null}

      {d && etat ? (
        <div className="mt-4">
          <TableauVol vol={d} numero={vol!.numero} className="mb-4" />
          {/* Piste : Hambourg à gauche, Marrakech à droite, l'avion suit le vrai avancement. */}
          <div className="flex items-end justify-between text-xs font-semibold tracking-[0.12em] text-muted-foreground">
            <span className="flex items-center gap-1"><PlaneTakeoff className="h-3.5 w-3.5" />{d.origine.iata}</span>
            <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] tracking-normal", etat === "atterri" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : etat === "annule" ? "bg-destructive/15 text-destructive" : enVol ? "bg-primary/15 text-primary dark:text-pink-300" : "bg-muted text-foreground")}>
              {enVol ? <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current align-middle" /> : null}
              {LIBELLE_ETAT[etat]}
            </span>
            <span className="flex items-center gap-1">{d.destination.iata}<PlaneLanding className="h-3.5 w-3.5" /></span>
          </div>
          <div className="relative mx-1 mt-1 h-12">
            <div className={cn("absolute left-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full", etat === "atterri" ? "bg-emerald-500/70" : "bg-primary/70 dark:bg-pink-300/70")} style={{ width: `${p * 100}%`, transition: "width 15s linear" }} />
            {etat !== "atterri" ? <div className="piste-vol-tirets absolute right-0 top-1/2 h-px -translate-y-1/2" style={{ left: `${p * 100}%` }} /> : null}
            <span className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-muted-foreground" />
            <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-background bg-muted-foreground" />
            <span className="absolute -translate-x-1/2" style={{ left: `${p * 100}%`, top: `calc(50% - ${Math.sin(Math.PI * p) * 14}px)`, transform: "translate(-50%, -50%)", transition: "left 15s linear, top 15s linear" }}>
              {enVol ? <span className="absolute inset-0 -m-1.5 animate-ping rounded-full bg-primary/25" /> : null}
              <Plane className={cn("relative h-6 w-6 rotate-45 fill-current drop-shadow", etat === "atterri" ? "text-emerald-600 dark:text-emerald-400" : etat === "annule" ? "text-destructive" : "piste-vol-avion text-primary dark:text-pink-300")} />
            </span>
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {d.origine.ville} vers {d.destination.ville}
            {enVol && d.position?.altitudeFt ? ` · ${Math.round((d.position.altitudeFt * 0.3048) / 100) * 100} m` : ""}
            {enVol && d.position?.vitesseKt ? ` · ${Math.round(d.position.vitesseKt * 1.852)} km/h` : ""}
            {d.avion ? ` · ${d.avion}` : ""}
          </p>

          {/* Les quatre étapes. */}
          <ol className="mt-3 grid grid-cols-4 gap-1 text-center text-[0.6875rem]">
            {ETAPES.map((e, i) => {
              const fait = etat !== "annule" && RANG[etat] >= i;
              return (
                <li key={e.libelle} className="flex flex-col items-center gap-1">
                  <span className={cn("h-1.5 w-full rounded-full", fait ? (etat === "atterri" ? "bg-emerald-500" : "bg-primary dark:bg-pink-300") : "bg-muted")} />
                  <span className={cn(fait ? "font-semibold text-foreground" : "text-muted-foreground")}>{e.libelle}</span>
                </li>
              );
            })}
          </ol>

          {/* Heures. */}
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border p-3">
              <p className="text-xs font-medium text-muted-foreground">Décollage de {d.origine.ville}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{hhmmFuseau(d.decolle ?? d.depReel ?? d.depEstime ?? d.depPrevu, d.origine.fuseau)}</p>
              <p className="text-xs text-muted-foreground">
                Prévu {hhmmFuseau(d.depPrevu, d.origine.fuseau)} (heure locale){d.terminalDepart ? ` · terminal ${d.terminalDepart}` : ""}
              </p>
              {retardDep !== null && Math.abs(retardDep) >= 5 ? <p className={cn("mt-1 text-xs font-medium", retardDep > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>{libelleRetard(retardDep)}</p> : null}
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs font-medium text-muted-foreground">{etat === "atterri" ? "Atterri à Marrakech" : "Arrivée à Marrakech"}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{hhmmMaroc(d.posee ?? d.arrReel ?? d.arrEstime ?? d.arrPrevu)}</p>
              <p className="text-xs text-muted-foreground">Prévu {hhmmMaroc(d.arrPrevu)} (heure du Maroc){d.terminalArrivee ? ` · terminal ${d.terminalArrivee}` : ""}</p>
              {retardArr !== null && Math.abs(retardArr) >= 5 ? <p className={cn("mt-1 text-xs font-medium", retardArr > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>{libelleRetard(retardArr)}</p> : <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">à l&apos;heure</p>}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Le client sort en général 20 à 40 minutes après l&apos;atterrissage.</p>
        </div>
      ) : null}

      {vol ? (
        <div className="mt-5 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Message pour le chauffeur</h3>
            <div className="inline-flex rounded-lg border p-0.5 text-xs">
              {(["fr", "ar"] as const).map((l) => (
                <button key={l} type="button" onClick={() => { setLangue(l); setTexteModifie(null); }} className={cn("rounded-md px-3 py-1.5 font-medium", langue === l ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                  {l === "fr" ? "Français" : "العربية (دارجة)"}
                </button>
              ))}
            </div>
          </div>
          <textarea value={texte} onChange={(e) => setTexteModifie(e.target.value)} dir={langue === "ar" ? "rtl" : "ltr"} rows={9} className="mt-2 w-full resize-y rounded-lg border bg-background p-3 text-sm leading-relaxed" />
          <p className="mt-1 text-xs text-muted-foreground">Le texte suit le vol : il change tout seul à chaque mise à jour tant que tu ne le modifies pas.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={whatsapp} className="h-10 gap-1.5"><MessageCircle className="h-4 w-4" />Ouvrir dans WhatsApp</Button>
            <Button type="button" size="sm" variant="outline" onClick={copier} className="h-10 gap-1.5">{copie ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copie ? "Copié" : "Copier"}</Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
