"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ajouterPiece, modifierVoyageurs } from "@/lib/actions/voyageurs-reservation";
import { analyzePassportImage } from "@/lib/actions/gendarmerie-import";

// Photo réduite avant l'envoi (les photos de téléphone dépassent la taille acceptée).
async function reduire(fichier: File): Promise<File> {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, 1600 / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, "image/jpeg", 0.8));
  return blob ? new File([blob], "piece.jpg", { type: "image/jpeg" }) : fichier;
}

function Compteur({ libelle, valeur, min, onChange }: { libelle: string; valeur: number; min: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{libelle}</span>
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" size="icon" aria-label={`Moins (${libelle})`} disabled={valeur <= min} onClick={() => onChange(valeur - 1)}>
          <Minus className="h-4 w-4" />
        </Button>
        <span className="w-6 text-center font-semibold tabular-nums">{valeur}</span>
        <Button type="button" variant="outline" size="icon" aria-label={`Plus (${libelle})`} onClick={() => onChange(valeur + 1)}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function VoyageursReservation(props: {
  reservationId: string;
  adultes: number;
  enfants: number;
  enregistres: string[];
  photosEnfants: number;
  ficheId: string | null;
}) {
  const router = useRouter();
  const [adultes, setAdultes] = useState(props.adultes);
  const [enfants, setEnfants] = useState(props.enfants);
  const [supplement, setSupplement] = useState("");
  const [devise, setDevise] = useState("MAD");
  const [lecture, setLecture] = useState("");
  const [enCours, demarrer] = useTransition();
  const modifie = adultes !== props.adultes || enfants !== props.enfants || supplement.trim() !== "";

  function enregistrer() {
    demarrer(async () => {
      try {
        await modifierVoyageurs(props.reservationId, { adultes, enfants, supplement, devise });
        setSupplement("");
        toast.success("Voyageurs enregistrés.");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Enregistrement impossible.");
      }
    });
  }

  async function ajouter(fichiers: File[]) {
    for (const [i, f] of fichiers.entries()) {
      setLecture(`Lecture de la pièce ${i + 1} sur ${fichiers.length}...`);
      try {
        const formData = new FormData();
        formData.append("file", await reduire(f));
        const { occupant } = await analyzePassportImage(formData);
        const ajoute = await ajouterPiece(props.reservationId, occupant);
        toast.success(ajoute.enfant ? `Enfant ajouté : ${ajoute.nom}` : `Ajouté : ${ajoute.nom}`);
      } catch (e) {
        toast.error(`Photo ${i + 1} : ${e instanceof Error ? e.message : "lecture impossible."}`);
      }
    }
    setLecture("");
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <p className="font-semibold">Voyageurs</p>

      <div className="space-y-2">
        <Compteur libelle="Adultes" valeur={adultes} min={1} onChange={setAdultes} />
        <Compteur libelle="Enfants" valeur={enfants} min={0} onChange={setEnfants} />
        <div className="flex items-center gap-2">
          <Input inputMode="decimal" placeholder="Supplément à encaisser (facultatif)" value={supplement} onChange={(e) => setSupplement(e.target.value)} />
          <select aria-label="Devise du supplément" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={devise} onChange={(e) => setDevise(e.target.value)}>
            <option value="MAD">DH</option>
            <option value="EUR">€</option>
          </select>
        </div>
        {modifie ? (
          <Button type="button" className="w-full" disabled={enCours} onClick={enregistrer}>
            Enregistrer
          </Button>
        ) : null}
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <p className="text-sm text-muted-foreground">
          Fiche police : {props.enregistres.length} adulte(s) sur {props.adultes}, {props.photosEnfants} pièce(s) d&apos;enfant sur {props.enfants}
          {props.enregistres.length > 0 ? ` · ${props.enregistres.join(", ")}` : ""}
        </p>
        <Button asChild variant="outline" className="w-full">
          <label className={lecture ? "pointer-events-none opacity-70" : "cursor-pointer"}>
            {lecture ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            {lecture || "Ajouter des passeports ou CIN"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                const choisis = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (choisis.length > 0) void ajouter(choisis);
              }}
            />
          </label>
        </Button>
        {props.ficheId ? (
          <a href={`/g/${props.ficheId}`} className="block text-center text-sm text-muted-foreground underline">
            Ouvrir la fiche (saisie à la main, signature)
          </a>
        ) : null}
      </div>
    </div>
  );
}
