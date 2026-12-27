"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enregistrerEmailFiche } from "@/lib/actions/email-voyageur";

// Étape « votre e-mail », obligatoire avant la fiche de police (Kamel, 2026-12-27).
const TX = {
  fr: { titre: "Votre e-mail", texte: "Pour vous envoyer les documents et informations de votre séjour.", bouton: "Continuer", erreur: "Indiquez une adresse e-mail personnelle valide." },
  en: { titre: "Your email", texte: "To send you the documents and information about your stay.", bouton: "Continue", erreur: "Please enter a valid personal email address." },
  es: { titre: "Su correo electrónico", texte: "Para enviarle los documentos e información de su estancia.", bouton: "Continuar", erreur: "Indique un correo personal válido." },
  de: { titre: "Ihre E-Mail-Adresse", texte: "Damit wir Ihnen Unterlagen und Informationen zu Ihrem Aufenthalt senden können.", bouton: "Weiter", erreur: "Bitte geben Sie eine gültige private E-Mail-Adresse ein." },
  it: { titre: "La sua e-mail", texte: "Per inviarle i documenti e le informazioni sul soggiorno.", bouton: "Continua", erreur: "Inserisca un indirizzo e-mail personale valido." },
  pt: { titre: "O seu e-mail", texte: "Para lhe enviar os documentos e informações da sua estadia.", bouton: "Continuar", erreur: "Indique um e-mail pessoal válido." },
  nl: { titre: "Uw e-mailadres", texte: "Om u de documenten en informatie over uw verblijf te sturen.", bouton: "Doorgaan", erreur: "Vul een geldig persoonlijk e-mailadres in." },
  ar: { titre: "بريدكم الإلكتروني", texte: "لنرسل إليكم وثائق ومعلومات إقامتكم.", bouton: "متابعة", erreur: "يرجى إدخال بريد إلكتروني شخصي صحيح." },
};

export function EmailRequis({ formId }: { formId: string }) {
  const [langue, setLangue] = useState<keyof typeof TX>("en");
  const [email, setEmail] = useState("");
  const [erreur, setErreur] = useState(false);
  const [enCours, startTransition] = useTransition();
  useEffect(() => {
    const id = setTimeout(() => {
      const l = navigator.language.slice(0, 2).toLowerCase();
      if (l in TX) setLangue(l as keyof typeof TX);
    }, 0);
    return () => clearTimeout(id);
  }, []);
  const t = TX[langue];

  return (
    <form
      dir={langue === "ar" ? "rtl" : "ltr"}
      className="space-y-3 rounded-xl border border-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await enregistrerEmailFiche(formId, email);
          if (r.ok) window.location.reload();
          else setErreur(true);
        });
      }}
    >
      <p className="text-lg font-semibold">{t.titre}</p>
      <p className="text-sm text-muted-foreground">{t.texte}</p>
      <Input type="email" required autoComplete="email" inputMode="email" dir="ltr" className="h-12" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" />
      {erreur ? <p className="text-sm text-red-600">{t.erreur}</p> : null}
      <Button type="submit" disabled={enCours} className="h-12 w-full text-base">
        {t.bouton}
      </Button>
    </form>
  );
}
