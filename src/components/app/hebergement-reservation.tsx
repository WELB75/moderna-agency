"use client";

import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { envoyerDemandeHebergement } from "@/lib/actions/hebergement";

const champ = "h-12 w-full rounded-xl border border-[#dddddd] bg-white px-3 text-base text-[#222222]";

export function HebergementReservation(props: { villaId: string; arrivee: string; depart: string; code: string; voyageursInitial: number; capacite: number }) {
  const [envoi, lancer] = useTransition();
  const [erreur, setErreur] = useState<{ texte: string; champ?: string } | null>(null);
  const [fait, setFait] = useState(false);

  if (fait) {
    return (
      <div className="rounded-2xl bg-[#f7f7f7] p-5 text-center">
        <CheckCircle2 className="mx-auto size-8 text-[#660033]" />
        <p className="mt-2 text-lg font-semibold text-[#222222]">Demande envoyée</p>
        <p className="mt-1 text-sm text-[#6a6a6a]">Notre équipe confirme votre réservation très vite, avant tout paiement. Vous serez contacté par WhatsApp ou par e-mail.</p>
      </div>
    );
  }

  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErreur(null);
    lancer(async () => {
      const r = await envoyerDemandeHebergement({
        villaId: props.villaId,
        arrivee: props.arrivee,
        depart: props.depart,
        code: props.code,
        nom: String(f.get("nom") ?? ""),
        telephone: String(f.get("telephone") ?? ""),
        email: String(f.get("email") ?? ""),
        voyageurs: Number(f.get("voyageurs")),
        message: String(f.get("message") ?? ""),
        site: String(f.get("site") ?? ""),
      });
      if (r.ok) setFait(true);
      else setErreur({ texte: r.erreur, champ: r.champ });
    });
  }

  const err = (c: string) => (erreur?.champ === c ? " border-[#c13515]" : "");
  return (
    <form onSubmit={soumettre} className="space-y-3">
      <label className="block space-y-1 text-sm font-medium">Nom complet<input name="nom" autoComplete="name" required className={champ + err("nom")} /></label>
      <label className="block space-y-1 text-sm font-medium">WhatsApp ou téléphone<input name="telephone" type="tel" autoComplete="tel" inputMode="tel" className={champ + err("telephone")} /></label>
      <label className="block space-y-1 text-sm font-medium">E-mail<input name="email" type="email" autoComplete="email" className={champ + err("email")} /></label>
      <label className="block space-y-1 text-sm font-medium">Voyageurs<input name="voyageurs" type="number" inputMode="numeric" min={1} max={props.capacite} defaultValue={props.voyageursInitial} required className={champ + err("voyageurs")} /></label>
      <label className="block space-y-1 text-sm font-medium">Message (facultatif)<textarea name="message" rows={3} maxLength={1000} className="w-full rounded-xl border border-[#dddddd] bg-white px-3 py-2 text-base" /></label>
      <input name="site" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {erreur ? <p role="alert" className="text-sm text-[#c13515]">{erreur.texte}</p> : null}
      <button type="submit" disabled={envoi} className="h-12 w-full rounded-xl bg-[#660033] text-base font-semibold text-white disabled:opacity-60">{envoi ? "Envoi..." : "Envoyer la demande"}</button>
      <p className="text-center text-xs text-[#929292]">Aucun paiement maintenant. L&apos;équipe confirme d&apos;abord.</p>
    </form>
  );
}
