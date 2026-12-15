"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, MessageCircle, Pencil, Plus, Mail, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDeleteButton } from "@/components/app/confirm-delete-button";
import { archiverExtraCatalogue, ajouterExtraCatalogue, modifierExtraCatalogue, supprimerExtraCatalogue } from "@/lib/actions/extras-catalogue";
import type { EntreeCatalogue } from "@/lib/extras-catalogue";
import { toWhatsAppUrl } from "@/lib/phone";

const VIDE = { nom: "", categorie: "", prix: "", devise: "EUR", societe: "", telephone: "", email: "", note: "" };
type Saisie = typeof VIDE;

function prixAffiche(e: EntreeCatalogue): string {
  const n = e.prix.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  return e.devise === "MAD" ? `${n} MAD` : `${n} €`;
}

function Formulaire({ initial, onAnnuler, onEnregistrer, enCours }: { initial: Saisie; onAnnuler: () => void; onEnregistrer: (s: Saisie) => void; enCours: boolean }) {
  const [s, setS] = useState<Saisie>(initial);
  const maj = (k: keyof Saisie) => (e: { target: { value: string } }) => setS((p) => ({ ...p, [k]: e.target.value }));
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onEnregistrer(s);
      }}
    >
      <Input placeholder="Prestation (ex. Quad 2 h)" value={s.nom} onChange={maj("nom")} required className="sm:col-span-2" />
      <Input placeholder="Catégorie (optionnel)" value={s.categorie} onChange={maj("categorie")} />
      <div className="flex gap-2">
        <Input type="number" inputMode="decimal" step="0.01" min="0" placeholder="Prix" value={s.prix} onChange={maj("prix")} required />
        <select value={s.devise} onChange={maj("devise")} className="h-9 rounded-md border border-input bg-background px-2 text-sm" aria-label="Devise">
          <option value="EUR">€</option>
          <option value="MAD">MAD</option>
        </select>
      </div>
      <Input placeholder="Société" value={s.societe} onChange={maj("societe")} />
      <Input placeholder="Téléphone (WhatsApp)" value={s.telephone} onChange={maj("telephone")} inputMode="tel" />
      <Input placeholder="E-mail (optionnel)" value={s.email} onChange={maj("email")} type="email" className="sm:col-span-2" />
      <Textarea placeholder="Note (conditions, horaires, commission…)" value={s.note} onChange={maj("note")} rows={2} className="sm:col-span-2" />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={enCours}>
          Enregistrer
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onAnnuler}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function CatalogueExtras({ entrees, estAdmin }: { entrees: EntreeCatalogue[]; estAdmin: boolean }) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [ajout, setAjout] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);
  const [archives, setArchives] = useState(false);

  function lancer(action: () => Promise<void>, succes: string, apres?: () => void) {
    startTransition(async () => {
      try {
        await action();
        toast.success(succes);
        apres?.();
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  const versSaisie = (s: Saisie) => ({ ...s, prix: Number(s.prix.replace(",", ".")) });
  const visibles = entrees.filter((e) => archives || e.actif);
  const nbArchives = entrees.filter((e) => !e.actif).length;

  // Rangé par catégorie (« Sans catégorie » en dernier).
  const groupes = new Map<string, EntreeCatalogue[]>();
  for (const e of visibles) {
    const c = e.categorie ?? "";
    groupes.set(c, [...(groupes.get(c) ?? []), e]);
  }
  const cles = Array.from(groupes.keys()).sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "fr")));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {estAdmin ? "Tu gères le catalogue : les managers le voient en lecture seule." : "Catalogue géré par l'administrateur, en lecture seule."}
        </p>
        <div className="flex items-center gap-2">
          {nbArchives > 0 ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setArchives((v) => !v)}>
              {archives ? "Masquer les archivés" : `Voir les archivés (${nbArchives})`}
            </Button>
          ) : null}
          {estAdmin && !ajout ? (
            <Button type="button" size="sm" onClick={() => setAjout(true)}>
              <Plus className="h-4 w-4" />
              Ajouter un extra
            </Button>
          ) : null}
        </div>
      </div>

      {estAdmin && ajout ? (
        <Card>
          <CardContent className="pt-4">
            <Formulaire
              initial={VIDE}
              enCours={enCours}
              onAnnuler={() => setAjout(false)}
              onEnregistrer={(s) => lancer(() => ajouterExtraCatalogue(versSaisie(s)), "Extra ajouté.", () => setAjout(false))}
            />
          </CardContent>
        </Card>
      ) : null}

      {visibles.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">Aucun extra dans le catalogue pour l&apos;instant.</CardContent>
        </Card>
      ) : null}

      {cles.map((c) => (
        <div key={c || "_"} className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c || "Sans catégorie"}</h2>
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {(groupes.get(c) ?? []).map((e) =>
                edition === e.id && estAdmin ? (
                  <div key={e.id} className="p-4">
                    <Formulaire
                      initial={{ nom: e.nom, categorie: e.categorie ?? "", prix: String(e.prix), devise: e.devise, societe: e.societe ?? "", telephone: e.telephone ?? "", email: e.email ?? "", note: e.note ?? "" }}
                      enCours={enCours}
                      onAnnuler={() => setEdition(null)}
                      onEnregistrer={(s) => lancer(() => modifierExtraCatalogue(e.id, versSaisie(s)), "Extra modifié.", () => setEdition(null))}
                    />
                  </div>
                ) : (
                  <div key={e.id} className={`flex flex-wrap items-start justify-between gap-3 p-4 ${e.actif ? "" : "opacity-60"}`}>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium">{e.nom}</span>
                        {!e.actif ? <span className="text-xs text-muted-foreground">archivé</span> : null}
                      </div>
                      {e.societe ? <div className="text-sm text-muted-foreground">{e.societe}</div> : null}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm">
                        {e.telephone ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                            <a href={`tel:${e.telephone.replace(/[^\d+]/g, "")}`} className="hover:underline">
                              {e.telephone}
                            </a>
                            <a href={toWhatsAppUrl(e.telephone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${e.societe ?? e.nom}`} className="text-emerald-700 hover:text-emerald-800">
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          </span>
                        ) : null}
                        {e.email ? (
                          <a href={`mailto:${e.email}`} className="inline-flex items-center gap-1.5 hover:underline">
                            <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                            {e.email}
                          </a>
                        ) : null}
                      </div>
                      {e.note ? <p className="pt-1 text-sm italic text-muted-foreground">{e.note}</p> : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="mr-2 text-base font-semibold tabular-nums">{prixAffiche(e)}</span>
                      {estAdmin ? (
                        <>
                          <Button type="button" size="sm" variant="ghost" aria-label="Modifier" onClick={() => setEdition(e.id)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button type="button" size="sm" variant="ghost" aria-label={e.actif ? "Archiver" : "Réactiver"} disabled={enCours} onClick={() => lancer(() => archiverExtraCatalogue(e.id, !e.actif), e.actif ? "Extra archivé." : "Extra réactivé.")}>
                            {e.actif ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
                          </Button>
                          <ConfirmDeleteButton
                            action={async () => {
                              await supprimerExtraCatalogue(e.id);
                              router.refresh();
                            }}
                            title="Supprimer cet extra ?"
                            description={`« ${e.nom} » sera retiré définitivement du catalogue. Pour le garder sans le proposer, archive-le plutôt.`}
                          />
                        </>
                      ) : null}
                    </div>
                  </div>
                ),
              )}
            </CardContent>
          </Card>
        </div>
      ))}
    </div>
  );
}
