import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { AjoutAnnonces, BoutonAppel } from "@/components/app/connexion-formulaires";
import { clientParToken } from "@/lib/connexion-client-db";
import { avancement, consigneClient, ETAPES, rangEtape } from "@/lib/connexion-client-regles";

export const metadata: Metadata = { title: "Suivi de vos annonces", robots: { index: false } };
export const dynamic = "force-dynamic";

const PLATEFORME = { airbnb: "Airbnb", booking: "Booking.com", manuel: "Saisie manuelle" } as const;

export default async function PageSuivi({ params }: { params: Promise<{ token: string }> }) {
  const c = await clientParToken((await params).token);
  if (!c) notFound();
  const av = avancement(c.annonces);
  const attend = c.annonces.some((a) => a.etape === "attente_client");
  return (
    <main className="min-h-screen bg-white pb-16 text-[#222222]">
      <div className="mx-auto max-w-md space-y-6 px-4 pt-8">
        <span className="flex items-center gap-2"><Logo size={32} /><span className="text-base font-semibold text-[#660033]">Superhosts</span></span>
        <div>
          <h1 className="text-2xl font-semibold leading-tight">Bonjour {c.nom.split(" ")[0]}</h1>
          <p className="mt-1 text-[#6a6a6a]">{av.total === 0 ? "Ajoutez vos annonces pour commencer." : `${av.connectees} annonce${av.connectees > 1 ? "s" : ""} connectée${av.connectees > 1 ? "s" : ""} sur ${av.total}.`}</p>
          {av.total > 0 ? <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f1f1f1]"><div className="h-full bg-[#660033]" style={{ width: `${av.pourcentage}%` }} /></div> : null}
        </div>

        {c.annonces.map((a) => {
          const rang = rangEtape(a.etape);
          return (
            <section key={a.id} className="space-y-3 rounded-2xl border border-[#ebebeb] p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6a6a6a]">{PLATEFORME[a.plateforme]}</p>
                <p className="mt-0.5 break-all font-semibold">{a.titre ?? a.url ?? "Annonce"}</p>
              </div>
              <ol className="grid grid-cols-4 gap-1" aria-label="Avancement">
                {ETAPES.map((e, i) => (
                  <li key={e.id} className="text-center">
                    <span className={`mx-auto flex size-7 items-center justify-center rounded-full text-xs font-semibold ${i <= rang ? "bg-[#660033] text-white" : "bg-[#f1f1f1] text-[#929292]"}`}>{i < rang || a.etape === "connectee" ? <Check className="size-4" /> : i + 1}</span>
                    <span className={`mt-1 block text-[0.6875rem] leading-tight ${i === rang ? "font-semibold" : "text-[#6a6a6a]"}`}>{e.libelle}</span>
                  </li>
                ))}
              </ol>
              <p className="text-sm text-[#222222]">{consigneClient(a.plateforme, a.etape)}</p>
              {a.noteEquipe ? <p className="rounded-xl bg-[#f7f7f7] p-3 text-sm">{a.noteEquipe}</p> : null}
            </section>
          );
        })}

        {attend ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Une étape vous attend</h2>
            <p className="text-sm text-[#6a6a6a]">Le plus simple : un appel de 10 minutes. Vous vous connectez à votre compte, nous faisons le reste.</p>
            <BoutonAppel token={c.token} deja={Boolean(c.appelDemandeAt)} />
          </section>
        ) : null}

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Ajouter des annonces</h2>
          <AjoutAnnonces token={c.token} />
        </section>
      </div>
    </main>
  );
}
