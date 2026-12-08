import Link from "next/link";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";

// Raccourci vers la maintenance du logement, au moment de l'arrivée ou du départ.
export function BoutonMaintenance({ villaId }: { villaId: string }) {
  return (
    <Button asChild variant="outline" className="w-full rounded-xl py-5">
      <Link href={`/maintenance?villa=${villaId}`}>
        <Wrench className="h-4 w-4" />
        Maintenance
      </Link>
    </Button>
  );
}
