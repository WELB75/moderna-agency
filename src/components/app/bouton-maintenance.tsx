import Link from "@/components/app/link";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";

// Raccourci vers la maintenance du logement, au moment de l'arrivée ou du départ.
// 2026-12-09 (Kamel : « les boutons d'actions […] rendre tout clair ») : ce raccourci était une
// barre pleine largeur aussi visible que « Valider le check-in ». Il rejoint les outils du bas de
// carte (Prolonger, Corriger l'heure), dans le même style discret : une seule action principale
// par carte.
export function BoutonMaintenance({ villaId }: { villaId: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground sm:h-6">
      <Link href={`/maintenance?villa=${villaId}`}>
        <Wrench className="h-3.5 w-3.5" />
        Maintenance
      </Link>
    </Button>
  );
}
