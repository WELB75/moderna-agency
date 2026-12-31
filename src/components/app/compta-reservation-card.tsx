"use client";

import { cn } from "@/lib/utils";
import { nettoyerTexteCollé } from "@/lib/texte-propre";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Plus, Receipt, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { definirSoldeReservation, enregistrerLignesReservation, enregistrerNotePaiement } from "@/lib/actions/compta-reservation";
import { DEVISES_RESERVATION } from "@/lib/devises";
import {
  CATEGORIES_LIGNES,
  arrondir,
  deviseDeLigne,
  formaterMontant,
  formaterTotaux,
  codeDeviseLigne,
  libelleCategorie,
  lireNombre,
  montantLigne,
  suggererLignes,
  totauxParDevise,
  totalParCategorie,
  type CategorieLigne,
  type LigneFacture,
  type Ventilation,
} from "@/lib/compta-reservation-format";
import { VersementsProprietaire } from "@/components/app/versements-proprietaire";
import type { RevenusPlateforme, TransmisPlateforme } from "@/lib/revenus-plateforme";

type Props = {
  reservationId: string;
  nuits: number;
  devise: string;
  loyerTotal: number | null;
  fraisMenage: number | null;
  notesPaiement: string | null;
  moyenPaiement: string | null;
  lignes: LigneFacture[];
  lignesDeNote?: LigneFacture[];
  ventilation: Ventilation;
  canal: string | null;
  revenus: RevenusPlateforme | null;
  revenusEnAttente: boolean;
  transmis?: TransmisPlateforme | null;
  // Bouton « Modifier le montant » (loyer, devise, reçu), posé à côté de « Modifier le détail ».
  boutonMontant?: React.ReactNode;
};

type LigneEdition = { cle: string; categorie: CategorieLigne; libelle: string; quantite: string; prixUnitaire: string; devise: string };

let compteur = 0;
const nouvelleCle = () => `l${++compteur}`;

// Chaque ligne porte sa devise (celle de la réservation si elle n'en avait pas) : enregistrée telle
// quelle, elle ne bouge plus quand on change la devise de la réservation.
function enEdition(l: LigneFacture, deviseResa: string): LigneEdition {
  return { cle: nouvelleCle(), categorie: l.categorie, libelle: l.libelle, quantite: String(l.quantite), prixUnitaire: String(l.prixUnitaire), devise: deviseDeLigne(l, deviseResa) };
}

// Devise proposée pour une nouvelle ligne : le séjour suit la réservation (EUR pour Airbnb), les
// extras (cuisinière, piscine, repas...) se règlent sur place en dirhams.
function deviseParDefaut(categorie: CategorieLigne, deviseResa: string): string {
  return categorie === "sejour" || categorie === "menage" ? codeDeviseLigne(deviseResa) : "MAD";
}

