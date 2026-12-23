"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { importerPhotosHebergement } from "@/lib/actions/hebergement";

// Photos de la vitrine : reprises de l'annonce Airbnb du logement et copiées chez nous. Si Airbnb
// ne répond pas, on peut coller le lien de l'annonce ou les liens des photos, un par ligne.
export function HebergementPhotosImport({ villaId, nbPhotos, airbnb }: { villaId: string; nbPhotos: number; airbnb: boolean }) {
  const router = useRouter();
  const [attente, lancer] = useTransition();
  const [source, setSource] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);

  function importer() {
    setRetour(null);
    lancer(async () => {
      const r = await importerPhotosHebergement(villaId, source).catch(() => ({ ok: false as const, erreur: "Import impossible. Réessayez." }));
      setRetour(r.ok ? { ok: true, texte: `${r.nombre} photos importées.` } : { ok: false, texte: r.erreur });
      if (r.ok) { setSource(""); router.refresh(); }
      else setOuvert(true);
    });
  }

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Photos de la vitrine : {nbPhotos > 0 ? nbPhotos : "aucune"}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOuvert((o) => !o)}>Coller des liens</Button>
          <Button type="button" size="sm" disabled={attente || (!airbnb && !source.trim())} onClick={importer}>{attente ? "Import en cours..." : "Actualiser depuis Airbnb"}</Button>
        </div>
      </div>
      {ouvert ? <textarea value={source} onChange={(e) => setSource(e.target.value)} rows={3} placeholder="Lien de l'annonce Airbnb, ou liens des photos (un par ligne)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" /> : null}
      {!airbnb && !ouvert ? <p className="text-xs text-muted-foreground">Première fois : collez le lien de l&apos;annonce Airbnb. Ensuite, un clic suffit.</p> : null}
      {retour ? <p role="status" className={`text-sm ${retour.ok ? "text-emerald-700" : "text-red-700"}`}>{retour.texte}</p> : null}
    </div>
  );
}
