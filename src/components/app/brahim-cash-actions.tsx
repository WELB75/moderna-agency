"use client";

import { useRef, useState, useTransition } from "react";
import { upload } from "@/lib/storage/client";
import Image from "next/image";
import { Plus, Camera, ImagePlus, Loader2, X, HandCoins } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createCashEntry, donnerArgentPersonne, analyzeCashReceiptPhotos } from "@/lib/actions/caisse";
import { CATEGORIE_LABELS } from "@/lib/caisse-labels";
import { AGENCE_CHOIX, AGENCE_LIBELLE } from "@/lib/depense-agence";

// Version simplifiée du formulaire de caisse, réservée à l'onglet Brahim — Kamel, 2026-09-07 :
// "là je galère depuis tout à l'heure [...] y a trop de choses". Le formulaire générique
// (AddCashEntryDialog, gardé tel quel pour la caisse société) a trop de champs pour ce cas : chez
// Brahim il n'y a que deux gestes possibles, chacun avec son propre bouton et son propre
// dialogue minimal :
// - "Dépense" : une photo suffit, l'analyse IA se lance toute seule dès qu'elle est envoyée (plus
//   besoin d'un bouton "Analyser" séparé) et remplit montant/villa/description, modifiables si le
//   chiffre est faux.
// - "Argent donné" : juste un montant (+ photo optionnelle en preuve), rien d'autre à choisir.
// 2026-12-11 : le même formulaire sert désormais aux quatre caisses personnelles (Mohamed, Imane,
// Kamel, Brahim) ; `peutConfier` est faux pour un compte limité à sa caisse (l'avance vient de la
// société, on ne se la remet pas soi-même).
// Catégories proposées pour une dépense d'une caisse personnelle (Imane, 2026-12-15 : « rajouter
// Bureau dans les dépenses ») : avant, tout était rangé d'office en « Coursier / Brahim ».
const CATEGORIES_DEPENSE = ["bureau", "coursier", "femmes_menage", "cuisinieres", "jardinier", "hebergement", "autre"] as const;

export function BrahimCashActions({
  personne,
  nom,
  peutConfier,
  villas,
}: {
  personne: string;
  nom: string;
  peutConfier: boolean;
  villas: { id: string; nom: string; numero: string }[];
}) {
  return (
    <div className="flex items-center gap-2">
      {peutConfier ? <BrahimRemiseDialog personne={personne} nom={nom} /> : null}
      <BrahimDepenseDialog personne={personne} nom={nom} villas={villas} />
    </div>
  );
}

