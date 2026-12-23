"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ajouterAnnoncesClient, creerEspaceClient, demanderAppelClient } from "@/lib/actions/connexion-client";

const champ = "h-12 w-full rounded-xl border border-[#dddddd] bg-white px-3 text-base text-[#222222]";
const zone = "w-full rounded-xl border border-[#dddddd] bg-white px-3 py-2 text-base text-[#222222]";
const AIDE = "Un lien Airbnb ou Booking.com par ligne, ou le nom du logement si vous n'avez pas d'annonce.";

export function FormulaireCreation() {
  const router = useRouter();
  const [envoi, lancer] = useTransition();
  const [erreur, setErreur] = useState<{ texte: string; champ?: string } | null>(null);
  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErreur(null);
    lancer(async () => {
      const r = await creerEspaceClient({
        nom: String(f.get("nom") ?? ""), societe: String(f.get("societe") ?? ""), email: String(f.get("email") ?? ""),
        telephone: String(f.get("telephone") ?? ""), annonces: String(f.get("annonces") ?? ""), site: String(f.get("site") ?? ""),
      });
      if (r.ok) router.push(`/connecter/${r.token}`);
      else setErreur({ texte: r.erreur, champ: r.champ });
    });
  }
  const bord = (c: string) => (erreur?.champ === c ? " border-[#c13515]" : "");
  return (
    <form onSubmit={soumettre} className="space-y-3">
      <label className="block space-y-1 text-sm font-medium">Votre nom<input name="nom" autoComplete="name" required className={champ + bord("nom")} /></label>
      <label className="block space-y-1 text-sm font-medium">Société (facultatif)<input name="societe" autoComplete="organization" className={champ} /></label>
      <label className="block space-y-1 text-sm font-medium">E-mail<input name="email" type="email" autoComplete="email" required className={champ + bord("email")} /></label>
      <label className="block space-y-1 text-sm font-medium">WhatsApp ou téléphone<input name="telephone" type="tel" inputMode="tel" autoComplete="tel" required className={champ + bord("telephone")} /></label>
      <label className="block space-y-1 text-sm font-medium">Vos annonces<textarea name="annonces" rows={5} className={zone} placeholder="https://www.airbnb.com/rooms/123456&#10;https://www.booking.com/hotel/ma/..." /><span className="block text-xs font-normal text-[#6a6a6a]">{AIDE}</span></label>
      <input name="site" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {erreur ? <p role="alert" className="text-sm text-[#c13515]">{erreur.texte}</p> : null}
      <button type="submit" disabled={envoi} className="h-12 w-full rounded-xl bg-[#660033] text-base font-semibold text-white disabled:opacity-60">{envoi ? "Création..." : "Créer mon espace"}</button>
    </form>
  );
}

export function AjoutAnnonces({ token }: { token: string }) {
  const router = useRouter();
  const [envoi, lancer] = useTransition();
  const [refusees, setRefusees] = useState<string[]>([]);
  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const texte = String(new FormData(form).get("annonces") ?? "");
    lancer(async () => {
      const r = await ajouterAnnoncesClient(token, texte);
      setRefusees(r.refusees);
      if (r.ok && r.refusees.length === 0) form.reset();
      router.refresh();
    });
  }
  return (
    <form onSubmit={soumettre} className="space-y-3">
      <textarea name="annonces" rows={3} className={zone} placeholder="Un lien ou un nom par ligne" required />
      <p className="text-xs text-[#6a6a6a]">{AIDE}</p>
      {refusees.length > 0 ? <p role="alert" className="text-sm text-[#c13515]">Lien non reconnu : {refusees.join(", ")}</p> : null}
      <button type="submit" disabled={envoi} className="h-11 w-full rounded-xl border border-[#222222] text-sm font-semibold disabled:opacity-60">{envoi ? "Ajout..." : "Ajouter"}</button>
    </form>
  );
}

export function BoutonAppel({ token, deja }: { token: string; deja: boolean }) {
  const router = useRouter();
  const [envoi, lancer] = useTransition();
  if (deja) return <p className="rounded-xl bg-[#f7f7f7] p-3 text-sm">Appel demandé : nous vous contactons très vite.</p>;
  return (
    <button type="button" disabled={envoi} onClick={() => lancer(async () => { await demanderAppelClient(token); router.refresh(); })} className="h-12 w-full rounded-xl bg-[#660033] text-base font-semibold text-white disabled:opacity-60">
      {envoi ? "Envoi..." : "Réserver un appel de 10 minutes"}
    </button>
  );
}
