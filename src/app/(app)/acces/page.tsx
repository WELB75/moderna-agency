import { auth } from "@clerk/nextjs/server";
import Link from "@/components/app/link";
import { KeyRound, MessageCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { AccesEquipeGestion } from "@/components/app/acces-equipe";
import { statutAcces } from "@/lib/acces";
import { listerAcces, listerLogementsPourAcces } from "@/lib/actions/acces";

export const dynamic = "force-dynamic";

// Page Accès (2026-10-21) : qui peut ouvrir le back-office. Un compte inconnu qui se connecte
// apparaît ici "en attente" (il ne voit que /acces-refuse) jusqu'à ce qu'un administrateur le
// valide. Réservée aux administrateurs (Kamel et Fouad), voir src/lib/acces.ts.
export default async function AccesPage() {
  const { userId } = await auth();
  const moi = userId ? await statutAcces(userId) : null;

  if (!moi || moi.role !== "admin") {
    return (
      <div className="space-y-6">
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Accès</h1>
        <Card>
          <CardContent className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
            <KeyRound className="h-5 w-5 shrink-0" />
            Cette page est réservée aux administrateurs (Kamel et Fouad).
          </CardContent>
        </Card>
      </div>
    );
  }

  const [lignes, logements] = await Promise.all([listerAcces(), listerLogementsPourAcces()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Accès</h1>
        <p className="text-sm text-muted-foreground">
          Comptes qui peuvent ouvrir le back-office. Un nouveau compte reste bloqué tant qu&apos;il n&apos;est pas autorisé ici.
        </p>
      </div>
      <AccesEquipeGestion lignes={lignes} moiEmail={moi.email} logements={logements} />
      <p className="text-xs text-muted-foreground">
        Rôles : administrateur (tout + cette page), manager (tout le back-office), prestataire (le terrain : tableau de bord, calendrier, ménages, états des lieux, maintenance, sécurité,
        tutos), propriétaire (son espace et ses logements uniquement).
      </p>
      <Link
        href="/acces/whatsapp"
        className="flex items-center gap-3 rounded-lg border border-border p-4 text-sm transition-colors hover:bg-muted"
      >
        <MessageCircle className="h-5 w-5 shrink-0 text-muted-foreground" />
        <span>
          <span className="font-medium">WhatsApp de l&apos;agence</span>
          <span className="block text-muted-foreground">Connecter le +212 6 68 73 09 09 à la boîte Messages.</span>
        </span>
      </Link>
    </div>
  );
}
