import { addMonths, format, isSameMonth } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/app/link";
import { Button } from "@/components/ui/button";
import { lienStatistiques, type TypeStats } from "@/lib/logement-stats";

// Flèches de mois de la page Statistiques : changer de mois (et donc d'année) recalcule toute la page.
export function StatistiquesNavMois({
  annee,
  mois,
  type,
  maintenant,
}: {
  annee: number;
  mois: number;
  type: TypeStats;
  maintenant: Date;
}) {
  const affiche = new Date(annee, mois, 1);
  const lien = (d: Date) => lienStatistiques({ annee: d.getFullYear(), mois: d.getMonth(), type });
  return (
    <div className="flex items-center gap-2">
      {isSameMonth(affiche, maintenant) ? null : (
        <Button asChild variant="ghost" size="sm">
          <Link href={lien(maintenant)} scroll={false}>
            Aujourd&apos;hui
          </Link>
        </Button>
      )}
      <Button asChild variant="outline" size="icon">
        <Link href={lien(addMonths(affiche, -1))} scroll={false} aria-label="Mois précédent">
          <ChevronLeft className="h-4 w-4" />
        </Link>
      </Button>
      <span className="min-w-36 text-center text-sm font-medium first-letter:uppercase">
        {format(affiche, "MMMM yyyy", { locale: fr })}
      </span>
      <Button asChild variant="outline" size="icon">
        <Link href={lien(addMonths(affiche, 1))} scroll={false} aria-label="Mois suivant">
          <ChevronRight className="h-4 w-4" />
        </Link>
      </Button>
    </div>
  );
}
