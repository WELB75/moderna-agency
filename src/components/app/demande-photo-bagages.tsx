"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { upload } from "@/lib/storage/client";
import { enregistrerPhotoBagages } from "@/lib/actions/demandes-message";

// Photo des bagages arrivés à la villa : l'équipe la prend à la réception, le voyageur la voit
// dans son espace (Kamel, 2026-12-07 : « une photo des bagages arrivés à la villa, visible depuis
// l'application »).
export function DemandePhotoBagages({ id, photoUrl }: { id: string; photoUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [, startTransition] = useTransition();

  async function choisir(fichier: File | undefined) {
    if (!fichier) return;
    setEnvoi(true);
    try {
      const ext = fichier.type === "image/png" ? "png" : fichier.type === "image/webp" ? "webp" : "jpg";
      const { url } = await upload(`bagages/${id}-${Date.now()}.${ext}`, fichier, { access: "public", handleUploadUrl: "/api/blob/upload" });
      await enregistrerPhotoBagages(id, url);
      toast.success("Photo enregistrée, le voyageur la voit dans son espace.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setEnvoi(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" onChange={(e) => choisir(e.target.files?.[0])} />
      {photoUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt="Bagages arrivés à la villa" className="h-16 w-16 rounded-md border object-cover" />
          <Button type="button" variant="outline" size="sm" disabled={envoi} onClick={() => input.current?.click()}>
            <Camera className="mr-1.5 h-4 w-4" /> Remplacer la photo
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => startTransition(() => enregistrerPhotoBagages(id, null))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" size="sm" disabled={envoi} onClick={() => input.current?.click()}>
          <Camera className="mr-1.5 h-4 w-4" /> {envoi ? "Envoi…" : "Photo des bagages arrivés"}
        </Button>
      )}
    </div>
  );
}
