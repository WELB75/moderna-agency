"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { reserverHebergement } from "@/lib/actions/hebergement";
import { drapeau, numeroComplet, PAYS, PAYS_AUTRES, PAYS_FREQUENTS, paysParLangue, type Pays } from "@/lib/pays-indicatifs";

// Demande de réservation (Kamel, 2026-12-23) : nom, téléphone avec le drapeau et l'indicatif du
// pays, e-mail, message facultatif. À l'envoi, le logo Superhosts s'envole dans les nuages.
// Kamel, 2026-12-25 : quand le paiement en ligne est possible (`paiement`), cet envol mène à la page
// de paiement Stripe ; une fois payé, le logo repart vers les étoiles (hebergement-envol-etoiles).
// Sinon, simple demande : l'envol ramène à la liste et l'équipe confirme ensuite.

const champ = "h-12 w-full rounded-xl border bg-white px-3 text-base text-[#222222] outline-none focus:border-[#660033]";
const DUREE_ENVOL_MS = 3400;
const DUREE_VERS_PAIEMENT_MS = 3000;

function Nuage({ className, style }: { className: string; style: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 120 60" aria-hidden className={`heb-envol-nuage absolute top-0 ${className}`} style={style}>
      <path d="M28 52a19 19 0 1 1 7-36.7A27 27 0 0 1 86 20a16.5 16.5 0 1 1 4 32z" fill="#fff" />
    </svg>
  );
}

const NUAGES: { className: string; style: React.CSSProperties }[] = [
  { className: "left-[4%] w-40 opacity-95", style: { animation: "heb-nuage 2.6s linear -0.4s infinite", ["--heb-dx" as string]: "-6vw" } },
  { className: "right-[2%] w-56 opacity-90", style: { animation: "heb-nuage 3.4s linear -1.9s infinite", ["--heb-dx" as string]: "8vw" } },
  { className: "left-[30%] w-28 opacity-80", style: { animation: "heb-nuage 2.1s linear -1.1s infinite", ["--heb-dx" as string]: "4vw" } },
  { className: "right-[26%] w-36 opacity-85", style: { animation: "heb-nuage 2.9s linear -2.5s infinite", ["--heb-dx" as string]: "-5vw" } },
  { className: "left-[-8%] w-64 opacity-90", style: { animation: "heb-nuage 3.8s linear -3.1s infinite", ["--heb-dx" as string]: "10vw" } },
];

export function EnvolDemande({ versPaiement = false }: { versPaiement?: boolean }) {
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = avant; };
  }, []);
  return (
    <div className="fixed inset-0 z-[80] animate-[heb-voile_.3s_ease-out] overflow-hidden bg-gradient-to-b from-[#bfe0f7] via-[#e4f2fb] to-white" role="status" aria-live="assertive">
      {NUAGES.map((n, k) => <Nuage key={k} {...n} />)}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="heb-envol-logo drop-shadow-[0_18px_30px_rgba(102,0,51,0.35)]" style={{ animation: "heb-envol 2.7s cubic-bezier(.45,.05,.3,1) both" }}><Logo size={96} /></div>
      </div>
      <div className="absolute inset-x-0 top-[46%] z-10 px-8 text-center" style={{ animation: "heb-merci 3s ease-out both" }}>
        <p className="text-2xl font-semibold text-[#222222]">{versPaiement ? "Direction le paiement" : "Demande envoyée"}</p>
        <p className="mx-auto mt-2 max-w-xs text-[0.9375rem] leading-snug text-[#4a4a4a]">{versPaiement ? "La page de paiement sécurisée s'ouvre." : "Notre équipe vous répond très vite. Aucun paiement pour l'instant."}</p>
      </div>
    </div>
  );
}

function Telephone({ erreur }: { erreur: boolean }) {
  const [pays, setPays] = useState<Pays>(PAYS[0]);
  const [sansImage, setSansImage] = useState(false);
  const [numero, setNumero] = useState("");
  // Pays probable d'après la langue du téléphone ; le voyageur peut toujours le changer.
  useEffect(() => { setPays(paysParLangue(navigator.languages ?? [navigator.language])); }, []);
  const option = (p: Pays) => <option key={p.iso} value={p.iso}>{drapeau(p.iso)} {p.nom} (+{p.indicatif})</option>;
  return (
    <div className={`flex h-12 overflow-hidden rounded-xl border bg-white focus-within:border-[#660033] ${erreur ? "border-[#c13515]" : "border-[#dddddd]"}`}>
      <div className="relative flex shrink-0 items-center gap-1.5 border-r border-[#ebebeb] bg-[#fafafa] pl-3 pr-2">
        {sansImage ? (
          <span className="text-xl leading-none" aria-hidden>{drapeau(pays.iso)}</span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`https://flagcdn.com/w40/${pays.iso.toLowerCase()}.png`} alt="" width={24} height={18} onError={() => setSansImage(true)} className="h-[1.125rem] w-6 rounded-[3px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" />
        )}
        <span className="text-base font-medium tabular-nums text-[#222222]">+{pays.indicatif}</span>
        <ChevronDown className="size-4 text-[#6a6a6a]" />
        <select aria-label="Pays et indicatif" value={pays.iso} onChange={(e) => setPays(PAYS.find((p) => p.iso === e.target.value) ?? PAYS[0])} className="absolute inset-0 size-full cursor-pointer opacity-0">
          <optgroup label="Les plus fréquents">{PAYS_FREQUENTS.map(option)}</optgroup>
          <optgroup label="Tous les pays">{PAYS_AUTRES.map(option)}</optgroup>
        </select>
      </div>
      <input type="tel" inputMode="tel" autoComplete="tel-national" required value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="6 12 34 56 78" aria-label="Numéro de téléphone" className="min-w-0 flex-1 bg-transparent px-3 text-base text-[#222222] outline-none placeholder:text-[#b0b0b0]" />
      <input type="hidden" name="telephone" value={numeroComplet(pays.indicatif, numero)} />
    </div>
  );
}

