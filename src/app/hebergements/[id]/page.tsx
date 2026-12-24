import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BedDouble, Check, Users } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { CopierLienBouton } from "@/components/app/copier-lien-bouton";
import { HebergementGalerie } from "@/components/app/hebergement-galerie";
import { HebergementSejour, type EtatSejour } from "@/components/app/hebergement-sejour";
import { HebergementConfirmation } from "@/components/app/hebergement-confirmation";
import { paiementSiteActif } from "@/lib/caution/stripe";
import { hebergementPublie } from "@/lib/hebergement-db";
import { prixPlancher } from "@/lib/hebergement-calendrier";
import { calendrierPublic } from "@/lib/hebergement-calendrier-db";
import { offrePourSejour } from "@/lib/hebergement-recherche";
import { OPTIONS_HEBERGEMENT, pourcentageEconomie, verifierSejour } from "@/lib/hebergement-regles";
import { pourcentageCodeValide } from "@/lib/actions/hebergement";
import { nowInMorocco } from "@/lib/now";

export const dynamic = "force-dynamic";
const euro = (n: number) => `${n.toLocaleString("fr-FR")} €`;

// Contact des voyageurs : le villa manager pour les villas, la ligne de l'agence pour les
// appartements (mêmes numéros que la page de caution et l'espace voyageur).
const WHATSAPP = { villa: "https://wa.me/33768907966", appartement: "https://wa.me/212668730909" } as const;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const h = await hebergementPublie((await params).id);
  if (!h) return { title: "Hébergement" };
  const titre = `${h.nom} : réservez en direct`;
  const description = h.resume ? h.resume.slice(0, 160) : "Réservez directement, sans frais Airbnb ni Booking.";
  return { title: titre, description, openGraph: { title: titre, description, images: h.photo ? [{ url: h.photo }] : undefined } };
}

export default async function PageHebergement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const h = await hebergementPublie(id);
  if (!h) notFound();

  const sejour = verifierSejour(q.arrivee, q.depart, nowInMorocco().toISOString().slice(0, 10));
  const [promo, calendrier] = await Promise.all([pourcentageCodeValide(q.code), calendrierPublic()]);
  const offre = sejour.ok ? await offrePourSejour(h.id, q.arrivee!, q.depart!, sejour.nuits, promo.pourcentage) : null;
  const retourParams = new URLSearchParams();
  for (const k of ["arrivee", "depart", "voyageurs", "code"] as const) if (q[k]) retourParams.set(k, q[k]!);
  const retour = retourParams.toString();
  const photos = [h.photo, ...h.galerie].filter((u, i, a): u is string => Boolean(u) && a.indexOf(u) === i);
  const demande = Number(q.voyageurs);
  const voyageurs = Math.max(1, Math.min(h.capacite, Number.isInteger(demande) && demande > 0 ? demande : 2));
  const logement = calendrier.logements.find((l) => l.id === h.id) ?? null;

  const etat: EtatSejour = !sejour.ok || !offre
    ? { etat: "sans-dates" }
    : offre.tropCourt
      ? { etat: "trop-court" }
      : offre.verifie && !offre.disponible
        ? { etat: "indisponible" }
        : offre.prix
          ? { etat: "prix", plateforme: offre.prix.plateforme, total: offre.prix.total, economie: pourcentageEconomie(offre.prix), promo: offre.prix.promo > 0 ? `code ${promo.code} : -${euro(offre.prix.promo)}` : null, verifie: offre.verifie }
          : { etat: "sur-demande" };

  return (
    <main className="min-h-screen bg-white pb-28 text-[#222222] sm:pb-16">
      <header className="border-b border-[#ebebeb]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2.5">
          <Link href={`/hebergements${retour ? `?${retour}` : ""}`} className="-ml-2 inline-flex h-11 items-center gap-2 rounded-full px-2 text-sm font-semibold active:bg-[#f4f4f4]"><ArrowLeft className="size-5" />Hébergements</Link>
          <CopierLienBouton chemin={`/hebergements/${h.id}`} libelle="Partager" />
        </div>
      </header>

      <div className="mx-auto max-w-3xl">
        <HebergementGalerie photos={photos} nom={h.nom} />

        <section className="space-y-4 px-4 pt-5">
          <div>
            <p className="text-sm font-medium text-[#660033]">{h.type === "villa" ? "Villa" : "Appartement"} à Marrakech</p>
            <h1 className="mt-1 text-[1.625rem] font-semibold leading-tight sm:text-3xl">{h.nom}</h1>
            <p className="mt-2 flex items-center gap-4 text-[0.9375rem] text-[#6a6a6a]">
              <span className="inline-flex items-center gap-1.5"><BedDouble className="size-4" />{h.chambres} chambre{h.chambres > 1 ? "s" : ""}</span>
              <span className="inline-flex items-center gap-1.5"><Users className="size-4" />jusqu&apos;à {h.capacite} voyageurs</span>
            </p>
          </div>
          {h.resume ? <p className="whitespace-pre-line leading-relaxed">{h.resume}</p> : null}
          {h.options.length > 0 ? (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[#f0f0f0] pt-4 text-[0.9375rem]">
              {h.options.map((o) => <li key={o} className="flex items-center gap-2"><Check className="size-4 shrink-0 text-[#660033]" />{OPTIONS_HEBERGEMENT.find((x) => x.id === o)?.libelle}</li>)}
            </ul>
          ) : null}
        </section>

        {q.paiement === "annule" ? (
          <p role="status" className="mx-4 mt-6 rounded-2xl border border-[#e2e2e2] bg-[#fafafa] px-4 py-3 text-sm text-[#222222]">Paiement annulé : rien n&apos;a été débité et vos dates ne sont pas encore réservées.</p>
        ) : null}
        {q.paiement === "ok" && q.cs ? <HebergementConfirmation cs={q.cs} villaId={h.id} whatsapp={WHATSAPP[h.type]} /> : (
        <HebergementSejour
          key={`${q.arrivee ?? ""}|${q.depart ?? ""}|${voyageurs}`}
          villaId={h.id}
          nom={h.nom}
          capacite={h.capacite}
          whatsapp={WHATSAPP[h.type]}
          debut={calendrier.debut}
          jours={calendrier.jours}
          logement={logement}
          arrivee={sejour.ok ? q.arrivee! : ""}
          depart={sejour.ok ? q.depart! : ""}
          nuits={sejour.ok ? sejour.nuits : 0}
          voyageurs={voyageurs}
          code={promo.code ?? ""}
          retour={retour}
          plancher={logement ? prixPlancher(logement) : null}
          sejour={etat}
          paiementActif={paiementSiteActif()}
        />
        )}
        <div className="mt-8 flex justify-center opacity-60"><Logo size={28} /></div>
      </div>
    </main>
  );
}
