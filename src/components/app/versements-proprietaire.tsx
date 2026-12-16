"use client";

import { useEffect, useState, useTransition } from "react";
import { Landmark, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { enregistrerVersementProprietaire, lireSituationProprietaire, supprimerVersementProprietaire } from "@/lib/actions/versements-proprietaire";
import { DEVISES_RESERVATION } from "@/lib/devises";
import { deviseDeLigne, estExtra, formaterMontant, type LigneFacture } from "@/lib/compta-reservation-format";
import type { SituationProprietaire } from "@/lib/versements-proprietaire-db";

const jour = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const moyenLibelle = (m: "virement" | "especes") => (m === "virement" ? "Virement" : "Espèces");

function totaux(lignes: { montant: number; devise: string }[]): string {
  const m = new Map<string, number>();
  for (const l of lignes) m.set(l.devise, (m.get(l.devise) ?? 0) + l.montant);
  return Array.from(m.entries()).map(([d, v]) => formaterMontant(v, d)).join(" + ");
}

// « Reçu par le propriétaire » : tout ce qui lui a été versé pour ce séjour, en virement ou en
// espèces, au même endroit, plus le bouton pour enregistrer un nouveau versement. Visible des
// administrateurs seulement (le composant ne s'affiche pas si le serveur ne renvoie rien).
export function VersementsProprietaire({ reservationId, deviseResa, lignesFacture = [], plateforme = false }: { reservationId: string; deviseResa: string; lignesFacture?: LigneFacture[]; plateforme?: boolean }) {
  const [s, setS] = useState<SituationProprietaire | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [enCours, start] = useTransition();
  const [montant, setMontant] = useState("");
  const [devise, setDevise] = useState(deviseResa);
  const [moyen, setMoyen] = useState<"virement" | "especes">("virement");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  // Extras cochés (par index de ligne) : le montant se calcule tout seul, par devise (jamais de
  // conversion : si les lignes cochées sont en euros et en dirhams, un versement par devise).
  const [coches, setCoches] = useState<number[]>([]);
  const [noteAuto, setNoteAuto] = useState(true);
  const extras = lignesFacture
    .map((l, i) => ({ i, libelle: l.libelle, devise: deviseDeLigne(l, deviseResa), montant: Math.round(l.quantite * l.prixUnitaire * 100) / 100, extra: estExtra(l, plateforme) }))
    .filter((l) => l.extra && l.montant > 0);
  const choisis = extras.filter((l) => coches.includes(l.i));
  const parDevise = new Map<string, number>();
  for (const l of choisis) parDevise.set(l.devise, Math.round(((parDevise.get(l.devise) ?? 0) + l.montant) * 100) / 100);
  const plusieursDevises = parDevise.size > 1;

  function cocher(i: number) {
    const suivants = coches.includes(i) ? coches.filter((x) => x !== i) : [...coches, i];
    setCoches(suivants);
    const sel = extras.filter((l) => suivants.includes(l.i));
    const tot = new Map<string, number>();
    for (const l of sel) tot.set(l.devise, Math.round(((tot.get(l.devise) ?? 0) + l.montant) * 100) / 100);
    if (tot.size === 1) {
      const [[d, m]] = Array.from(tot.entries());
      setMontant(String(m));
      setDevise(d);
    } else if (tot.size === 0) {
      setMontant("");
    }
    if (noteAuto) setNote(sel.map((l) => l.libelle).join(", "));
  }

  useEffect(() => {
    lireSituationProprietaire(reservationId).then(setS).catch(() => setS(null));
  }, [reservationId]);

  if (!s) return null;

  const lignes = [...s.versements.map((v) => ({ montant: v.montant, devise: v.devise })), ...s.extrasReverses.map((e) => ({ montant: e.montant, devise: e.devise }))];

  function valider() {
    start(async () => {
      try {
        const libelles = choisis.map((l) => l.libelle).join(", ");
        const noteFinale = note.trim() || libelles;
        if (plusieursDevises) {
          let derniere: SituationProprietaire | null = null;
          for (const [d, m] of parDevise) {
            derniere = await enregistrerVersementProprietaire({ reservationId, montant: m, devise: d, moyen, date, note: noteFinale });
          }
          if (derniere) setS(derniere);
        } else {
          const n = Number(montant.replace(",", ".").replace(/\s/g, ""));
          setS(await enregistrerVersementProprietaire({ reservationId, montant: n, devise, moyen, date, note: noteFinale }));
        }
        toast.success(plusieursDevises ? "Versements enregistrés (un par devise)." : "Versement enregistré.");
        setOuvert(false);
        setMontant("");
        setNote("");
        setNoteAuto(true);
        setCoches([]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  function retirer(id: string) {
    start(async () => {
      try {
        setS(await supprimerVersementProprietaire(reservationId, id));
        toast.success("Versement retiré.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Landmark className="h-3.5 w-3.5" aria-hidden />
          Propriétaire{s.proprietaireNom ? ` · ${s.proprietaireNom}` : ""}
        </h3>
        <Button type="button" size="sm" onClick={() => setOuvert(true)}>
          Régler le propriétaire
        </Button>
      </div>

      <div className="rounded-xl border border-border text-sm">
        <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-3 py-2 font-medium">
          <span>Reçu par le propriétaire</span>
          <span className="tabular-nums">{lignes.length > 0 ? totaux(lignes) : "Rien pour le moment"}</span>
        </div>
        {lignes.length > 0 ? (
          <ul className="divide-y divide-border">
            {s.versements.map((v) => (
              <li key={v.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium">{moyenLibelle(v.moyen)}</p>
                  <p className="text-xs text-muted-foreground">
                    {jour(v.date)}
                    {v.par ? ` · par ${v.par}` : ""}
                    {v.note ? ` · ${v.note}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums font-medium">{formaterMontant(v.montant, v.devise)}</span>
                  <button type="button" disabled={enCours} onClick={() => retirer(v.id)} className="rounded p-1 text-muted-foreground hover:text-destructive" aria-label="Retirer ce versement">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
            {s.extrasReverses.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium">Extra reversé : {e.libelle}</p>
                  <p className="text-xs text-muted-foreground">
                    {moyenLibelle(e.moyen)}
                    {e.date ? ` · ${jour(e.date)}` : ""}
                    {e.par ? ` · par ${e.par}` : ""}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums font-medium">{formaterMontant(e.montant, e.devise)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Régler le propriétaire</DialogTitle>
            <DialogDescription>
              Ce que tu as versé à {s.proprietaireNom ?? "le propriétaire"} pour ce séjour. C&apos;est noté dans la fiche, visible de la comptable.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {extras.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Extras à reverser (coche pour calculer le montant)</p>
                <ul className="divide-y divide-border rounded-md border border-input text-sm">
                  {extras.map((l) => (
                    <li key={l.i}>
                      <label className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <input type="checkbox" checked={coches.includes(l.i)} onChange={() => cocher(l.i)} className="h-4 w-4 shrink-0" />
                          <span className="truncate">{l.libelle}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{formaterMontant(l.montant, l.devise)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                {plusieursDevises ? (
                  <p className="text-xs text-muted-foreground">
                    Total : {Array.from(parDevise.entries()).map(([d, m]) => formaterMontant(m, d)).join(" + ")}. Pas de conversion : un versement sera enregistré par devise.
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Input inputMode="decimal" placeholder="Montant" value={plusieursDevises ? "" : montant} disabled={plusieursDevises} onChange={(e) => setMontant(e.target.value)} autoFocus={extras.length === 0} />
              <select value={devise} onChange={(e) => setDevise(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                {DEVISES_RESERVATION.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["virement", "especes"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMoyen(m)}
                  className={`rounded-md border px-3 py-2 text-sm font-medium ${moyen === m ? "border-primary bg-primary/10" : "border-input"}`}
                >
                  {moyenLibelle(m)}
                </button>
              ))}
            </div>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Input placeholder="Note (facultatif)" value={note} onChange={(e) => { setNote(e.target.value); setNoteAuto(false); }} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOuvert(false)}>
              Annuler
            </Button>
            <Button type="button" disabled={enCours || (!plusieursDevises && !montant.trim())} onClick={valider}>
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
