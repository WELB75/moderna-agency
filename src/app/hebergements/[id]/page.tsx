import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BedDouble, Users } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { CopierLienBouton } from "@/components/app/copier-lien-bouton";
import { HebergementReservation } from "@/components/app/hebergement-reservation";
import { hebergementPublie } from "@/lib/hebergement-db";
import { offrePourSejour } from "@/lib/hebergement-recherche";
import { OPTIONS_HEBERGEMENT, pourcentageEconomie, verifierSejour } from "@/lib/hebergement-regles";
import { pourcentageCodeValide } from "@/lib/actions/hebergement";
import { nowInMorocco } from "@/lib/now";

export const dynamic = "force-dynamic";
const euro = (n: number) => `${n.toLocaleString("fr-FR")} €`;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const h = await hebergementPublie((await params).id);
  return { title: h ? `${h.nom} : réservez en direct` : "Hébergement" };
}

export default async function PageHebergement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const h = await hebergementPublie(id);
  if (!h) notFound();

  const sejour = verifierSejour(q.arrivee, q.depart, nowInMorocco().toISOString().slice(0, 10));
  const promo = await pourcentageCodeValide(q.code);
  const offre = sejour.ok ? await offrePourSejour(h.id, q.arrivee!, q.depart!, sejour.nuits, promo.pourcentage) : null;
  const retour = new URLSearchParams(Object.entries(q).filter(([, v]) => typeof v === "string") as [string, string][]).toString();
  const photos = [h.photo, ...h.galerie].filter((u, i, a): u is string => Boolean(u) && a.indexOf(u) === i);
  const voyageurs = Number(q.voyageurs);

  return (
    <main className="min-h-screen bg-white pb-16 text-[#222222]">
      <header className="border-b border-[#ebebeb]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href={`/hebergements${retour ? `?${retour}` : ""}`} className="inline-flex h-10 items-center gap-2 text-sm font-medium"><ArrowLeft className="size-4" />Tous les hébergements</Link>
          <CopierLienBouton chemin={`/hebergements/${h.id}`} libelle="Partager" />
        </div>
      </header>

      <div className="mx-auto max-w-3xl">
        {photos.length > 0 ? (
          <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pt-4 [scrollbar-width:none]">
            {photos.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt={h.nom} className="aspect-[4/3] w-[85%] shrink-0 snap-center rounded-2xl object-cover sm:w-[60%]" loading="lazy" />
            ))}
          </div>
        ) : null}

        <section className="space-y-4 px-4 pt-5">
          <p className="inline-block rounded-full bg-[#f7f7f7] px-3 py-1 text-xs font-semibold">{h.type === "villa" ? "Villa" : "Appartement"} à Marrakech</p>
          <h1 className="text-2xl font-semibold leading-tight sm:text-3xl">{h.nom}</h1>
          <p className="flex items-center gap-4 text-[#6a6a6a]">
            <span className="inline-flex items-center gap-1.5"><BedDouble className="size-4" />{h.chambres} chambre{h.chambres > 1 ? "s" : ""}</span>
            <span className="inline-flex items-center gap-1.5"><Users className="size-4" />jusqu&apos;à {h.capacite} voyageurs</span>
          </p>
          {h.resume ? <p className="whitespace-pre-line leading-relaxed">{h.resume}</p> : null}
          {h.options.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {h.options.map((o) => <span key={o} className="rounded-full border border-[#dddddd] px-3 py-1.5 text-sm">{OPTIONS_HEBERGEMENT.find((x) => x.id === o)?.libelle}</span>)}
            </div>
          ) : null}
        </section>

        <section className="mx-4 mt-8 rounded-2xl border border-[#ebebeb] p-4">
          {!sejour.ok ? (
            <form method="get" className="space-y-3">
              <h2 className="text-lg font-semibold">Vos dates</h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-sm font-medium">Arrivée<input type="date" name="arrivee" required className="h-12 w-full rounded-xl border border-[#dddddd] px-3 text-base" /></label>
                <label className="space-y-1 text-sm font-medium">Départ<input type="date" name="depart" required className="h-12 w-full rounded-xl border border-[#dddddd] px-3 text-base" /></label>
              </div>
              {q.code ? <input type="hidden" name="code" value={q.code} /> : null}
              <button type="submit" className="h-12 w-full rounded-xl bg-[#660033] text-base font-semibold text-white">Voir le prix</button>
            </form>
          ) : offre?.verifie && !offre.disponible ? (
            <div className="space-y-3">
              <p className="font-semibold">Ces dates ne sont pas disponibles.</p>
              <Link href={`/hebergements/${h.id}${q.code ? `?code=${q.code}` : ""}`} className="inline-flex h-11 items-center rounded-xl border border-[#222222] px-4 text-sm font-semibold">Changer de dates</Link>
            </div>
          ) : offre?.prix ? (
            <div className="space-y-4">
              <div>
                <p className="text-sm text-[#6a6a6a]">Du {q.arrivee!.split("-").reverse().join("/")} au {q.depart!.split("-").reverse().join("/")} · {sejour.nuits} nuit{sejour.nuits > 1 ? "s" : ""}</p>
                <p className="mt-1">
                  <span className="text-[#929292] line-through">{euro(offre.prix.plateforme)}</span>{" "}
                  <span className="text-2xl font-semibold">{euro(offre.prix.total)}</span>
                </p>
                <p className="mt-1 text-sm font-medium text-[#660033]">
                  -{pourcentageEconomie(offre.prix)} % : pas de frais Airbnb ni Booking
                  {offre.prix.promo > 0 ? ` · code ${promo.code} : -${euro(offre.prix.promo)}` : ""}
                </p>
                {!offre.verifie ? <p className="mt-1 text-xs text-[#929292]">Disponibilité confirmée par l&apos;équipe après votre demande.</p> : null}
              </div>
              <HebergementReservation villaId={h.id} arrivee={q.arrivee!} depart={q.depart!} code={promo.code ?? ""} voyageursInitial={Math.min(h.capacite, Number.isInteger(voyageurs) && voyageurs > 0 ? voyageurs : 2)} capacite={h.capacite} />
            </div>
          ) : (
            <p className="text-[#6a6a6a]">Prix sur demande pour ces dates : écrivez-nous sur WhatsApp.</p>
          )}
        </section>
        <div className="mt-8 flex justify-center opacity-60"><Logo size={28} /></div>
      </div>
    </main>
  );
}
