import type { Metadata } from "next";
import { Logo } from "@/components/app/logo";
import { FormulaireCreation } from "@/components/app/connexion-formulaires";

export const metadata: Metadata = { title: "Connecter vos annonces", robots: { index: false } };

export default function PageConnecter() {
  return (
    <main className="min-h-screen bg-white pb-16 text-[#222222]">
      <div className="mx-auto max-w-md px-4 pt-8">
        <span className="flex items-center gap-2"><Logo size={32} /><span className="text-base font-semibold text-[#660033]">Superhosts</span></span>
        <h1 className="mt-6 text-2xl font-semibold leading-tight">Connectez vos annonces Airbnb et Booking.com</h1>
        <p className="mt-2 text-[#6a6a6a]">Donnez-nous vos annonces. Nous nous occupons de la liaison, et vous suivez l&apos;avancement ici.</p>
        <div className="mt-6"><FormulaireCreation /></div>
      </div>
    </main>
  );
}
