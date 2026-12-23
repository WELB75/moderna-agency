import type { Metadata } from "next";
import { Logo } from "@/components/app/logo";
import { CopierLienBouton } from "@/components/app/copier-lien-bouton";
import { HebergementExplorateur } from "@/components/app/hebergement-explorateur";
import { hebergementsPublies } from "@/lib/hebergement-db";
import { calendrierPublic } from "@/lib/hebergement-calendrier-db";
import { lireFiltres, REMISE_DIRECT_POURCENTAGE } from "@/lib/hebergement-regles";
import { nowInMorocco } from "@/lib/now";

const TITRE = "Villas et appartements à Marrakech : réservez en direct";
const DESCRIPTION = "Réservez directement, sans frais Airbnb ni Booking : -20 % d'office.";

export async function generateMetadata(): Promise<Metadata> {
  // Image d'aperçu du lien partagé (WhatsApp, Instagram) : la première photo de la vitrine.
  const photo = (await hebergementsPublies().catch(() => [])).find((h) => h.photo)?.photo;
  return { title: TITRE, description: DESCRIPTION, openGraph: { title: TITRE, description: DESCRIPTION, images: photo ? [{ url: photo }] : undefined } };
}
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
const un = (p: Params, k: string) => ((Array.isArray(p[k]) ? p[k]![0] : p[k]) as string | undefined) ?? "";

export default async function PageHebergements({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const filtres = lireFiltres(p);
  const [tous, calendrier] = await Promise.all([hebergementsPublies(), calendrierPublic()]);
  const hebergements = tous.map((h) => ({ id: h.id, type: h.type, nom: h.nom, resume: h.resume, chambres: h.chambres, capacite: h.capacite, options: h.options, photos: [h.photo, ...h.galerie].filter((u, i, a): u is string => Boolean(u) && a.indexOf(u) === i).slice(0, 8) }));
  return (
    <main className="min-h-screen bg-white text-[#222222]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pb-1 pt-3">
        <span className="flex items-center gap-2"><Logo size={28} /><span className="text-[0.9375rem] font-semibold text-[#660033]">Superhosts</span></span>
        <CopierLienBouton libelle="Partager" />
      </header>
      <section className="mx-auto max-w-6xl px-4 pb-3 pt-2">
        <h1 className="text-[1.375rem] font-semibold leading-tight sm:text-3xl">Villas et appartements à Marrakech</h1>
        <p className="mt-1.5 text-sm text-[#6a6a6a]"><span className="mr-1.5 inline-block rounded-full bg-[#660033] px-2.5 py-0.5 text-xs font-semibold text-white">-{REMISE_DIRECT_POURCENTAGE} %</span>En direct, sans frais Airbnb ni Booking.</p>
      </section>
      <HebergementExplorateur
        hebergements={hebergements}
        calendrier={calendrier}
        envoye={un(p, "envoye") === "1"}
        aujourdhui={nowInMorocco().toISOString().slice(0, 10)}
        initial={{ arrivee: un(p, "arrivee"), depart: un(p, "depart"), voyageurs: filtres.voyageurs ? String(filtres.voyageurs) : "", code: un(p, "code"), type: filtres.type ?? "", options: filtres.options ?? [] }}
      />
    </main>
  );
}
