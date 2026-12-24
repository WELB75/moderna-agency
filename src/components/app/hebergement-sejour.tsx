"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MessageCircle, Pencil } from "lucide-react";
import { HebergementCalendrier } from "@/components/app/hebergement-calendrier";
import { HebergementReservation } from "@/components/app/hebergement-reservation";
import type { CalendrierLogement } from "@/lib/hebergement-calendrier";

// Bloc « Votre séjour » d'une fiche : dates et voyageurs modifiables en un clic (même calendrier
// que la recherche, avec les prix de ce logement), prix direct, formulaire de demande, et sur
// téléphone une barre fixe en bas pour ne jamais chercher le bouton.

const euro = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;
const jourLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const jourCourt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

export type EtatSejour =
  | { etat: "sans-dates" }
  | { etat: "indisponible" }
  | { etat: "trop-court" }
  | { etat: "sur-demande" }
  | { etat: "prix"; plateforme: number; total: number; economie: number; promo: string | null; verifie: boolean };

export function HebergementSejour(props: {
  villaId: string;
  nom: string;
  capacite: number;
  whatsapp: string;
  debut: string;
  jours: number;
  logement: CalendrierLogement | null;
  arrivee: string;
  depart: string;
  nuits: number;
  voyageurs: number;
  code: string;
  retour: string;
  plancher: number | null;
  sejour: EtatSejour;
  // Paiement en ligne réglé (compte Stripe relié) : proposé si la disponibilité est vérifiée en direct.
  paiementActif?: boolean;
}) {
  const router = useRouter();
  const [calendrier, setCalendrier] = useState(false);
  const [attente, lancer] = useTransition();
  const [formulaireVisible, setFormulaireVisible] = useState(false);
  const formulaire = useRef<HTMLDivElement>(null);
  const s = props.sejour;
  const avecDates = s.etat !== "sans-dates";
  const paiement = Boolean(props.paiementActif) && s.etat === "prix" && s.verifie;

  // La barre du bas s'efface dès que le formulaire est à l'écran.
  useEffect(() => {
    const el = formulaire.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setFormulaireVisible(e.isIntersecting), { rootMargin: "0px 0px -35% 0px" });
    o.observe(el);
    return () => o.disconnect();
  }, [s.etat]);

  function valider(c: { arrivee: string; depart: string; voyageurs: number }) {
    setCalendrier(false);
    const q = new URLSearchParams();
    if (c.arrivee && c.depart) { q.set("arrivee", c.arrivee); q.set("depart", c.depart); }
    q.set("voyageurs", String(c.voyageurs));
    if (props.code) q.set("code", props.code);
    lancer(() => router.replace(`/hebergements/${props.villaId}?${q}`, { scroll: false }));
  }

  const messageWhatsapp = `Bonjour, je suis intéressé par ${props.nom}${avecDates ? ` du ${jourLong(props.arrivee)} au ${jourLong(props.depart)}` : ""}, pour ${props.voyageurs} voyageur${props.voyageurs > 1 ? "s" : ""}.`;
  const lienWhatsapp = `${props.whatsapp}?text=${encodeURIComponent(messageWhatsapp)}`;
  const boutonWhatsapp = (
    <a href={lienWhatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#222222] text-base font-semibold text-[#222222] active:bg-[#f7f7f7]">
      <MessageCircle className="size-5" />Écrire sur WhatsApp
    </a>
  );

  return (
    <>
      <section id="sejour" className={`mx-4 mt-8 scroll-mt-4 rounded-3xl border border-[#ebebeb] p-4 shadow-[0_6px_24px_rgba(0,0,0,0.06)] transition-opacity sm:p-5 ${attente ? "opacity-60" : ""}`} aria-busy={attente}>
        <h2 className="text-lg font-semibold text-[#222222]">Votre séjour</h2>
        {avecDates ? (
          <button type="button" onClick={() => setCalendrier(true)} className="mt-3 flex min-h-14 w-full items-center gap-3 rounded-2xl border border-[#e2e2e2] bg-white px-3 py-2 text-left active:bg-[#f7f7f7]">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f7e9f0] text-[#660033]"><CalendarDays className="size-[1.125rem]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-semibold text-[#222222]">{jourCourt(props.arrivee)} → {jourCourt(props.depart)}</span>
              <span className="block truncate text-xs text-[#6a6a6a]">{props.nuits} nuit{props.nuits > 1 ? "s" : ""} · {props.voyageurs} voyageur{props.voyageurs > 1 ? "s" : ""}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#660033]"><Pencil className="size-3.5" />Modifier</span>
          </button>
        ) : (
          <p className="mt-1 text-sm text-[#6a6a6a]">Le prix de chaque nuit est affiché dans le calendrier.</p>
        )}

        {attente ? <p className="mt-4 text-sm text-[#6a6a6a]">Calcul du prix...</p> : null}
        {!attente && s.etat === "sans-dates" ? (
          <button type="button" onClick={() => setCalendrier(true)} className="mt-4 inline-flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl bg-[#660033] text-base font-semibold text-white active:opacity-90"><CalendarDays className="size-5" />Choisir mes dates</button>
        ) : null}
        {!attente && s.etat === "indisponible" ? (
          <div className="mt-4 space-y-3">
            <p className="font-semibold text-[#222222]">Ces dates ne sont plus disponibles.</p>
            <button type="button" onClick={() => setCalendrier(true)} className="h-12 w-full rounded-2xl bg-[#660033] text-base font-semibold text-white active:opacity-90">Choisir d&apos;autres dates</button>
          </div>
        ) : null}
        {!attente && s.etat === "trop-court" ? (
          <div className="mt-4 space-y-3">
            <p className="font-semibold text-[#222222]">Séjour de 2 nuits minimum.</p>
            <button type="button" onClick={() => setCalendrier(true)} className="h-12 w-full rounded-2xl bg-[#660033] text-base font-semibold text-white active:opacity-90">Modifier mes dates</button>
          </div>
        ) : null}
        {!attente && s.etat === "sur-demande" ? (
          <div className="mt-4 space-y-3">
            <p className="text-[#222222]">Prix sur demande pour ces dates : écrivez-nous, on vous répond tout de suite.</p>
            {boutonWhatsapp}
          </div>
        ) : null}
        {!attente && s.etat === "prix" ? (
          <div className="mt-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-sm text-[#929292] line-through">{euro(s.plateforme)}</p>
                <p className="text-[1.75rem] font-semibold leading-none text-[#222222]">{euro(s.total)}</p>
              </div>
              {s.economie > 0 ? <span className="rounded-full bg-[#660033] px-3 py-1 text-sm font-semibold text-white">-{s.economie} %</span> : null}
            </div>
            <p className="mt-2 text-sm font-medium text-[#660033]">En direct, sans frais Airbnb ni Booking{s.promo ? ` · ${s.promo}` : ""}</p>
            {!s.verifie ? <p className="mt-1 text-xs text-[#929292]">Disponibilité confirmée par l&apos;équipe après votre demande.</p> : null}
            <div ref={formulaire} id="demande" className="mt-5 scroll-mt-4 border-t border-[#f0f0f0] pt-5">
              <h3 className="mb-3 text-base font-semibold text-[#222222]">Vos coordonnées</h3>
              <HebergementReservation villaId={props.villaId} arrivee={props.arrivee} depart={props.depart} code={props.code} voyageurs={props.voyageurs} retour={props.retour} paiement={paiement} total={s.total} />
            </div>
          </div>
        ) : null}
      </section>

      {/* Barre fixe, téléphone seulement : le prix et le bouton restent sous le pouce. */}
      {!formulaireVisible && !calendrier ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#ebebeb] bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              {s.etat === "prix" ? (
                <>
                  <p className="text-lg font-semibold leading-tight text-[#222222]">{euro(s.total)} <span className="text-sm font-normal text-[#929292] line-through">{euro(s.plateforme)}</span></p>
                  <p className="truncate text-xs text-[#6a6a6a]">{props.nuits} nuit{props.nuits > 1 ? "s" : ""} · {paiement ? "paiement par carte" : "aucun paiement maintenant"}</p>
                </>
              ) : props.plancher != null ? (
                <>
                  <p className="text-lg font-semibold leading-tight text-[#222222]">dès {euro(props.plancher)} <span className="text-sm font-normal text-[#6a6a6a]">la nuit</span></p>
                  <p className="truncate text-xs text-[#6a6a6a]">En direct, sans frais de plateforme</p>
                </>
              ) : <p className="text-sm font-medium text-[#222222]">{props.nom}</p>}
            </div>
            {s.etat === "prix" ? (
              <button type="button" onClick={() => document.getElementById("demande")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="h-12 shrink-0 rounded-2xl bg-[#660033] px-6 text-base font-semibold text-white active:opacity-90">{paiement ? "Réserver" : "Demander"}</button>
            ) : (
              <button type="button" onClick={() => setCalendrier(true)} className="h-12 shrink-0 rounded-2xl bg-[#660033] px-5 text-base font-semibold text-white active:opacity-90">{avecDates ? "Changer de dates" : "Choisir mes dates"}</button>
            )}
          </div>
        </div>
      ) : null}

      {calendrier ? (
        <HebergementCalendrier
          onFermer={() => setCalendrier(false)}
          onValider={valider}
          debut={props.debut}
          jours={props.jours}
          logements={props.logement ? [props.logement] : []}
          arrivee={avecDates ? props.arrivee : ""}
          depart={avecDates ? props.depart : ""}
          voyageurs={props.voyageurs}
          capaciteMax={props.capacite}
          libelle="Voir le prix"
          unique
        />
      ) : null}
    </>
  );
}
