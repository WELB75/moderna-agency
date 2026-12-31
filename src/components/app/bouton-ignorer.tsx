"use client";

import { Button } from "@/components/ui/button";

// Ferme une tâche sans la faire : confirmation d'abord, car rien ne permet de la rouvrir.
export function BoutonIgnorer({ libelle }: { libelle: string }) {
  return (
    <Button
      type="submit"
      variant="ghost"
      size="sm"
      className="text-muted-foreground"
      onClick={(e) => {
        if (!window.confirm(`Ignorer cette tâche sans la faire ?\n\n${libelle}\n\nElle ne pourra pas être rouverte.`)) e.preventDefault();
      }}
    >
      Ignorer
    </Button>
  );
}