export function ComptaReservationCard(props: Props) {
  const { devise, ventilation: v, lignes } = props;
  const [ouvert, setOuvert] = useState(false);
  const parCategorie = totalParCategorie(lignes);
  const coutsParType = {
    menage: v.couts.filter((c) => c.categorie === "menage"),
    cuisine: v.couts.filter((c) => c.categorie === "cuisine"),
    caisse: v.couts.filter((c) => c.categorie === "caisse"),
  };
  const aPrevoir = v.couts.some((c) => !c.reel && !c.sansCoutAgence);
  const solde = v.parDevise.every((p) => p.reste === 0) && (props.loyerTotal ?? v.facture) > 0;
  const router = useRouter();
  const [enCoursSolde, startSolde] = useTransition();
  const totauxFactures = formaterTotaux(
    lignes.length > 0 ? v.parDevise.map((p) => ({ devise: p.devise, montant: p.facture })) : [],
    devise
  );
  const encaisseTexte = formaterTotaux(v.parDevise.filter((p) => p.encaisse > 0).map((p) => ({ devise: p.devise, montant: p.encaisse })), devise);
  const resteTexte = formaterTotaux(v.parDevise.filter((p) => p.reste > 0).map((p) => ({ devise: p.devise, montant: p.reste })), devise);

  function basculerSolde() {
    startSolde(async () => {
      try {
        await definirSoldeReservation(props.reservationId, !v.soldeManuel);
        toast.success(v.soldeManuel ? "Solde annulé." : "Réservation marquée comme soldée.");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold">Détail financier</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {props.boutonMontant}
          <Button type="button" variant="outline" size="sm" onClick={() => setOuvert(true)}>
            {lignes.length > 0 ? "Modifier le détail" : "Détailler le séjour"}
          </Button>
        </div>
      </header>

      {/* Les trois chiffres que la comptable cherche d'abord */}
      <dl className="grid grid-cols-3 gap-2 text-center sm:gap-3">
        <Chiffre label="Facturé" valeur={lignes.length > 0 ? totauxFactures : formaterMontant(props.loyerTotal ?? 0, devise)} />
        <Chiffre label="Encaissé" valeur={encaisseTexte} ton={v.parDevise.some((p) => p.encaisse > 0) ? "vert" : undefined} />
        {/* Airbnb / Booking : le loyer est encaissé par la plateforme, le reste ce sont les extras sur place. */}
        <Chiffre label={solde ? "Soldé" : v.plateforme ? "Extras à encaisser" : "Reste à encaisser"} valeur={solde ? (v.soldeManuel ? "OK (marqué soldé)" : "OK") : resteTexte} ton={solde ? "vert" : "ambre"} />
      </dl>
      {v.facture > 0 || (props.loyerTotal ?? 0) > 0 ? (
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" disabled={enCoursSolde} onClick={basculerSolde}>
            {v.soldeManuel ? "Annuler « soldé »" : v.plateforme ? "Extras encaissés" : "Marquer comme soldé"}
          </Button>
        </div>
      ) : null}

      <VersementsProprietaire reservationId={props.reservationId} deviseResa={devise} lignesFacture={lignes} plateforme={v.plateforme} />

      {lignes.length > 0 ? (
        <div className="space-y-1.5">
          <Titre>Ce qui est facturé au client</Titre>
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {lignes.map((l, i) => (
              <li key={l.id ?? i} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="break-words font-medium">{l.libelle}</p>
                  <p className="text-xs text-muted-foreground">
                    {l.quantite} × {formaterMontant(l.prixUnitaire, deviseDeLigne(l, devise))}
                  </p>
                </div>
                <p className="shrink-0 font-medium tabular-nums">{formaterMontant(montantLigne(l), deviseDeLigne(l, devise))}</p>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 bg-muted/50 px-3 py-2 text-sm font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formaterTotaux(totauxParDevise(lignes, devise), devise)}</span>
            </li>
          </ul>
          {v.ecartFacture !== 0 ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Écart de {formaterMontant(Math.abs(v.ecartFacture), devise)} avec le loyer enregistré ({formaterMontant(props.loyerTotal ?? 0, devise)}) : le détail dit{" "}
              {v.ecartFacture > 0 ? "plus" : "moins"}.
            </p>
          ) : null}
          {parCategorie.length > 1 ? (
            <p className="text-xs text-muted-foreground">
              {parCategorie.map((c) => `${libelleCategorie(c.categorie)} ${formaterTotaux(totauxParDevise(lignes.filter((l) => l.categorie === c.categorie), devise), devise)}`).join(" · ")}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
          Rien n&apos;est détaillé : seul le loyer total est connu. Cliquer sur « Détailler le séjour » pour ventiler nuitées, ménage et options, comme le devis envoyé au client.
        </p>
      )}

      {props.revenus || props.revenusEnAttente ? (
        <div className="space-y-1.5">
          <Titre>Revenus {props.canal ?? "plateforme"}</Titre>
          {props.revenus ? (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              <LigneRevenu label="Frais de chambre (nuitées)" valeur={formaterMontant(props.revenus.fraisChambre, devise)} />
              <LigneRevenu
                label="Frais de ménage"
                valeur={formaterMontant(props.revenus.fraisMenage, devise)}
                aide={props.revenus.origineMenage === "reservation" ? "repris de la fiche, la plateforme ne le détaille pas" : props.revenus.origineMenage === "aucun" ? "aucun ménage trouvé" : undefined}
              />
              {props.revenus.autresFrais > 0 ? (
                <LigneRevenu
                  label="Taxes et autres frais"
                  valeur={formaterMontant(props.revenus.autresFrais, devise)}
                  aide="payés par le voyageur, ni nuitées ni ménage (taxe de séjour…)"
                />
              ) : null}
              <LigneRevenu
                label="Frais de service hôte (commission)"
                valeur={props.revenus.fraisServiceHote === null ? "non transmis" : `− ${formaterMontant(props.revenus.fraisServiceHote, devise)}`}
              />
              <li className="flex items-center justify-between gap-3 bg-muted/50 px-3 py-2 text-sm font-semibold">
                <span>Prix net des nuitées</span>
                <span className="tabular-nums">{props.revenus.prixNetNuitees === null ? "—" : formaterMontant(props.revenus.prixNetNuitees, devise)}</span>
              </li>
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
              Le détail du prix (nuitées, ménage, commission) n&apos;est pas encore arrivé de Beds24. Il se remplit à la prochaine synchronisation.
            </p>
          )}
          <p className="text-xs text-muted-foreground">Prix net des nuitées = frais de chambre − frais de service hôte{props.revenus?.netSansMenage ? "" : " − frais de ménage"}. Voyageur : {props.revenus ? formaterMontant(props.revenus.totalVoyageur, devise) : "—"} au total.</p>
          {props.transmis ? <Transmis t={props.transmis} canal={props.canal} devise={devise} /> : null}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Titre>Où va l&apos;argent</Titre>
        {v.couts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun ménage, cuisine ou dépense de caisse rattaché à ce séjour pour le moment.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {([...coutsParType.menage, ...coutsParType.cuisine, ...coutsParType.caisse]).map((c) => (
              <li key={c.cle} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className={cn("break-words", c.sansCoutAgence && "text-muted-foreground")}>{c.libelle}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.sansCoutAgence === "offre" ? "Comprise dans l'offre" : c.sansCoutAgence === "proprietaire" ? "Payée par le propriétaire" : c.reel ? "Caisse" : "Barème agence"}
                    {!c.sansCoutAgence && c.deviseOrigine !== devise ? ` · ${formaterMontant(c.montantOrigine, c.deviseOrigine)}` : ""}
                    {c.detail ? ` · ${c.detail}` : ""}
                  </p>
                </div>
                <p className={cn("shrink-0 tabular-nums", c.sansCoutAgence && "text-muted-foreground")}>
                  {c.sansCoutAgence ? `${formaterMontant(0, devise)} pour l'agence` : `− ${formaterMontant(c.montant, devise)}`}
                </p>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 bg-muted/50 px-3 py-2 text-sm font-semibold">
              <span>Total des frais</span>
              <span className="tabular-nums">− {formaterMontant(v.totalCouts, devise)}</span>
            </li>
            <li className="flex items-center justify-between gap-3 px-3 py-2 text-sm font-semibold">
              <span>Encaissé moins frais</span>
              <span className="tabular-nums">{formaterMontant(v.solde, devise)}</span>
            </li>
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Avant commission de la plateforme (Airbnb, Booking). {aPrevoir ? "« Barème agence » : montant prévu selon les tarifs du personnel, pas encore sorti de la caisse." : ""}
        </p>
      </div>

      {props.notesPaiement || props.moyenPaiement ? (
        <div className="space-y-1">
          <Titre>Règlement</Titre>
          <p className="whitespace-pre-wrap break-words text-sm">
            {props.moyenPaiement ? <span className="font-medium">{props.moyenPaiement}</span> : null}
            {props.moyenPaiement && props.notesPaiement ? " · " : ""}
            {props.notesPaiement ? nettoyerTexteCollé(props.notesPaiement) : null}
          </p>
        </div>
      ) : null}

      <EditeurDetail key={String(ouvert)} ouvert={ouvert} onOpenChange={setOuvert} {...props} />
    </section>
  );
}

// Le détail brut du canal, replié : la pièce derrière les chiffres ci-dessus.
function Transmis({ t, canal, devise }: { t: TransmisPlateforme; canal: string | null; devise: string }) {
  const jour = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "");
  return (
    <details className="rounded-xl border border-border text-sm">
      <summary className="cursor-pointer px-3 py-2 font-medium">Tout ce que {canal ?? "la plateforme"} a transmis</summary>
      <div className="space-y-3 border-t border-border px-3 py-2.5">
        {t.nuits.length > 0 ? (
          <div>
            <p className="text-xs text-muted-foreground">Tarif nuit par nuit</p>
            <ul className="mt-1 divide-y divide-border/60">
              {t.nuits.map((n, i) => (
                <li key={`${n.date}-${i}`} className="flex flex-wrap justify-between gap-x-3 py-1">
                  <span className="shrink-0">{jour(n.date)}</span>
                  <span className="min-w-0 break-words text-right text-muted-foreground">{n.texte}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {t.lignes.length > 0 ? (
          <div>
            <p className="text-xs text-muted-foreground">Lignes de facture</p>
            <ul className="mt-1 divide-y divide-border/60">
              {t.lignes.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 py-1">
                  <span className="min-w-0 break-words">
                    {l.description}
                    {l.quantite !== 1 ? <span className="text-muted-foreground"> × {l.quantite}</span> : null}
                    {l.paiement ? <span className="text-muted-foreground"> (paiement)</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums">{formaterMontant(l.montant, devise)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {t.taxe !== null || t.commission !== null ? (
          <p className="text-muted-foreground">
            {t.taxe !== null ? `Taxe déclarée : ${formaterMontant(t.taxe, devise)}` : ""}
            {t.taxe !== null && t.commission !== null ? " · " : ""}
            {t.commission !== null ? `Commission déclarée : ${formaterMontant(t.commission, devise)}` : ""}
          </p>
        ) : null}
        {t.infos.length > 0 ? (
          <dl className="space-y-1.5">
            {t.infos.map((i) => (
              <div key={i.label}>
                <dt className="text-xs text-muted-foreground">{i.label}</dt>
                <dd className="whitespace-pre-line break-words">{i.valeur}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </details>
  );
}

function LigneRevenu({ label, valeur, aide }: { label: string; valeur: string; aide?: string }) {
  return (
    <li className="flex items-start justify-between gap-3 px-3 py-2">
      <div className="min-w-0">
        <p>{label}</p>
        {aide ? <p className="text-xs text-muted-foreground">{aide}</p> : null}
      </div>
      <p className="shrink-0 tabular-nums">{valeur}</p>
    </li>
  );
}

function Titre({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>;
}

function Chiffre({ label, valeur, ton }: { label: string; valeur: string; ton?: "vert" | "ambre" }) {
  const couleur = ton === "vert" ? "text-emerald-700 dark:text-emerald-400" : ton === "ambre" ? "text-amber-700 dark:text-amber-400" : "";
  return (
    <div className="rounded-xl border border-border px-2 py-2.5">
      <dt className="text-xs text-muted-foreground sm:text-xs">{label}</dt>
      <dd className={`mt-0.5 text-sm font-semibold tabular-nums sm:text-base ${couleur}`}>{valeur}</dd>
    </div>
  );
}

function EditeurDetail({
  ouvert,
  onOpenChange,
  reservationId,
  nuits,
  devise,
  loyerTotal,
  fraisMenage,
  notesPaiement,
  lignes,
  lignesDeNote,
}: Props & { ouvert: boolean; onOpenChange: (o: boolean) => void }) {
  const [rows, setRows] = useState<LigneEdition[]>(() => lignes.map((l) => enEdition(l, devise)));
  const [note, setNote] = useState(notesPaiement ?? "");
  const [aligner, setAligner] = useState(false);
  const [enCours, startTransition] = useTransition();

  const totaux = useMemo(
    () => totauxParDevise(rows.map((r) => ({ categorie: r.categorie, libelle: r.libelle, quantite: lireNombre(r.quantite), prixUnitaire: lireNombre(r.prixUnitaire), devise: r.devise })), devise),
    [rows, devise]
  );
  // Un seul total n'existe que si toutes les lignes sont dans la même devise (celle de la réservation).
  const memeDevise = totaux.length <= 1 && (totaux[0]?.devise ?? codeDeviseLigne(devise)) === codeDeviseLigne(devise);
  const total = totaux[0]?.montant ?? 0;
  const ecart = loyerTotal != null && memeDevise ? arrondir(total - loyerTotal) : 0;

  function maj(cle: string, champ: keyof LigneEdition, valeur: string) {
    setRows((prev) => prev.map((r) => (r.cle === cle ? { ...r, [champ]: valeur } : r)));
  }

  function ajouter(categorie: CategorieLigne) {
    const def = CATEGORIES_LIGNES.find((c) => c.id === categorie);
    const quantite = def && def.unite !== "forfait" ? String(Math.max(1, nuits)) : "1";
    setRows((prev) => [...prev, { cle: nouvelleCle(), categorie, libelle: def?.label ?? "", quantite, prixUnitaire: "", devise: deviseParDefaut(categorie, devise) }]);
  }

  function preremplir() {
    // La note de la réservation d'abord (« 500dh/nuit, ménage 200dh... »), sinon le loyer.
    const proposees = lignesDeNote && lignesDeNote.length > 0 ? lignesDeNote : suggererLignes({ loyerTotal, fraisMenage, nuits });
    if (proposees.length === 0) {
      toast.error("Le loyer n'est pas renseigné : rien à proposer.");
      return;
    }
    setRows(proposees.map((l) => enEdition(l, devise)));
  }

  function enregistrer() {
    startTransition(async () => {
      try {
        await enregistrerLignesReservation(
          reservationId,
          rows.map((r) => ({ categorie: r.categorie, libelle: r.libelle, quantite: r.quantite, prixUnitaire: r.prixUnitaire, devise: r.devise })),
          aligner && memeDevise
        );
        if ((notesPaiement ?? "") !== note.trim()) await enregistrerNotePaiement(reservationId, note);
        toast.success("Détail financier enregistré.");
        onOpenChange(false);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <Dialog open={ouvert} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[min(96vw,44rem)] max-w-none gap-4 overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Détail financier du séjour</DialogTitle>
          <DialogDescription>
            Une ligne par poste, comme le devis envoyé au client. Chaque ligne a sa devise : le séjour peut être en euros et les extras en dirhams.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES_LIGNES.map((c) => (
            <Button key={c.id} type="button" variant="outline" size="sm" onClick={() => ajouter(c.id)}>
              <Plus className="h-3.5 w-3.5" />
              {c.label}
            </Button>
          ))}
          {rows.length === 0 && loyerTotal ? (
            <Button type="button" variant="secondary" size="sm" onClick={preremplir}>
              <Wand2 className="h-3.5 w-3.5" />
              {lignesDeNote && lignesDeNote.length > 0 ? "Proposer d'après la note" : "Proposer d'après le loyer"}
            </Button>
          ) : null}
        </div>

        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
            Ajouter un poste avec les boutons ci-dessus (séjour, ménage, cuisinière, piscine...).
          </p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.cle} className="space-y-2 rounded-xl border border-border p-3">
                <div className="flex items-center gap-2">
                  <Input value={r.libelle} onChange={(e) => maj(r.cle, "libelle", e.target.value)} placeholder="Libellé" aria-label="Libellé" className="min-w-0 flex-1" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Supprimer la ligne"
                    onClick={() => setRows((prev) => prev.filter((x) => x.cle !== r.cle))}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <div className="grid grid-cols-[1fr_1fr_5.5rem_auto] items-end gap-2">
                  <label className="space-y-0.5 text-xs text-muted-foreground">
                    Quantité
                    <Input inputMode="decimal" value={r.quantite} onChange={(e) => maj(r.cle, "quantite", e.target.value)} />
                  </label>
                  <label className="space-y-0.5 text-xs text-muted-foreground">
                    Prix unitaire
                    <Input inputMode="decimal" value={r.prixUnitaire} onChange={(e) => maj(r.cle, "prixUnitaire", e.target.value)} />
                  </label>
                  <label className="space-y-0.5 text-xs text-muted-foreground">
                    Devise
                    <select
                      value={r.devise}
                      onChange={(e) => maj(r.cle, "devise", e.target.value)}
                      aria-label="Devise de la ligne"
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                    >
                      {DEVISES_RESERVATION.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="pb-2 text-right text-sm font-semibold tabular-nums">
                    {formaterMontant(montantLigne({ quantite: lireNombre(r.quantite), prixUnitaire: lireNombre(r.prixUnitaire) }), r.devise)}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">{libelleCategorie(r.categorie)}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-sm font-semibold">
          <span>Total facturé</span>
          <span className="tabular-nums">{formaterTotaux(totaux, devise)}</span>
        </div>

        {rows.length > 0 && memeDevise && ecart !== 0 && loyerTotal != null ? (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={aligner} onChange={(e) => setAligner(e.target.checked)} />
            <span>
              Mettre le loyer de la réservation à {formaterMontant(total, devise)} (il est de {formaterMontant(loyerTotal, devise)}, écart {formaterMontant(Math.abs(ecart), devise)}).
            </span>
          </label>
        ) : null}

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Règlement</span>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Ex. acompte de 762 € par virement au propriétaire, le reste en espèces à l'arrivée."
          />
        </label>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="button" disabled={enCours} onClick={enregistrer}>
            {enCours ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