function BrahimRemiseDialog({ personne, nom }: { personne: string; nom: string }) {
  const [open, setOpen] = useState(false);
  const [montant, setMontant] = useState("");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galerieInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const blob = await upload(`caisse/${Date.now()}-${file.name}`, file, { access: "public", handleUploadUrl: "/api/blob/upload" });
        uploaded.push(blob.url);
      }
      setPhotoUrls((prev) => [...prev, ...uploaded]);
    } catch {
      toast.error("Échec de l'envoi de la photo.");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit() {
    const montantNum = Number(montant.replace(",", "."));
    if (!montantNum || montantNum <= 0) {
      toast.error("Indique le montant donné.");
      return;
    }
    startTransition(async () => {
      try {
        await donnerArgentPersonne(personne, montantNum, photoUrls);
        toast.success(`Argent donné à ${nom} enregistré.`);
        setOpen(false);
        setMontant("");
        setPhotoUrls([]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <HandCoins className="h-4 w-4" />
          Argent donné
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Argent donné à {nom}</DialogTitle>
          <DialogDescription>Juste de quoi prouver que tu lui as remis cette somme.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="remise-montant">Montant (MAD)</Label>
            <Input
              id="remise-montant"
              type="number"
              step="0.01"
              min="0"
              autoFocus
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Photo (optionnel — preuve)</Label>
            {photoUrls.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photoUrls.map((url, i) => (
                  <div key={url} className="relative h-20 overflow-hidden rounded-md border">
                    <Image src={url} alt="" fill sizes="120px" className="object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrls((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {photoUrls.length > 0 ? "Ajouter une autre photo" : "Prendre une photo"}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => galerieInputRef.current?.click()}>
                <ImagePlus className="h-4 w-4" />
                Depuis la galerie
              </Button>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileChange} />
            <input ref={galerieInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" disabled={isPending} className="w-full sm:w-auto" onClick={handleSubmit}>
            {isPending ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BrahimDepenseDialog({ personne, nom, villas }: { personne: string; nom: string; villas: { id: string; nom: string; numero: string }[] }) {
  const [open, setOpen] = useState(false);
  const [montant, setMontant] = useState("");
  const [description, setDescription] = useState("");
  // Un ou plusieurs logements : le montant est réparti à parts égales entre eux (Imane, 2026-12-16).
  const [villaIds, setVillaIds] = useState<string[]>([]);
  const basculerVilla = (id: string) => setVillaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  // Brahim est coursier ; pour les autres caisses, « Autre » tant que la personne n'a pas choisi.
  const [categorie, setCategorie] = useState<string>(personne === "brahim" ? "coursier" : "autre");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galerieInputRef = useRef<HTMLInputElement>(null);

  // Envoi + analyse enchaînés : Kamel, 2026-09-07 : "j'ai juste à appuyer sur la photo, ça se
  // scanne automatiquement sans appuyer sur analyser". Un seul geste (choisir/prendre la photo)
  // déclenche upload puis lecture IA, plutôt que deux boutons séparés.
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setUploading(true);
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        const blob = await upload(`caisse/${Date.now()}-${file.name}`, file, { access: "public", handleUploadUrl: "/api/blob/upload" });
        uploaded.push(blob.url);
      }
      setPhotoUrls((prev) => [...prev, ...uploaded]);
    } catch {
      toast.error("Échec de l'envoi de la photo.");
      setUploading(false);
      return;
    }
    setUploading(false);

    setAnalyzing(true);
    try {
      const result = await analyzeCashReceiptPhotos(uploaded);
      if (result.montant != null) setMontant(String(result.montant));
      if (result.description) setDescription(result.description);
      if (result.villaId) setVillaIds((prev) => (prev.includes(result.villaId!) ? prev : [...prev, result.villaId!]));
      if (result.montant == null) toast.warning("Montant pas trouvé sur la photo — complète-le à la main.");
      for (const w of result.warnings) toast.warning(w);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'analyse IA — remplis les champs à la main.");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleSubmit() {
    const montantNum = Number(montant.replace(",", "."));
    if (!montantNum || montantNum <= 0) {
      toast.error("Indique le montant de la dépense.");
      return;
    }
    if (categorie === "hebergement" && !villaIds.some((id) => id !== AGENCE_CHOIX)) {
      toast.error("Choisis au moins un logement pour une dépense d'hébergement.");
      return;
    }
    const formData = new FormData();
    formData.set("type", "depense");
    formData.set("categorie", categorie);
    formData.set("caisse", personne);
    formData.set("financePar", "societe");
    formData.set("moyenPaiement", "especes");
    formData.set("montant", montant);
    formData.set("devise", "MAD");
    formData.set("description", description);
    formData.set("responsable", nom);
    formData.set("villaId", villaIds.find((id) => id !== AGENCE_CHOIX) ?? "");
    formData.set("villaIds", JSON.stringify(villaIds));
    formData.set("photoUrls", JSON.stringify(photoUrls));
    startTransition(async () => {
      try {
        await createCashEntry(formData);
        toast.success("Dépense enregistrée.");
        setOpen(false);
        setMontant("");
        setDescription("");
        setVillaIds([]);
        setPhotoUrls([]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4" />
          Dépense
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dépense de {nom}</DialogTitle>
          <DialogDescription>Prends le reçu en photo — le montant et la villa se remplissent tout seuls.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Photo du reçu</Label>
            {photoUrls.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photoUrls.map((url, i) => (
                  <div key={url} className="relative h-20 overflow-hidden rounded-md border">
                    <Image src={url} alt="" fill sizes="120px" className="object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrls((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {/* Plusieurs photos possibles (reçu, ticket, preuve) : le bouton en ajoute une, il ne remplace
                pas la précédente. « Depuis la galerie » évite de forcer l'appareil photo (Kamel,
                2026-12-24 : « on peut faire ajouter une photo ? »). */}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={uploading || analyzing} onClick={() => fileInputRef.current?.click()}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {photoUrls.length > 0 ? "Ajouter une autre photo" : "Prendre une photo"}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={uploading || analyzing} onClick={() => galerieInputRef.current?.click()}>
                <ImagePlus className="h-4 w-4" />
                Depuis la galerie
              </Button>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileChange} />
            <input ref={galerieInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} />
            {analyzing ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Lecture du reçu en cours...
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="depense-montant">Montant (MAD)</Label>
            <Input
              id="depense-montant"
              type="number"
              step="0.01"
              min="0"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="Se remplit après la photo, ou saisis-le toi-même"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="depense-categorie">Catégorie</Label>
            <Select value={categorie} onValueChange={setCategorie}>
              <SelectTrigger className="w-full" id="depense-categorie">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES_DEPENSE.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORIE_LABELS[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Logement(s) concerné(s)</Label>
            <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-input text-sm">
              <li>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5">
                  <input type="checkbox" checked={villaIds.includes(AGENCE_CHOIX)} onChange={() => basculerVilla(AGENCE_CHOIX)} className="h-4 w-4 shrink-0" />
                  <span className="truncate font-medium">{AGENCE_LIBELLE}</span>
                </label>
              </li>
              {villas.map((v) => (
                <li key={v.id}>
                  <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5">
                    <input type="checkbox" checked={villaIds.includes(v.id)} onChange={() => basculerVilla(v.id)} className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {v.nom} (n°{v.numero})
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {villaIds.length > 1 ? (
              <p className="text-xs text-muted-foreground">
                {villaIds.includes(AGENCE_CHOIX) ? `${AGENCE_LIBELLE} + ${villaIds.length - 1} logement${villaIds.length > 2 ? "s" : ""}` : `${villaIds.length} logements`} : le montant est réparti à parts égales
                {Number(montant.replace(",", ".")) > 0 ? ` (environ ${(Number(montant.replace(",", ".")) / villaIds.length).toFixed(2)} MAD chacun)` : ""}.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Optionnel. {AGENCE_LIBELLE} pour une dépense de l&apos;agence ; coche plusieurs lignes pour répartir.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="depense-description">C&apos;est pour quoi</Label>
            <Input
              id="depense-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex. Produit ménager, essence..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" disabled={isPending} className="w-full sm:w-auto" onClick={handleSubmit}>
            {isPending ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
