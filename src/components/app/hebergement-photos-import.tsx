"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { importerPhotosHebergement, retirerPhotoHebergement } from "@/lib/actions/hebergement";

// Photos de la vitrine : reprises de l'annonce Airbnb du logement et copiées chez nous. Si Airbnb
// ne répond pas, on peut coller le lien de l'annonce ou les liens des photos, un par ligne.
export function HebergementPhotosImport({ villaId, nbPhotos, photos, airbnb }: { villaId: string; nbPhotos: number; photos: string[]; airbnb: boolean }) {
  const router = useRouter();
  const [attente, lancer] = useTransition();
  const [source, setSource] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [gestion, setGestion] = useState(false);

  // Retirer une photo qui n'a rien à faire là (autre logement, doublon) : elle disparaît de la vitrine.
  function retirer(url: string, numero: number) {
    setRetour(null);
    lancer(async () => {
      const r = await retirerPhotoHebergement(villaId, url).catch(() => ({ ok: false, restantes: 0 }));
      setRetour(r.ok ? { ok: true, texte: `Photo ${numero} retirée.` } : { ok: false, texte: "Retrait impossible. Réessayez." });
      if (r.ok) router.refresh();
    });
  }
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
          {photos.length > 0 ? <Button type="button" variant="outline" size="sm" onClick={() => setGestion((g) => !g)}>{gestion ? "Fermer" : "Voir et retirer"}</Button> : null}
          <Button type="button" variant="outline" size="sm" onClick={() => setOuvert((o) => !o)}>Coller des liens</Button>
          <Button type="button" size="sm" disabled={attente || (!airbnb && !source.trim())} onClick={importer}>{attente ? "Import en cours..." : "Actualiser depuis Airbnb"}</Button>
        </div>
      </div>
      {ouvert ? <textarea value={source} onChange={(e) => setSource(e.target.value)} rows={3} placeholder="Lien de l'annonce Airbnb, ou liens des photos (un par ligne)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" /> : null}
      {!airbnb && !ouvert ? <p className="text-xs text-muted-foreground">Première fois : collez le lien de l&apos;annonce Airbnb. Ensuite, un clic suffit.</p> : null}
      {gestion ? (
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
          {photos.map((u, k) => (
            <div key={u} className="relative aspect-square overflow-hidden rounded-md bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={`Photo ${k + 1}`} loading="lazy" decoding="async" className="size-full object-cover" />
              <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[0.625rem] font-medium text-white">{k + 1}</span>
              <button type="button" disabled={attente} onClick={() => retirer(u, k + 1)} aria-label={`Retirer la photo ${k + 1}`} className="absolute right-1 top-1 inline-flex size-7 items-center justify-center rounded-full bg-white/95 text-red-700 shadow disabled:opacity-50"><X className="size-4" /></button>
            </div>
          ))}
        </div>
      ) : null}
      {retour ? <p role="status" className={`text-sm ${retour.ok ? "text-emerald-700" : "text-red-700"}`}>{retour.texte}</p> : null}
    </div>
  );
}
