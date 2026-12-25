"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CircleAlert, LoaderCircle, MessageCircle } from "lucide-react";
import { EnvolEtoiles } from "@/components/app/hebergement-envol-etoiles";
import { confirmerPaiementReservation } from "@/lib/actions/hebergement";
import type { EtatPaiementReservation } from "@/lib/hebergement-paiement";

// Retour du voyageur après la page de paiement Stripe : on confirme côté serveur (même traitement
// que le webhook), puis on affiche le résultat. Tant que Stripe n'a pas fini, on réessaie quelques
// secondes ; au-delà, le voyageur est renvoyé vers WhatsApp plutôt que laissé sans réponse.

const jour = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const ESSAIS = 8;

// L'envol vers les étoiles ne se joue qu'une fois par paiement (pas à chaque rechargement).
function premierPassage(cs: string): boolean {
  try {
    const cle = `heb-etoiles-${cs}`;
    if (sessionStorage.getItem(cle)) return false;
    sessionStorage.setItem(cle, "1");
  } catch {
    // stockage bloqué (navigation privée) : on joue l'animation
  }
  return true;
}

export function HebergementConfirmation(props: { cs: string; villaId: string; whatsapp: string }) {
  const [etat, setEtat] = useState<EtatPaiementReservation | null>(null);
  const [essai, setEssai] = useState(0);
  const [etoiles, setEtoiles] = useState(false);

  useEffect(() => {
    let actif = true;
    let suite: ReturnType<typeof setTimeout> | undefined;
    confirmerPaiementReservation(props.cs)
      .catch(() => ({ etat: "en_attente" }) as EtatPaiementReservation)
      .then((r) => {
        if (!actif) return;
        setEtat(r);
        if (r.etat === "confirmee" && premierPassage(props.cs)) setEtoiles(true);
        if (r.etat === "en_attente" && essai < ESSAIS) suite = setTimeout(() => setEssai((n) => n + 1), 2500);
      });
    return () => {
      actif = false;
      if (suite) clearTimeout(suite);
    };
  }, [props.cs, essai]);

  const whatsapp = (
    <a href={props.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#222222] text-base font-semibold text-[#222222] active:bg-[#f7f7f7]">
      <MessageCircle className="size-5" />Écrire sur WhatsApp
    </a>
  );
  const cadre = "mx-4 mt-8 rounded-3xl border border-[#ebebeb] p-5 shadow-[0_6px_24px_rgba(0,0,0,0.06)]";

  if (!etat || (etat.etat === "en_attente" && essai < ESSAIS)) {
    return (
      <section className={cadre} role="status" aria-live="polite">
        <p className="flex items-center gap-3 text-base font-semibold text-[#222222]"><LoaderCircle className="size-5 animate-spin text-[#660033]" />Confirmation de votre paiement...</p>
        <p className="mt-2 text-sm text-[#6a6a6a]">Ne fermez pas cette page, cela prend quelques secondes.</p>
      </section>
    );
  }
  if (etat.etat === "confirmee") {
    return (
      <>
      {etoiles ? <EnvolEtoiles onFin={() => setEtoiles(false)} /> : null}
      <section className={cadre} role="status" aria-live="polite">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-[#f7e9f0] text-[#660033]"><CalendarCheck className="size-6" /></span>
        <h2 className="mt-3 text-xl font-semibold text-[#222222]">Réservation confirmée</h2>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-[#222222]">{etat.villaNom}, du {jour(etat.arrivee)} au {jour(etat.depart)}.</p>
        <p className="mt-1 text-sm text-[#6a6a6a]">Paiement reçu : {etat.totalEur.toLocaleString("fr-FR")} €. Notre équipe vous écrit très vite pour préparer votre arrivée.</p>
        <div className="mt-5 space-y-2.5">
          {etat.reservationId ? <Link href={`/sejour/${etat.reservationId}`} className="inline-flex h-[3.25rem] w-full items-center justify-center rounded-2xl bg-[#660033] text-base font-semibold text-white active:opacity-90">Ouvrir mon espace séjour</Link> : null}
          {whatsapp}
        </div>
      </section>
      </>
    );
  }
  if (etat.etat === "indisponible") {
    return (
      <section className={cadre} role="alert">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-[#fdecea] text-[#c13515]"><CircleAlert className="size-6" /></span>
        <h2 className="mt-3 text-xl font-semibold text-[#222222]">Ces dates viennent d&apos;être réservées</h2>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-[#222222]">Votre carte n&apos;a pas été débitée. Choisissez d&apos;autres dates, ou écrivez-nous : on vous trouve une solution.</p>
        <div className="mt-5 space-y-2.5">
          <Link href={`/hebergements/${props.villaId}`} className="inline-flex h-[3.25rem] w-full items-center justify-center rounded-2xl bg-[#660033] text-base font-semibold text-white active:opacity-90">Choisir d&apos;autres dates</Link>
          {whatsapp}
        </div>
      </section>
    );
  }
  return (
    <section className={cadre} role="alert">
      <h2 className="text-xl font-semibold text-[#222222]">Paiement non confirmé pour l&apos;instant</h2>
      <p className="mt-1 text-[0.9375rem] leading-relaxed text-[#222222]">Nous n&apos;avons pas encore reçu la confirmation de votre banque. Ne payez pas une deuxième fois : écrivez-nous, on vérifie tout de suite.</p>
      <div className="mt-5">{whatsapp}</div>
    </section>
  );
}
