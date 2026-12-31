"use client";

import { Camera, Check, Loader2, Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "@/components/app/link";
import { LigneDepenseReleve, PaiementsRecus, Plateforme, dirhams, enDevise } from "@/components/app/releve-detail";
import { ajouterDepenseReleve, enregistrerTauxMois, facturerMenage, reglerDepenseReleve, rouvrirRecette, supprimerDepenseReleve, validerRecette, type Resultat } from "@/lib/actions/releves";
import { nomCaissePerso } from "@/lib/caisses-perso";
import { upload } from "@/lib/storage/client";
import { DEVISES_RELEVE, TYPES_DEPENSE_AJOUTEE, arrondir, lireMontant, netInconnu, type Encaisseur, type LigneDepense, type LigneRecette } from "@/lib/releve";

const champ = "h-10 min-w-0 rounded-lg border bg-background px-2 text-base md:h-9 md:text-sm";
const bouton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted disabled:opacity-50";
const NOM_DEVISE: Record<string, string> = { MAD: "MAD", EUR: "€", USD: "$", GBP: "£" };

function useAction() {
  const [enCours, demarrer] = useTransition();
  const lancer = (action: () => Promise<Resultat>, succes: string, ensuite?: () => void) =>
    demarrer(async () => {
      try {
        const r = await action();
        if (r.ok) {
          toast.success(succes);
          ensuite?.();
        }
        else toast.error(r.message);
      } catch {
        toast.error("L'enregistrement a échoué. Vérifie ta connexion puis réessaie.");
      }
    });
  return { enCours, lancer };
}

// Taux de change de référence du mois, le même pour tous les hébergements.
export function TauxSaisie({ mois, taux, saisi, par }: { mois: string; taux: { eur: number; usd: number }; saisi: boolean; par: string | null }) {
  const { enCours, lancer } = useAction();
  const texte = (n: number) => String(Math.round(n * 10000) / 10000).replace(".", ",");
  const [eur, setEur] = useState(texte(taux.eur));
  const [usd, setUsd] = useState(texte(taux.usd));
  const change = !saisi || eur !== texte(taux.eur) || usd !== texte(taux.usd);
  return (
    <form
      className="space-y-2 rounded-xl border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        lancer(() => enregistrerTauxMois(mois, { eur, usd }), "Taux du mois enregistré.");
      }}
    >
      <p className="text-sm font-semibold">Taux de change de référence du mois</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2 whitespace-nowrap">
          1 € = <input value={eur} onChange={(e) => setEur(e.target.value)} inputMode="decimal" className={`${champ} w-24`} /> MAD
        </label>
        <label className="flex items-center gap-2 whitespace-nowrap">
          1 $ = <input value={usd} onChange={(e) => setUsd(e.target.value)} inputMode="decimal" className={`${champ} w-24`} /> MAD
        </label>
        <button type="submit" disabled={enCours || !change} className={bouton}>Enregistrer</button>
      </div>
      {saisi ? (
        <p className="text-xs text-muted-foreground">Enregistré{par ? ` par ${par}` : ""}. Les relevés déjà validés gardent leur taux.</p>
      ) : (
        <p className="text-xs text-amber-700">Taux par défaut : à remplir par la comptabilité.</p>
      )}
    </form>
  );
}

type Saisie = { par: Encaisseur; montant: string; devise: string; moyen: "virement" | "especes" };
type Cas = Encaisseur | "deux";

