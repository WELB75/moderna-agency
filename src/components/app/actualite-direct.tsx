"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Tient « Actualité » à jour sans recharger : toutes les 30 s (page visible seulement), on demande
// la signature de ce qui se passe côté voyageurs ; si elle a changé, le tableau de bord se relit.
export function ActualiteDirect({ signature }: { signature: string }) {
  const router = useRouter();
  const connue = useRef(signature);
  useEffect(() => {
    connue.current = signature;
  }, [signature]);
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/actualite", { cache: "no-store" });
        if (!res.ok) return;
        const { signature: s } = (await res.json()) as { signature: string };
        if (s && s !== connue.current) {
          connue.current = s;
          router.refresh();
        }
      } catch {
        // hors ligne : on réessaie au tour suivant
      }
    }, 30_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
