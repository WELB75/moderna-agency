import type { Metadata } from "next";
import { Logo } from "@/components/app/logo";
import { CopierLienBouton } from "@/components/app/copier-lien-bouton";
import { HebergementCarte, type EtatOffre } from "@/components/app/hebergement-carte";
import { hebergementsPublies } from "@/lib/hebergement-db";
import { offrePourSejour } from "@/lib/hebergement-recherche";
import { correspond, lireFiltres, OPTIONS_HEBERGEMENT, REMISE_DIRECT_POURCENTAGE, verifierSejour } from "@/lib/hebergement-regles";
import { pourcentageCodeValide } from "@/lib/actions/hebergement";
import { nowInMorocco } from "@/lib/now";

export const metadata: Metadata = {
  title: "Villas et appartements à Marrakech : réservez en direct",
  description: "Réservez directement, sans frais Airbnb ni Booking : -20 % d'office.",
};
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
const un = (p: Params, k: string) => (Array.isArray(p[k]) ? p[k]![0] : p[k]) as string | undefined;

export default async function PageHebergements({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const filtres = lireFiltres(p);
  const aujourdhui = nowInMorocco().toISOString().slice(0, 10);
  const arrivee = un(p, "arrivee");
  const depart = un(p, "depart");
  const sejour = verifierSejour(arrivee, depart, aujourdhui);
  const promo = await pourcentageCodeValide(un(p, "code"));

  const tous = await hebergementsPublies();
  const retenus = tous.filter((h) => correspond(h, filtres));

  // Avec des dates : seuls les logements libres sont affichés, avec leur prix.
  const offres = new Map<string, EtatOffre>();
  let liste = retenus;
  if (sejour.ok) {
    const res = await Promise.all(retenus.map(async (h) => [h.id, await offrePourSejour(h.id, arrivee!, depart!, sejour.nuits, promo.pourcentage)] as const));
    for (const [id, o] of res) offres.set(id, o);
    liste = retenus.filter((h) => {
      const o = offres.get(h.id);
      return !o || !o.verifie || o.disponible;
    });
  }

  const query = (() => {
    const q = new URLSearchParams();
    if (sejour.ok) {
      q.set("arrivee", arrivee!);
      q.set("depart", depart!);
    }
    if (filtres.voyageurs) q.set("voyageurs", String(filtres.voyageurs));
    if (promo.code) q.set("code", promo.code);
    const s = q.toString();
    return s ? `?${s}` : "";
  })();

  const champ = "h-12 w-full rounded-xl border border-[#dddddd] bg-white px-3 text-base text-[#222222]";
  return (
    <main className="min-h-screen bg-white pb-16 text-[#222222]">
      <header className="border-b border-[#ebebeb]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="flex items-center gap-2"><Logo size={32} /><span className="text-base font-semibold text-[#660033]">Superhosts</span></span>
          <CopierLienBouton libelle="Partager" />
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 pt-6">
        <p className="inline-block rounded-full bg-[#660033] px-3 py-1 text-xs font-semibold text-white">-{REMISE_DIRECT_POURCENTAGE} % d&apos;office</p>
        <h1 className="mt-3 text-2xl font-semibold leading-tight sm:text-3xl">Villas et appartements à Marrakech</h1>
        <p className="mt-2 text-[#6a6a6a]">Réservez en direct : pas de frais Airbnb ni Booking, c&apos;est {REMISE_DIRECT_POURCENTAGE} % moins cher que sur les plateformes.</p>

        <form method="get" className="mt-6 space-y-4 rounded-2xl border border-[#ebebeb] p-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm font-medium">Arrivée<input type="date" name="arrivee" defaultValue={arrivee ?? ""} min={aujourdhui} className={champ} /></label>
            <label className="space-y-1 text-sm font-medium">Départ<input type="date" name="depart" defaultValue={depart ?? ""} min={aujourdhui} className={champ} /></label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1 text-sm font-medium">Voyageurs<input type="number" inputMode="numeric" name="voyageurs" min={1} max={40} defaultValue={filtres.voyageurs ?? ""} className={champ} /></label>
            <label className="space-y-1 text-sm font-medium">Chambres min.<input type="number" inputMode="numeric" name="chambres" min={1} max={20} defaultValue={filtres.chambresMin ?? ""} className={champ} /></label>
            <label className="space-y-1 text-sm font-medium">Type
              <select name="type" defaultValue={filtres.type ?? ""} className={champ}>
                <option value="">Tous</option>
                <option value="villa">Villa</option>
                <option value="appartement">Appartement</option>
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Options</legend>
            <div className="flex flex-wrap gap-2">
              {OPTIONS_HEBERGEMENT.map((o) => (
                <label key={o.id} className="cursor-pointer">
                  <input type="checkbox" name="opt" value={o.id} defaultChecked={filtres.options?.includes(o.id)} className="peer sr-only" />
                  <span className="inline-flex h-10 items-center rounded-full border border-[#dddddd] px-4 text-sm peer-checked:border-[#660033] peer-checked:bg-[#660033] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#660033]">{o.libelle}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block space-y-1 text-sm font-medium">Code promo (facultatif)<input name="code" defaultValue={un(p, "code") ?? ""} autoCapitalize="characters" className={champ} /></label>
          {un(p, "code") && !promo.code ? <p className="text-sm text-[#c13515]">Ce code n&apos;est pas valable ou a expiré.</p> : null}
          {promo.code ? <p className="text-sm text-[#660033]">Code {promo.code} appliqué : -{promo.pourcentage} % en plus.</p> : null}
          {arrivee && depart && !sejour.ok ? <p className="text-sm text-[#c13515]">Vérifiez vos dates : le départ doit être après l&apos;arrivée.</p> : null}
          <button type="submit" className="h-12 w-full rounded-xl bg-[#660033] text-base font-semibold text-white active:opacity-90">Rechercher</button>
        </form>
      </section>

      <section className="mx-auto max-w-5xl px-4 pt-8">
        <p className="mb-4 text-sm text-[#6a6a6a]">{liste.length} hébergement{liste.length > 1 ? "s" : ""}{sejour.ok ? ` disponible${liste.length > 1 ? "s" : ""} pour ${sejour.nuits} nuit${sejour.nuits > 1 ? "s" : ""}` : ""}</p>
        {liste.length === 0 ? (
          <p className="rounded-2xl bg-[#f7f7f7] p-6 text-center text-[#6a6a6a]">Aucun hébergement ne correspond. Essayez d&apos;autres dates ou retirez un filtre.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {liste.map((h) => <HebergementCarte key={h.id} h={h} offre={offres.get(h.id) ?? null} query={query} />)}
          </div>
        )}
      </section>
    </main>
  );
}
