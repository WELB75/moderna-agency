"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { SignaturePad, type SignaturePadHandle } from "@/components/app/signature-pad";
import { ConditionsSejourDocument } from "@/components/app/contrat-document";
import { submitContratSignature } from "@/lib/actions/contrats";
import type { ConditionsSejourData } from "@/lib/conditions-sejour";
import { ChoixLangue, useLangueVoyageur } from "@/components/app/langue-signature";
import { TEXTES_SIGNATURE } from "@/lib/textes-signature";

// Signature des Conditions de séjour par le client (liens /c/[id] et /dossier/[id], générés depuis
// Documents) — même texte que celui accepté en fin de fiche police.
export function ContratForm({
  contratId,
  conditions,
  signatureAgenceImage,
}: {
  contratId: string;
  conditions: ConditionsSejourData;
  signatureAgenceImage: string | null;
}) {
  const [nom, setNom] = useState(conditions.locataireNom ?? "");
  const [piece, setPiece] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [isPending, startTransition] = useTransition();
  const sigRef = useRef<SignaturePadHandle>(null);
  const [lang, setLang] = useLangueVoyageur();
  const t = TEXTES_SIGNATURE[lang];
  const dir = lang === "ar" ? "rtl" : "ltr";

  if (submitted) {
    return (
      <div dir={dir} className="mx-auto max-w-md space-y-2 py-16 text-center">
        <p className="text-lg font-medium">{t.merci}</p>
      </div>
    );
  }

  function handleSubmit() {
    if (!nom.trim()) {
      toast.error(t.nomRequis);
      return;
    }
    if (sigRef.current?.isEmpty()) {
      toast.error(t.signatureRequise);
      return;
    }
    const signatureImage = sigRef.current!.toDataUrl();
    startTransition(async () => {
      try {
        await submitContratSignature(contratId, { clientNom: nom, clientPiece: piece, signatureImage });
        setSubmitted(true);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <div dir={dir} className="mx-auto max-w-2xl space-y-6 py-6 pb-safe-or-6">
      <ChoixLangue lang={lang} onChange={setLang} />
      <Card>
        <CardContent className="px-3 py-4 sm:px-4">
          <ConditionsSejourDocument data={conditions} lang={lang} />
        </CardContent>
      </Card>

      {signatureAgenceImage ? (
        <Card>
          <CardContent className="space-y-2 py-4">
            <p className="text-sm font-semibold">{t.agence}</p>
            <div className="w-fit rounded-md border bg-white p-2">
              <Image
                src={signatureAgenceImage}
                alt={t.agence}
                width={300}
                height={120}
                unoptimized
                className="h-auto w-48"
              />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="space-y-4 py-4">
          <p className="text-sm font-semibold">{t.locataire}</p>
          <div className="space-y-1.5">
            <Label>{t.nom}</Label>
            <Input className="h-11 md:h-8" value={nom} onChange={(e) => setNom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t.piece}</Label>
            <Input className="h-11 md:h-8" value={piece} onChange={(e) => setPiece(e.target.value)} />
          </div>
          <SignaturePad ref={sigRef} label={t.signature} clearLabel={t.effacer} />
        </CardContent>
      </Card>

      <Button type="button" disabled={isPending} onClick={handleSubmit} className="h-12 w-full text-base md:h-8 md:text-sm">
        {isPending ? t.envoi : t.bouton}
      </Button>
    </div>
  );
}
