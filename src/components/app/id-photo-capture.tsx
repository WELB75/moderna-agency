"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { Camera, ImagePlus, RotateCcw, RotateCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rotateDataUrl } from "@/lib/rotate-data-url";

const MAX_DIMENSION = 1400;

// Next refuse un envoi de Server Action dont les chaînes dépassent 1 000 000 de caractères au total
// (« Maximum array nesting exceeded », 2026-12-19) : une photo de passeport très détaillée (JPEG
// 1400 px) peut à elle seule en approcher la moitié ou plus. On la réduit donc jusqu'à tenir dans
// le budget demandé (qualité puis taille), sans jamais dépasser 4 passages.
export function reduireJpeg(dataUrl: string, maxChars: number): Promise<string> {
  if (dataUrl.length <= maxChars) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const essais: [number, number][] = [[1400, 0.7], [1200, 0.65], [1000, 0.6], [800, 0.55]];
      let meilleur = dataUrl;
      for (const [dim, qualite] of essais) {
        const echelle = Math.min(1, dim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * echelle));
        canvas.height = Math.max(1, Math.round(img.height * echelle));
        const ctx = canvas.getContext("2d");
        if (!ctx) break;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        meilleur = canvas.toDataURL("image/jpeg", qualite);
        if (meilleur.length <= maxChars) break;
      }
      resolve(meilleur);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function resizeToJpeg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas indisponible."));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        reduireJpeg(canvas.toDataURL("image/jpeg", 0.82), 550_000).then(resolve);
      };
      img.onerror = () => reject(new Error("Image illisible."));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error("Lecture du fichier impossible."));
    reader.readAsDataURL(file);
  });
}

export function IdPhotoCapture({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (dataUrl: string) => void;
  label: string;
}) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    try {
      const dataUrl = await resizeToJpeg(file);
      onChange(dataUrl);
    } finally {
      setIsProcessing(false);
      e.target.value = "";
    }
  }

  async function handleRotate(degrees: 90 | -90) {
    if (!value) return;
    try {
      onChange(await reduireJpeg(await rotateDataUrl(value, degrees), 550_000));
    } catch {
      // photo illisible pour la rotation : on laisse telle quelle plutôt que de bloquer l'envoi
    }
  }

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      {value ? (
        <div className="flex flex-wrap items-start gap-2">
          <div className="relative w-fit">
            <Image
              src={value}
              alt="Pièce d'identité"
              width={220}
              height={140}
              unoptimized
              className="h-32 w-auto max-w-full rounded-md border object-cover"
            />
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="absolute right-1 top-1 h-8 w-8 md:-right-2 md:-top-2 md:h-6 md:w-6"
              onClick={() => onChange("")}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="flex flex-col gap-1">
            <Button type="button" variant="outline" size="icon" className="size-11 md:size-8" onClick={() => handleRotate(-90)}>
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" variant="outline" size="icon" className="size-11 md:size-8" onClick={() => handleRotate(90)}>
              <RotateCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            type="button"
            variant="outline"
            className="h-11 md:h-8"
            disabled={isProcessing}
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" />
            {isProcessing ? "Traitement..." : "Prendre une photo"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 md:h-8"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
            Choisir un fichier
          </Button>
        </div>
      )}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFile}
      />
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
    </div>
  );
}
