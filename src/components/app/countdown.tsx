"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { nowInMorocco } from "@/lib/now";
import { dureeCourte } from "@/lib/echeance-documents";

// Même format que les délais des documents (« 3 j 14 h », « 13 h 51 », « 12 min ») : une seule
// façon d'écrire une durée sur l'accueil (2026-12-09).
function formatRemaining(ms: number) {
  return ms <= 0 ? null : dureeCourte(ms);
}

export function Countdown({ target, className }: { target: Date; className?: string }) {
  const [now, setNow] = useState(() => nowInMorocco());

  useEffect(() => {
    const interval = setInterval(() => setNow(nowInMorocco()), 30000);
    return () => clearInterval(interval);
  }, []);

  const diff = target.getTime() - now.getTime();
  const label = formatRemaining(diff);

  if (label === null) {
    return (
      <Badge variant="outline" className={cn("text-muted-foreground", className)} suppressHydrationWarning>
        En cours / passé
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className={className} suppressHydrationWarning>
      Dans {label}
    </Badge>
  );
}
