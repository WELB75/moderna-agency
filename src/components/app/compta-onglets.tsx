import { auth } from "@clerk/nextjs/server";
import Link from "@/components/app/link";
import { statutAcces } from "@/lib/acces";
import { estAdmin, menuVisible, normaliserRole } from "@/lib/acces-roles";
import { caisseSeuleDuCompte } from "@/lib/caisses-perso-acces";
import { ONGLETS_COMPTA } from "@/components/app/nav-items";

// Sous-onglets de l'espace Comptabilité (Kamel, 2026-12-30 : « un espace comptabilité cohérent avec
// la caisse aussi dedans »). Chaque compte ne voit que les onglets qu'il peut ouvrir.
export async function ComptaOnglets({ actif }: { actif: (typeof ONGLETS_COMPTA)[number]["href"] }) {
  const { userId } = await auth();
  const acces = userId ? await statutAcces(userId).catch(() => null) : null;
  const role = normaliserRole(acces?.role);
  // La caisse elle-même est réservée aux administrateurs et aux comptes qui ont leur caisse.
  const aUneCaisse = estAdmin(role) || Boolean(await caisseSeuleDuCompte());
  const onglets = ONGLETS_COMPTA.filter((o) => menuVisible(role, o.href) && (o.href !== "/caisse" || aUneCaisse));

  return (
    <nav className="flex gap-5 overflow-x-auto border-b border-border print:hidden" aria-label="Comptabilité">
      {onglets.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          aria-current={o.href === actif ? "page" : undefined}
          className={`-mb-px flex h-10 shrink-0 items-center whitespace-nowrap border-b-2 text-sm font-medium transition-colors ${o.href === actif ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