// « Qui a reçu ce loyer ? » : propriétaire, Moderna ou les deux, chaque paiement avec son montant, sa
// devise et son moyen. Le total en dirhams se met à jour pendant la saisie.
export function RecetteSaisie({ r, note, taux }: { r: LigneRecette; note?: string; taux: Record<string, number> }) {
  const { enCours, lancer } = useAction();
  const inconnue = netInconnu(r);
  const [cas, setCas] = useState<Cas>(new Set(r.paiements.map((p) => p.par)).size > 1 ? "deux" : (r.paiements[0]?.par ?? "proprietaire"));
  const [lignes, setLignes] = useState<Saisie[]>(r.paiements.map((p) => ({ par: p.par, montant: inconnue && r.paiements.every((x) => x.montant === (r.attendu ?? r.net)) ? "" : String(p.montant), devise: p.devise, moyen: p.moyen })));

  const [menageInclus, setMenageInclus] = useState(r.menageInclus ?? false);

  if (r.valideLe) {
    return (
      <div className="space-y-1 rounded-lg bg-muted/50 p-3">
        <EnTete r={r} />
        <PaiementsRecus paiements={r.paiements} />
        <div className="flex items-center justify-between gap-2 pt-1">
          <p className="flex items-center gap-1 text-xs text-emerald-700">
            <Check className="h-3.5 w-3.5 shrink-0" />
            Validé{r.validePar ? ` par ${r.validePar}` : ""} le {new Date(r.valideLe).toLocaleDateString("fr-FR", { timeZone: "Africa/Casablanca" })}
          </p>
          <button type="button" className={bouton} disabled={enCours} onClick={() => lancer(() => rouvrirRecette(r.reservationId), "Tu peux corriger cette recette.")}>
            Modifier
          </button>
        </div>
      </div>
    );
  }

  // Commission inconnue : le versement l'est aussi, on ne propose ni montant ni écart.
  const net = inconnue ? 0 : (r.attendu ?? r.net);
  const attendu = arrondir(net * (taux[r.devise] ?? taux.EUR));
  const recu = arrondir(lignes.reduce((s, l) => s + (lireMontant(l.montant) ?? 0) * taux[l.devise], 0));
  const ecart = arrondir(recu - attendu);
  const menageMad = arrondir((r.menage ?? 0) * (taux[r.devise] ?? taux.EUR));

  const modifier = (i: number, m: Partial<Saisie>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...m } : l)));
  function choisirCas(c: Cas) {
    setCas(c);
    if (c === "deux") {
      const autre: Encaisseur = lignes[0].par === "moderna" ? "proprietaire" : "moderna";
      setLignes([...lignes.map((l) => ({ ...l, montant: "" })), { par: autre, montant: "", devise: "MAD", moyen: "especes" }]);
    } else if (cas === "deux") setLignes([{ par: c, montant: net > 0 ? String(net) : "", devise: r.devise, moyen: "virement" }]);
    else setLignes((ls) => ls.map((l) => ({ ...l, par: c })));
  }
  return (
    <form
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        lancer(() => validerRecette({ reservationId: r.reservationId, paiements: lignes, menageInclus: r.menage ? menageInclus : null }), "Recette validée.");
      }}
    >
      <EnTete r={r} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-xs text-muted-foreground">
          Reçu par
          <select value={cas} onChange={(e) => choisirCas(e.target.value as Cas)} className={`${champ} text-foreground`}>
            <option value="proprietaire">Propriétaire</option>
            <option value="moderna">Moderna Agency</option>
            <option value="deux">Les deux</option>
          </select>
        </label>
      </div>
      {lignes.map((l, i) => (
        <div key={i} className="space-y-1">
          {cas === "deux" ? (
            <select value={l.par} onChange={(e) => modifier(i, { par: e.target.value as Encaisseur })} className={`${champ} w-full font-medium`} aria-label={`Paiement ${i + 1} : reçu par`}>
              <option value="proprietaire">Part du propriétaire</option>
              <option value="moderna">Part de Moderna Agency</option>
            </select>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <input value={l.montant} onChange={(e) => modifier(i, { montant: e.target.value })} inputMode="decimal" placeholder="Montant exact versé" className={`${champ} w-full sm:w-0 sm:flex-1`} aria-label={`Paiement ${i + 1} : montant reçu`} />
            <select value={l.devise} onChange={(e) => modifier(i, { devise: e.target.value })} className={`${champ} flex-1 sm:flex-none`} aria-label={`Paiement ${i + 1} : devise`}>
              {DEVISES_RELEVE.map((d) => (
                <option key={d} value={d}>{NOM_DEVISE[d]}</option>
              ))}
            </select>
            <select value={l.moyen} onChange={(e) => modifier(i, { moyen: e.target.value as Saisie["moyen"] })} className={`${champ} flex-1 sm:flex-none`} aria-label={`Paiement ${i + 1} : moyen`}>
              <option value="virement">Virement</option>
              <option value="especes">Espèces</option>
            </select>
            {lignes.length > (cas === "deux" ? 2 : 1) ? (
              <button type="button" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))} className="shrink-0 p-1 text-muted-foreground hover:text-foreground" aria-label={`Retirer le paiement ${i + 1}`}>
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      ))}
      {r.menage ? (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={menageInclus} onChange={(e) => setMenageInclus(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Ménage compris dans le versement ({enDevise(r.menage, r.devise)})
            <span className="block text-xs text-muted-foreground">
              {menageInclus ? "Ajouté aux dépenses." : "Pas de ligne dans les dépenses."}
              {r.menageConfirme ? "" : " Montant repris de la fiche du logement : à vérifier."}
            </span>
          </span>
        </label>
      ) : null}
      {r.aVerifier ? <p className="text-xs text-amber-700">Montant estimé : la somme saisie hors ménage, plus le ménage. Vérifie la somme exacte versée par {r.plateforme}, puis valide.</p> : null}
      {r.commission === null ? <p className="text-xs text-amber-700">Commission non transmise par la plateforme : saisis le montant réellement reçu, il servira de recette.</p> : null}
      {r.loyer <= 0 ? <p className="text-xs text-amber-700">Loyer non renseigné sur la réservation : saisis le montant reçu.</p> : null}
      {note ? <p className="line-clamp-3 text-xs text-muted-foreground">Note : {note}</p> : null}
      <p className="text-sm tabular-nums">
        Reçu : <span className="font-semibold">{dirhams(recu)}</span>
        {attendu > 0 && Math.abs(ecart) >= 1 ? <span className="text-amber-700"> · {ecart < 0 ? "il manque" : "en trop :"} {dirhams(Math.abs(ecart))} sur {dirhams(attendu)} attendus</span> : null}
      </p>
      {menageMad > 0 && attendu > 0 && menageInclus && Math.abs(ecart + menageMad) < menageMad / 4 ? <p className="text-xs text-amber-700">Ce montant semble saisi sans le ménage : indique la somme exacte versée, ou décoche la case.</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={bouton} disabled={lignes.length >= 10} onClick={() => setLignes((ls) => [...ls, { par: cas === "deux" ? "moderna" : cas, montant: "", devise: "MAD", moyen: "especes" }])}>
          <Plus className="h-3.5 w-3.5" />
          Autre paiement
        </button>
        <button type="submit" disabled={enCours} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground disabled:opacity-50">
          {enCours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Valider
        </button>
      </div>
    </form>
  );
}

function EnTete({ r }: { r: LigneRecette }) {
  return (
    <p className="text-sm">
      <Link href={`/reservations/${r.reservationId}`} className="font-medium hover:underline">{r.nom}</Link>{" "}
      <span className="text-xs text-muted-foreground"><Plateforme nom={r.plateforme} /></span>
    </p>
  );
}

// Une dépense du mois, avec sa caisse et son justificatif. « Corriger » : changer sa date (donc son
// mois) ou la facturer / ne pas la facturer au propriétaire.
export function DepenseSaisie({ d, facturee }: { d: LigneDepense; facturee: boolean }) {
  const { enCours, lancer } = useAction();
  const [date, setDate] = useState(d.date);
  return (
    <div>
      <LigneDepenseReleve
        d={d}
        detail={
          <>
            {" "}· {d.menageDe ? "ajouté automatiquement" : d.caisse === null ? `ajoutée${d.par ? ` par ${d.par}` : ""}` : `caisse ${d.caisse === "societe" ? "société" : nomCaissePerso(d.caisse)}`}
            {d.photos.length === 0 && !d.menageDe ? <span className="text-amber-700"> · sans justificatif</span> : null}
            {d.photos.map((url, i) => (
              <span key={url}>
                {" · "}
                <a href={url} target="_blank" rel="noreferrer" className="underline">justificatif{d.photos.length > 1 ? ` ${i + 1}` : ""}</a>
              </span>
            ))}
          </>
        }
      />
      <details className="text-xs">
        <summary className="inline-block cursor-pointer py-1 text-muted-foreground underline underline-offset-2">Corriger</summary>
        {d.menageDe ? (
          <div className="pb-2 pt-1">
            <button type="button" className={bouton} disabled={enCours} onClick={() => lancer(() => facturerMenage(d.menageDe!, !facturee), facturee ? "Ménage retiré du relevé." : "Ménage ajouté au relevé.")}>
              {facturee ? "Ne pas facturer" : "Facturer au propriétaire"}
            </button>
          </div>
        ) : d.caisse === null ? (
          <div className="pb-2 pt-1">
            <button type="button" className={bouton} disabled={enCours} onClick={() => lancer(() => supprimerDepenseReleve(d.id), "Dépense supprimée.")}>
              Supprimer cette dépense
            </button>
          </div>
        ) : (
        <div className="flex flex-wrap items-center gap-2 pb-2 pt-1">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={champ} aria-label={`Date de la dépense ${d.libelle}`} />
          <button type="button" className={bouton} disabled={enCours || !date || date === d.date} onClick={() => lancer(() => reglerDepenseReleve(d.id, { date }), "Date corrigée.")}>
            Changer la date
          </button>
          <button type="button" className={bouton} disabled={enCours} onClick={() => lancer(() => reglerDepenseReleve(d.id, { facturee: !facturee }), facturee ? "Dépense retirée du relevé." : "Dépense ajoutée au relevé.")}>
            {facturee ? "Ne pas facturer" : "Facturer au propriétaire"}
          </button>
        </div>
        )}
      </details>
    </div>
  );
}

// Dépense qui n'est dans aucune caisse (pisciniste, jardinier...), ajoutée par la comptabilité.
// `choix` : pour un hébergement absent de la liste du mois, on le choisit d'abord.
export function AjoutDepense({ villaId, mois, choix }: { villaId?: string; mois: string; choix?: { id: string; nom: string }[] }) {
  const { enCours, lancer } = useAction();
  const vide = { villaId: villaId ?? "", type: "", description: "", montant: "", devise: "MAD", date: "", photos: [] as string[] };
  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState(vide);
  const [envoi, setEnvoi] = useState(false);
  const maj = (m: Partial<typeof vide>) => setF((a) => ({ ...a, ...m }));
  const dernierJour = `${mois}-${new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5)), 0)).getUTCDate()}`;

  async function joindre(fichiers: File[]) {
    setEnvoi(true);
    try {
      for (const fichier of fichiers) {
        const blob = await upload(`caisse/${Date.now()}-${fichier.name}`, fichier, { access: "public", handleUploadUrl: "/api/blob/upload" });
        setF((a) => ({ ...a, photos: [...a.photos, blob.url] }));
      }
    } catch {
      toast.error("Le justificatif n'a pas pu être envoyé. Réessaie.");
    } finally {
      setEnvoi(false);
    }
  }

  if (!ouvert) {
    return (
      <button type="button" className={bouton} onClick={() => setOuvert(true)}>
        <Plus className="h-3.5 w-3.5" />
        {choix ? "Ajouter une dépense à un autre hébergement" : "Ajouter une dépense"}
      </button>
    );
  }
  const etiquette = "flex min-w-36 flex-1 flex-col gap-1 text-xs text-muted-foreground";
  return (
    <form
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        lancer(() => ajouterDepenseReleve({ ...f, mois }), "Dépense ajoutée au relevé.", () => {
          setF(vide);
          setOuvert(false);
        });
      }}
    >
      <p className="text-sm font-semibold">Nouvelle dépense hors caisse</p>
      {choix ? (
        <label className={etiquette}>
          Hébergement
          <select required value={f.villaId} onChange={(e) => maj({ villaId: e.target.value })} className={`${champ} text-foreground`}>
            <option value="">Choisir</option>
            {choix.map((v) => (
              <option key={v.id} value={v.id}>{v.nom}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <label className={etiquette}>
          Type
          <select required value={f.type} onChange={(e) => maj({ type: e.target.value })} className={`${champ} text-foreground`}>
            <option value="">Choisir</option>
            {TYPES_DEPENSE_AJOUTEE.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className={etiquette}>
          Date
          <input required type="date" min={`${mois}-01`} max={dernierJour} value={f.date} onChange={(e) => maj({ date: e.target.value })} className={`${champ} text-foreground`} />
        </label>
      </div>
      <label className={etiquette}>
        Description{f.type === "Autre" ? "" : " (facultatif)"}
        <input required={f.type === "Autre"} maxLength={300} value={f.description} onChange={(e) => maj({ description: e.target.value })} className={`${champ} text-foreground`} />
      </label>
      <div className="flex items-end gap-2">
        <label className={etiquette}>
          Montant
          <input required inputMode="decimal" value={f.montant} onChange={(e) => maj({ montant: e.target.value })} className={`${champ} text-foreground`} />
        </label>
        <select value={f.devise} onChange={(e) => maj({ devise: e.target.value })} className={champ} aria-label="Devise de la dépense">
          {DEVISES_RELEVE.map((d) => (
            <option key={d} value={d}>{NOM_DEVISE[d]}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <label className={`${bouton} cursor-pointer`}>
          {envoi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
          {f.photos.length > 0 ? `${f.photos.length} justificatif${f.photos.length > 1 ? "s" : ""}` : "Justificatif"}
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            disabled={envoi}
            onChange={(e) => {
              const fichiers = Array.from(e.target.files ?? []);
              e.target.value = "";
              void joindre(fichiers);
            }}
          />
        </label>
        <div className="flex gap-2">
          <button type="button" className={bouton} onClick={() => setOuvert(false)}>Annuler</button>
          <button type="submit" disabled={enCours || envoi} className="inline-flex min-h-9 items-center rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground disabled:opacity-50">Ajouter</button>
        </div>
      </div>
    </form>
  );
}
