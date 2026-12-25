import { SidebarNav } from "@/components/app/sidebar-nav";
import { BottomNav } from "@/components/app/bottom-nav";
import { AppHeader } from "@/components/app/app-header";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { enregistrerConnexion } from "@/lib/journal";
import { statutAcces } from "@/lib/acces";
import { RoleProvider } from "@/components/app/role-provider";
import { TirerPourRecharger } from "@/components/app/tirer-pour-recharger";
import { clePubliqueVapid, notificationsDuCompte } from "@/lib/notifications";
import { perimetreDesEmails } from "@/lib/perimetre-logements";
import { peutRecevoir } from "@/lib/notifications-regles";
import { Suspense } from "react";
import { EcranLancement } from "@/components/app/ecran-lancement";
import { FilmLancement } from "@/components/app/film-lancement";

// Toutes les pages dépendent de données live (DB + session) : jamais de rendu statique.
export const dynamic = "force-dynamic";

// Écran de lancement (2026-12-21, Fouad) : les chargements ci-dessous (session, droits, journal,
// cloche) prennent un moment, surtout à l'ouverture de l'app installée. Sans cette limite
// <Suspense>, le serveur n'envoyait rien avant qu'ils soient finis (loading.tsx ne couvre pas le
// layout de son propre dossier) et l'iPhone restait sur un écran noir. Le fallback part tout de
// suite ; il ne s'affiche qu'à l'ouverture ou au rechargement complet, jamais en passant d'une page
// à l'autre (le layout reste alors en place).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FilmLancement />
      <Suspense fallback={<EcranLancement />}>
        <EspaceEquipe>{children}</EspaceEquipe>
      </Suspense>
    </>
  );
}

async function EspaceEquipe({ children }: { children: React.ReactNode }) {
  // Double contrôle (le premier est dans src/proxy.ts) : seuls les comptes de l'équipe voient le
  // back-office, voir src/lib/acces.ts.
  const { userId } = await auth();
  const acces = userId ? await statutAcces(userId).catch(() => null) : null;
  if (!acces?.autorise || !acces.role) redirect("/acces-refuse");
  // Journal : une ligne "connexion" par session (qui, quand, depuis quel appareil).
  await enregistrerConnexion();
  // Cloche (2026-12-18) : seulement pour les rôles qui reçoivent des notifications (équipe complète).
  const perimetre = perimetreDesEmails(acces.email ? [acces.email] : []);
  const notifications =
    userId && peutRecevoir(acces.role, perimetre, {})
      ? await Promise.all([notificationsDuCompte(userId, acces.role, perimetre), clePubliqueVapid()]).then(([n, clePublique]) => ({ ...n, clePublique }))
      : null;
  return (
    <RoleProvider role={acces.role}>
    <TirerPourRecharger />
    <div className="espace-admin relative flex min-h-screen flex-1 bg-muted/40">
      <SidebarNav />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <AppHeader notifications={notifications} />
        {/* overflow-x-clip (pas hidden) : coupe les débordements horizontaux sans faire de <main>
            un conteneur de défilement, sinon les en-têtes collants (jours de l'accueil) ne
            collent plus. */}
        <main className="min-w-0 flex-1 overflow-x-clip pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <div className="mx-auto w-full max-w-7xl min-w-0 p-4 md:p-6">{children}</div>
        </main>
      </div>
      <BottomNav />
    </div>
    {/* Le lancement s'efface en fondu par-dessus l'app qui vient d'arriver. */}
    <EcranLancement sortie />
    </RoleProvider>
  );
}