export function HebergementReservation(props: { villaId: string; arrivee: string; depart: string; code: string; voyageurs: number; retour: string; paiement?: boolean; total?: number }) {
  const router = useRouter();
  const [envoi, lancer] = useTransition();
  const [erreur, setErreur] = useState<{ texte: string; champ?: string } | null>(null);
  const [envol, setEnvol] = useState(false);
  const [urlPaiement, setUrlPaiement] = useState<string | null>(null);

  // Après l'envol, retour à l'écran de base : la liste, avec un rappel « Demande envoyée ».
  useEffect(() => {
    if (!envol) return;
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => router.push(`/hebergements?${props.retour ? `${props.retour}&` : ""}envoye=1`), calme ? 2200 : DUREE_ENVOL_MS);
    return () => clearTimeout(t);
  }, [envol, router, props.retour]);

  // Paiement en ligne : même envol, puis la page de paiement Stripe.
  useEffect(() => {
    if (!urlPaiement) return;
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => window.location.assign(urlPaiement), calme ? 1200 : DUREE_VERS_PAIEMENT_MS);
    return () => clearTimeout(t);
  }, [urlPaiement]);

  // Bouton « retour » du navigateur depuis Stripe : la page revient telle quelle, on retire l'envol.
  useEffect(() => {
    const revenu = (e: PageTransitionEvent) => { if (e.persisted) setUrlPaiement(null); };
    window.addEventListener("pageshow", revenu);
    return () => window.removeEventListener("pageshow", revenu);
  }, []);

  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErreur(null);
    lancer(async () => {
      const r = await reserverHebergement({
        villaId: props.villaId,
        arrivee: props.arrivee,
        depart: props.depart,
        code: props.code,
        nom: String(f.get("nom") ?? ""),
        telephone: String(f.get("telephone") ?? ""),
        email: String(f.get("email") ?? ""),
        voyageurs: props.voyageurs,
        message: String(f.get("message") ?? ""),
        site: String(f.get("site") ?? ""),
      }).catch(() => ({ ok: false as const, erreur: "Envoi impossible. Vérifiez votre connexion et réessayez.", champ: undefined }));
      if (r.ok && "url" in r) setUrlPaiement(r.url);
      else if (r.ok) setEnvol(true);
      else setErreur({ texte: r.erreur, champ: r.champ });
    });
  }

  const bord = (c: string) => (erreur?.champ === c ? " border-[#c13515]" : " border-[#dddddd]");
  return (
    <>
      <form onSubmit={soumettre} className="space-y-3.5">
        <label className="block space-y-1.5 text-sm font-medium text-[#222222]">Nom complet<input name="nom" autoComplete="name" required minLength={2} className={champ + bord("nom")} /></label>
        <div className="space-y-1.5 text-sm font-medium text-[#222222]">
          <span>Téléphone (WhatsApp de préférence)</span>
          <Telephone erreur={erreur?.champ === "telephone"} />
        </div>
        <label className="block space-y-1.5 text-sm font-medium text-[#222222]">E-mail<input name="email" type="email" autoComplete="email" inputMode="email" required className={champ + bord("email")} /></label>
        <label className="block space-y-1.5 text-sm font-medium text-[#222222]">Message <span className="font-normal text-[#929292]">(facultatif)</span><textarea name="message" rows={3} maxLength={1000} className="w-full rounded-xl border border-[#dddddd] bg-white px-3 py-2.5 text-base outline-none focus:border-[#660033]" /></label>
        <input name="site" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        {erreur ? <p role="alert" className="text-sm font-medium text-[#c13515]">{erreur.texte}</p> : null}
        <button type="submit" disabled={envoi || envol || urlPaiement !== null} className="h-[3.25rem] w-full rounded-2xl bg-[#660033] text-base font-semibold text-white transition-opacity active:opacity-90 disabled:opacity-60">
          {urlPaiement ? "Ouverture du paiement..." : envoi ? "Un instant..." : props.paiement ? `Réserver et payer${props.total ? ` ${Math.round(props.total).toLocaleString("fr-FR")} €` : ""}` : "Envoyer la demande"}
        </button>
        <p className="text-center text-xs text-[#6a6a6a]">
          {props.paiement ? "Paiement sécurisé par carte. Votre réservation est confirmée tout de suite." : "Aucun paiement maintenant : notre équipe confirme d'abord votre séjour."}
        </p>
      </form>
      {envol || urlPaiement ? <EnvolDemande versPaiement={urlPaiement !== null} /> : null}
    </>
  );
}
