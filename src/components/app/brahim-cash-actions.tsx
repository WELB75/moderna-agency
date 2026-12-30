"use client";

import { useRef, useState, useTransition } from "react";
import { upload } from "@/lib/storage/client";
import Image from "next/image";
import { Plus, Camera, ChevronDown, ImagePlus, Loader2, X, HandCoins } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { jourMaroc } from "@/lib/jour-maroc";
import { createCashEntry, donnerArgentPersonne, analyzeCashReceiptPhotos } from "@/lib/actions/caisse";
import { CATEGORIE_LABELS } from "@/lib/caisse-labels";
import { cn } from "@/lib/utils";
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
  // Vide : aujourd'hui (recalculé à l'affichage, la page peut rester ouverte plusieurs jours).
  const [dateDepense, setDateDepense] = useState("");
  const [description, setDescription] = useState("");
  // Un ou plusieurs logements : le montant est réparti à parts égales entre eux (Imane, 2026-12-16).
  const [villaIds, setVillaIds] = useState<string[]>([]);
  const basculerVilla = (id: string) => setVillaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  // Brahim est coursier ; pour les autres caisses, « Autre » tant que la personne n'a pas choisi.
  const [categorie, setCategorie] = useState<string>(personne === "brahim" ? "coursier" : "autre");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [logementsOuverts, setLogementsOuverts] = useState(false);
  const [rechercheLogement, setRechercheLogement] = useState("");
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  // Après les états ci-dessus : ces lignes s'exécutent à chaque affichage.
  const logementsChoisis = villas.filter((v) => villaIds.includes(v.id));
  const logementsAffiches = villas.filter((v) => {
    const q = rechercheLogement.trim().toLowerCase();
    return !q || `${v.nom} ${v.numero}`.toLowerCase().includes(q);
  });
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
    formData.set("dateDepense", dateDepense);
    formData.set("devise", "MAD");
    formData.set("description", description);
    formData.set("responsable", nom);
    formData.set("villaId", villaIds.find((id) => id !== AGENCE_CHOIX) ?? "");
    formData.set("villaIds", JSON.stringify(villaIds));
    formData.set("photoUrls", JSON.stringify(photoUrls));
    startTransition(async () => {
      try {
        const refus = await createCashEntry(formData);
        if (refus) {
          toast.error(refus.erreur);
          return;
        }
        toast.success("Dépense enregistrée.");
        setOpen(false);
        setDateDepense("");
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
            <Label htmlFor="depense-date">Date de la dépense</Label>
            <Input id="depense-date" type="date" value={dateDepense || jourMaroc()} max={jourMaroc()} onChange={(e) => setDateDepense(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="depense-categorie">Catégorie</Label>
            {/* Menu natif du téléphone : le menu déroulant maison restait ouvert par-dessus le formulaire
                sur iPhone, sans se refermer, et bloquait le défilement (Kamel, 2026-12-24). */}
            <div className="relative">
              <select
                id="depense-categorie"
                value={categorie}
                onChange={(e) => setCategorie(e.target.value)}
                className="h-11 w-full appearance-none rounded-lg border border-input bg-transparent px-3 pr-9 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm dark:bg-input/30"
              >
                {CATEGORIES_DEPENSE.map((c) => (
                  <option key={c} value={c} className="bg-popover text-popover-foreground">
                    {CATEGORIE_LABELS[c]}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>
          {/* « Moderna Agency » n'est pas un logement : choix à part, au-dessus de la liste (Kamel,
              2026-12-24 : « là c'est dans logement alors que ça n'a rien à voir »). Cocher les deux
              reste possible : le montant est alors réparti, comme avant. */}
          <div className="space-y-1.5">
            <Label>Pour qui est cette dépense ?</Label>
            <button
              type="button"
              role="switch"
              aria-checked={villaIds.includes(AGENCE_CHOIX)}
              onClick={() => basculerVilla(AGENCE_CHOIX)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-3 text-left text-sm transition-colors",
                villaIds.includes(AGENCE_CHOIX) ? "border-primary bg-primary/10" : "border-input"
              )}
            >
              <span className="min-w-0">
                <span className="block font-medium">Dépense de l&apos;agence</span>
                <span className="block text-xs text-muted-foreground">Pas liée à un logement</span>
              </span>
              <span
                className={cn(
                  "flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
                  villaIds.includes(AGENCE_CHOIX) ? "bg-primary" : "bg-muted-foreground/30"
                )}
                aria-hidden
              >
                <span className={cn("h-4 w-4 rounded-full bg-white transition-transform", villaIds.includes(AGENCE_CHOIX) && "translate-x-4")} />
              </span>
            </button>
          </div>
          <div className="space-y-1.5">
            <Label>Logement(s) concerné(s)</Label>
            <button
              type="button"
              onClick={() => setLogementsOuverts((o) => !o)}
              aria-expanded={logementsOuverts}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-input px-3 py-2 text-left text-sm"
            >
              <span className="min-w-0 truncate">
                {logementsChoisis.length === 0
                  ? "Aucun logement (optionnel)"
                  : logementsChoisis.length === 1
                    ? `${logementsChoisis[0].nom} (n°${logementsChoisis[0].numero})`
                    : `${logementsChoisis.length} logements choisis`}
              </span>
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", logementsOuverts && "rotate-180")} />
            </button>
            {logementsOuverts ? (
              <div className="space-y-2 rounded-lg border border-input p-2">
                <Input
                  type="search"
                  value={rechercheLogement}
                  onChange={(e) => setRechercheLogement(e.target.value)}
                  placeholder="Chercher un logement"
                  className="h-10"
                />
                {/* Pas de zone qui défile à l'intérieur du formulaire : un seul défilement, celui du
                    formulaire, sinon le doigt reste « collé » à la liste (Kamel, 2026-12-24). */}
                <ul className="divide-y divide-border text-sm">
                  {logementsAffiches.length === 0 ? (
                    <li className="px-2 py-3 text-muted-foreground">Aucun logement trouvé.</li>
                  ) : (
                    logementsAffiches.map((v) => (
                      <li key={v.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 px-2 py-2">
                          <input type="checkbox" checked={villaIds.includes(v.id)} onChange={() => basculerVilla(v.id)} className="h-5 w-5 shrink-0" />
                          <span className="min-w-0 break-words">
                            {v.nom} (n°{v.numero})
                          </span>
                        </label>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ) : null}
            {villaIds.length > 1 ? (
              <p className="text-xs text-muted-foreground">
                {villaIds.includes(AGENCE_CHOIX) ? `${AGENCE_LIBELLE} + ${villaIds.length - 1} logement${villaIds.length > 2 ? "s" : ""}` : `${villaIds.length} logements`} : le montant est réparti à parts égales
                {Number(montant.replace(",", ".")) > 0 ? ` (environ ${(Number(montant.replace(",", ".")) / villaIds.length).toFixed(2)} MAD chacun)` : ""}.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Optionnel. Coche plusieurs logements si la dépense les concerne tous.</p>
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
