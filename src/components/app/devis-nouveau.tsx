"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addDays, format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { DisponibiliteCalendar } from "@/components/app/disponibilite-calendar";
import { convertirPourDevis } from "@/lib/devis-conversion";
import { evaluerSejour } from "@/components/app/devis-rapide";
import { useEstMobile } from "@/lib/use-est-mobile";
import { joursVilla } from "@/lib/pricelabs/jours";
import type { TarificationVilla } from "@/lib/pricelabs/sync";
import type { EntreeCatalogue } from "@/lib/extras-catalogue";
import { verifierCodePromo, type VerificationCode } from "@/lib/actions/fidelisation";
import { creerDevis } from "@/lib/actions/devis";
import { calculerTotauxDevis, type LigneDevis } from "@/lib/devis-calcul";
import { formaterMontant, formaterTotaux, montantLigne } from "@/lib/compta-reservation-format";

// Création d'un devis complet, « style outil de facturation » (Kamel, 2026-12-15) : nuitées au prix
// PriceLabs (modifiable), ménage de fin de séjour selon le logement, extras pris dans le catalogue
// commun ou saisis librement, remise (code de fidélité ou %), validité. Les totaux sont toujours par
// devise, jamais additionnés entre devises différentes.

export type MenageParLogement = Record<string, { eur: number; mad: number } | null>;

type LigneExtra = { cle: number; type: "extra" | "libre"; libelle: string; quantite: string; prix: string; devise: string };

const DEVISES = ["EUR", "MAD"];

function nombre(v: string): number {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function DevisNouveau({
  villas,
  catalogue,
  menage,
  initial,
}: {
  villas: TarificationVilla[];
  catalogue: EntreeCatalogue[];
  menage: MenageParLogement;
  initial: { villa: string; debut: string; fin: string; code: string; extrasSeuls?: boolean; extras?: { id: string; quantite: number }[] };
}) {
  const router = useRouter();
  const estMobile = useEstMobile();
  const [enCours, startTransition] = useTransition();

  const [clientNom, setClientNom] = useState("");
  const [clientTel, setClientTel] = useState("");
  const [clientEmail, setClientEmail] = useState("");

  const [villaId, setVillaId] = useState(villas.some((v) => v.id === initial.villa) ? initial.villa : "");
  const [debut, setDebut] = useState(initial.debut);
  const [fin, setFin] = useState(initial.fin);
  const [calendrierOuvert, setCalendrierOuvert] = useState(false);

  // Deux sortes de devis (Kamel, 2026-12-18) : logement + extras, ou extras seuls (sans logement
  // ni dates, par exemple une excursion ou un transfert pour un client déjà sur place).
  const [extrasSeuls, setExtrasSeuls] = useState(Boolean(initial.extrasSeuls));
  const [deviseExtrasSeuls, setDeviseExtrasSeuls] = useState<"MAD" | "EUR">("MAD");
  const villa = extrasSeuls ? null : (villas.find((v) => v.id === villaId) ?? null);
  const devisDevise = extrasSeuls ? deviseExtrasSeuls : (villa?.currency ?? "EUR").toUpperCase() === "MAD" ? "MAD" : (villa?.currency ?? "EUR").toUpperCase();

  const calendrierVilla = useMemo(() => {
    if (!villa) return { nuitsPrises: new Set<string>(), libellesPrix: undefined, dernierJour: undefined };
    const jours = joursVilla(villa);
    const nuitsPrises = new Set(jours.filter((d) => d.unbookable || d.price == null).map((d) => d.date));
    const libellesPrix = new Map(jours.filter((d) => d.price != null).map((d) => [d.date, `${Math.round(d.price as number)}`]));
    const derniere = jours.reduce<string | null>((max, d) => (max == null || d.date > max ? d.date : max), null);
    const dernierJour = derniere ? format(addDays(parseISO(derniere), 1), "yyyy-MM-dd") : undefined;
    return { nuitsPrises, libellesPrix, dernierJour };
  }, [villa]);

  const sejour = useMemo(() => {
    if (!villa || !debut || !fin || parseISO(fin) <= parseISO(debut)) return null;
    return evaluerSejour(villa, debut, fin);
  }, [villa, debut, fin]);

  const nuits = !extrasSeuls && debut && fin && parseISO(fin) > parseISO(debut) ? Math.round((parseISO(fin).getTime() - parseISO(debut).getTime()) / 86400000) : 0;
  // Prix de la nuit proposé : moyenne des prix PriceLabs de la période (modifiable à la main).
  const prixProposeNuit = sejour && sejour.statut === "disponible" && sejour.nuits > 0 ? Math.round((sejour.total / sejour.nuits) * 100) / 100 : null;
  const [prixNuitManuel, setPrixNuitManuel] = useState<string | null>(null);
  const prixNuit = prixNuitManuel ?? (prixProposeNuit != null ? String(prixProposeNuit) : "");

  const menageLogement = villaId ? (menage[villaId] ?? null) : null;
  const menageDefaut = menageLogement ? (devisDevise === "MAD" ? menageLogement.mad : menageLogement.eur) : null;
  const menageDeviseDefaut = devisDevise === "MAD" ? "MAD" : "EUR";
  const [menageActif, setMenageActif] = useState(true);
  const [menagePrixManuel, setMenagePrixManuel] = useState<string | null>(null);
  const menagePrix = menagePrixManuel ?? (menageDefaut != null ? String(menageDefaut) : "");

  // Un extra du catalogue est converti dans la devise du devis (euros vers dirhams x11, dirhams vers
  // euros /10, voir lib/devis-conversion.ts).
  function ligneCatalogue(cle: number, e: EntreeCatalogue, quantite: number): LigneExtra {
    return { cle, type: "extra", libelle: e.nom, quantite: String(quantite), prix: String(convertirPourDevis(e.prix, e.devise, devisDevise)), devise: devisDevise };
  }
  // Extras déjà choisis dans le devis rapide (?extras=id:quantité,...).
  const [extras, setExtras] = useState<LigneExtra[]>(() =>
    (initial.extras ?? []).flatMap((x, i) => {
      const e = catalogue.find((c) => c.id === x.id);
      return e ? [ligneCatalogue(i + 1, e, x.quantite)] : [];
    })
  );
  const [compteur, setCompteur] = useState((initial.extras?.length ?? 0) + 1);
  function ajouterCatalogue(id: string) {
    const e = catalogue.find((c) => c.id === id);
    if (!e) return;
    setExtras((l) => [...l, ligneCatalogue(compteur, e, 1)]);
    setCompteur((c) => c + 1);
  }
  function ajouterLibre() {
    setExtras((l) => [...l, { cle: compteur, type: "libre", libelle: "", quantite: "1", prix: "", devise: devisDevise === "MAD" ? "MAD" : "EUR" }]);
    setCompteur((c) => c + 1);
  }
  function majExtra(cle: number, patch: Partial<LigneExtra>) {
    setExtras((l) =>
      l.map((x) => {
        if (x.cle !== cle) return x;
        // Changer la devise d'une ligne convertit son prix (taux du devis).
        if (patch.devise && patch.devise !== x.devise && nombre(x.prix) > 0 && patch.prix === undefined) {
          return { ...x, ...patch, prix: String(convertirPourDevis(nombre(x.prix), x.devise, patch.devise)) };
        }
        return { ...x, ...patch };
      })
    );
  }

  // Remise : code de fidélité vérifié côté serveur, ou pourcentage libre.
  const [remisePct, setRemisePct] = useState("");
  const [codePromo, setCodePromo] = useState(initial.code);
  const [verification, setVerification] = useState<VerificationCode | null>(null);
  const [verifEnCours, setVerifEnCours] = useState(false);
  async function verifier() {
    if (!codePromo.trim()) return;
    setVerifEnCours(true);
    try {
      const v = await verifierCodePromo(codePromo);
      setVerification(v);
      if (v.ok) setRemisePct(String(v.pourcentage));
    } catch {
      setVerification({ ok: false, erreur: "Vérification impossible." });
    } finally {
      setVerifEnCours(false);
    }
  }

  const [valideJusqu, setValideJusqu] = useState(format(addDays(new Date(), 7), "yyyy-MM-dd"));
  const [note, setNote] = useState("");

  const lignes: LigneDevis[] = useMemo(() => {
    const l: LigneDevis[] = [];
    if (nuits > 0 && nombre(prixNuit) > 0) {
      l.push({ type: "nuits", libelle: `Nuitées${villa ? ` · ${villa.nom}` : ""}`, quantite: nuits, prixUnitaire: nombre(prixNuit), devise: devisDevise });
    }
    if (!extrasSeuls && menageActif && nombre(menagePrix) > 0) {
      l.push({ type: "menage", libelle: "Ménage de fin de séjour", quantite: 1, prixUnitaire: nombre(menagePrix), devise: menageDeviseDefaut });
    }
    for (const e of extras) {
      if (!e.libelle.trim()) continue;
      l.push({ type: e.type, libelle: e.libelle.trim(), quantite: nombre(e.quantite) || 1, prixUnitaire: nombre(e.prix), devise: e.devise });
    }
    return l;
  }, [nuits, prixNuit, villa, devisDevise, menageActif, menagePrix, menageDeviseDefaut, extras, extrasSeuls]);

  const remise = nombre(remisePct) > 0 ? { pourcentage: nombre(remisePct), code: verification?.ok ? verification.code : null } : null;
  const totaux = calculerTotauxDevis(lignes, devisDevise, remise);

  function enregistrer() {
    startTransition(async () => {
      try {
        const r = await creerDevis({
          clientNom,
          clientTelephone: clientTel,
          clientEmail,
          villaId: villa?.id ?? null,
          villaNom: villa?.nom ?? null,
          debut: extrasSeuls ? null : debut || null,
          fin: extrasSeuls ? null : fin || null,
          nuits,
          devise: devisDevise,
          lignes,
          remisePourcentage: remise?.pourcentage ?? 0,
          remiseCode: remise?.code ?? null,
          valideJusqu: valideJusqu || null,
          note,
        });
        toast.success(`Devis ${r.numero} enregistré.`);
        router.push(`/devis/${r.id}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur.");
      }
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="space-y-5">
        <Card>
          <CardContent className="space-y-3">
            <h2 className="text-base font-semibold">Client</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="d-nom">Nom</Label>
                <Input id="d-nom" value={clientNom} onChange={(e) => setClientNom(e.target.value)} placeholder="Prénom Nom" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="d-tel">Téléphone (WhatsApp)</Label>
                <Input id="d-tel" value={clientTel} onChange={(e) => setClientTel(e.target.value)} placeholder="+33 6 ..." inputMode="tel" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="d-mail">E-mail (facultatif)</Label>
                <Input id="d-mail" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} inputMode="email" />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-2 rounded-lg border p-1" role="tablist" aria-label="Type de devis">
          {[
            { v: false, label: "Logement + extras" },
            { v: true, label: "Extras seuls" },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              role="tab"
              aria-selected={extrasSeuls === o.v}
              onClick={() => setExtrasSeuls(o.v)}
              className={`h-10 rounded-md text-sm font-medium ${extrasSeuls === o.v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              {o.label}
            </button>
          ))}
        </div>

        {extrasSeuls ? (
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Devis d&apos;extras seuls</h2>
                <p className="text-xs text-muted-foreground">Sans logement ni dates. Choisis la devise du devis ; chaque extra garde sa propre devise.</p>
              </div>
              <Select value={deviseExtrasSeuls} onValueChange={(d) => setDeviseExtrasSeuls(d as "MAD" | "EUR")}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MAD">Dirhams (MAD)</SelectItem>
                  <SelectItem value="EUR">Euros (€)</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>
        ) : null}

        {!extrasSeuls ? (
        <Card>
          <CardContent className="space-y-3">
            <h2 className="text-base font-semibold">Séjour</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Logement</Label>
                <Select
                  value={villaId}
                  onValueChange={(v) => {
                    setVillaId(v);
                    setPrixNuitManuel(null);
                    setMenagePrixManuel(null);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choisir un logement" />
                  </SelectTrigger>
                  <SelectContent>
                    {villas.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Popover open={calendrierOuvert} onOpenChange={setCalendrierOuvert}>
                <PopoverAnchor asChild>
                  <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                    {(
                      [
                        ["d-debut", "Du", debut, "Arrivée"],
                        ["d-fin", "Au", fin, "Départ"],
                      ] as const
                    ).map(([id, label, valeur, placeholder]) => (
                      <div key={id} className="min-w-0 space-y-1.5">
                        <Label htmlFor={id}>{label}</Label>
                        <Button id={id} type="button" variant="outline" onClick={() => setCalendrierOuvert(true)} className={`w-full justify-start font-normal ${valeur ? "" : "text-muted-foreground"}`}>
                          <CalendarDays className="h-4 w-4" />
                          {/* Téléphone : « lun. 21 déc. », sans l'année, pour tenir dans la demi-largeur (2026-12-21,
                            Fouad : « ça déborde »). */}
                          <span className="min-w-0 truncate">
                            {valeur ? (
                              <>
                                <span className="sm:hidden">{format(parseISO(valeur), "EEE d MMM", { locale: fr })}</span>
                                <span className="hidden sm:inline">{format(parseISO(valeur), "EEE d MMM yyyy", { locale: fr })}</span>
                              </>
                            ) : (
                              placeholder
                            )}
                          </span>
                        </Button>
                      </div>
                    ))}
                  </div>
                </PopoverAnchor>
                <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] p-2">
                  {!villa ? <p className="px-1 text-xs text-muted-foreground">Choisis un logement pour voir ses prix PriceLabs et ses nuits déjà prises.</p> : null}
                  <DisponibiliteCalendar
                    nuitsPrises={calendrierVilla.nuitsPrises}
                    libellesPrix={calendrierVilla.libellesPrix}
                    dernierJour={calendrierVilla.dernierJour}
                    nombreMois={estMobile ? 1 : 2}
                    arrivee={debut}
                    depart={fin}
                    onChange={(a, d) => {
                      setDebut(a);
                      setFin(d);
                      setPrixNuitManuel(null);
                      if (a && d) setCalendrierOuvert(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
            </div>
            {sejour?.statut === "indisponible" ? <p className="text-sm text-destructive">Une ou plusieurs nuits sont déjà prises sur cette période. Tu peux quand même établir le devis avec un prix saisi à la main.</p> : null}
            {sejour?.statut === "invalide" ? <p className="text-sm text-muted-foreground">Période hors du calendrier de prix : saisis le prix de la nuit à la main.</p> : null}
          </CardContent>
        </Card>
        ) : null}

        <Card>
          <CardContent className="space-y-4">
            <h2 className="text-base font-semibold">Lignes du devis</h2>
            {/* Une ligne = libellé, quantité, prix, devise. Sur ordinateur sur une seule rangée ; sur
                téléphone le libellé prend toute la largeur et les chiffres passent dessous : la
                rangée unique (environ 330 px de colonnes fixes) débordait de l'écran (2026-12-21,
                Fouad). */}

            {!extrasSeuls ? (
            <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_4rem] items-end gap-2 text-sm sm:grid-cols-[1fr_5rem_7rem_4.5rem]">
              <div className="col-span-full sm:col-span-1">
                <p className="font-medium">Nuitées</p>
                <p className="text-xs text-muted-foreground">{nuits > 0 ? `${nuits} nuit${nuits > 1 ? "s" : ""}${prixProposeNuit != null && prixNuitManuel == null ? " · prix moyen PriceLabs" : ""}` : "Choisis les dates"}</p>
              </div>
              <Input value={nuits || ""} readOnly aria-label="Nombre de nuits" className="text-right" />
              <Input value={prixNuit} onChange={(e) => setPrixNuitManuel(e.target.value)} inputMode="decimal" aria-label="Prix par nuit" placeholder="Prix / nuit" className="text-right" />
              <span className="pb-2 text-muted-foreground">{devisDevise}</span>
            </div>
            ) : null}

            {!extrasSeuls ? (
            <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_4rem] items-end gap-2 text-sm sm:grid-cols-[1fr_5rem_7rem_4.5rem]">
              <label className="col-span-full flex items-center gap-2 sm:col-span-1">
                <input type="checkbox" checked={menageActif} onChange={(e) => setMenageActif(e.target.checked)} className="h-4 w-4 accent-primary" />
                <span>
                  <span className="font-medium">Ménage de fin de séjour</span>
                  {villa && !menageLogement ? <span className="block text-xs text-muted-foreground">Compris dans le loyer de ce logement</span> : null}
                </span>
              </label>
              <Input value="1" readOnly aria-label="Quantité ménage" className="text-right" />
              <Input value={menagePrix} onChange={(e) => setMenagePrixManuel(e.target.value)} inputMode="decimal" disabled={!menageActif} aria-label="Prix du ménage" className="text-right" />
              <span className="pb-2 text-muted-foreground">{menageDeviseDefaut}</span>
            </div>
            ) : null}

            {extras.map((e) => (
              <div key={e.cle} className="grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem_2.25rem] items-center gap-2 text-sm sm:grid-cols-[1fr_5rem_7rem_4.5rem_2rem] border-t pt-3 sm:border-t-0 sm:pt-0">
                <Input value={e.libelle} onChange={(ev) => majExtra(e.cle, { libelle: ev.target.value })} placeholder={e.type === "libre" ? "Description de la ligne" : ""} aria-label="Libellé" className="col-span-full sm:col-span-1" />
                <Input value={e.quantite} onChange={(ev) => majExtra(e.cle, { quantite: ev.target.value })} inputMode="decimal" aria-label="Quantité" className="text-right" />
                <Input value={e.prix} onChange={(ev) => majExtra(e.cle, { prix: ev.target.value })} inputMode="decimal" aria-label="Prix unitaire" className="text-right" />
                <Select value={e.devise} onValueChange={(d) => majExtra(e.cle, { devise: d })}>
                  <SelectTrigger className="w-full px-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEVISES.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" variant="ghost" size="icon" onClick={() => setExtras((l) => l.filter((x) => x.cle !== e.cle))} aria-label="Retirer la ligne">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              {catalogue.length > 0 ? (
                <Select value="" onValueChange={ajouterCatalogue}>
                  <SelectTrigger className="w-full sm:w-72">
                    <SelectValue placeholder="Ajouter un extra du catalogue" />
                  </SelectTrigger>
                  <SelectContent>
                    {[...new Set(catalogue.map((c) => c.categorie ?? "Autres"))].sort((a, b) => a.localeCompare(b, "fr")).map((cat) => (
                      <SelectGroup key={cat}>
                        <SelectLabel>{cat}</SelectLabel>
                        {catalogue
                          .filter((c) => (c.categorie ?? "Autres") === cat)
                          .map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.nom} · {formaterMontant(c.prix, c.devise)}
                              {c.societe ? ` · ${c.societe}` : ""}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-xs text-muted-foreground">Le catalogue d&apos;extras est vide : l&apos;administrateur peut le remplir dans « Catalogue extras ».</p>
              )}
              <Button type="button" variant="outline" size="sm" onClick={ajouterLibre}>
                <Plus className="h-3.5 w-3.5" />
                Ligne libre
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <h2 className="text-base font-semibold">Remise et validité</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="d-code">Code promo (fidélité)</Label>
                <div className="flex gap-2">
                  <Input
                    id="d-code"
                    placeholder="SH10-XXXX"
                    value={codePromo}
                    onChange={(e) => {
                      setCodePromo(e.target.value.toUpperCase());
                      setVerification(null);
                    }}
                    className="font-mono uppercase"
                  />
                  <Button type="button" variant="outline" disabled={verifEnCours || !codePromo.trim()} onClick={verifier}>
                    {verifEnCours ? "…" : "Appliquer"}
                  </Button>
                </div>
                {verification && !verification.ok ? <p className="text-xs text-destructive">{verification.erreur}</p> : null}
                {verification?.ok ? <p className="text-xs text-emerald-700">Code de {verification.guestName} : -{verification.pourcentage} % sur les nuitées. À marquer utilisé dans Clients une fois la réservation faite.</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="d-pct">Ou remise en %</Label>
                <Input
                  id="d-pct"
                  value={remisePct}
                  onChange={(e) => {
                    setRemisePct(e.target.value);
                    setVerification(null);
                  }}
                  inputMode="decimal"
                  placeholder="0"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="d-valide">Valable jusqu&apos;au</Label>
                <Input id="d-valide" type="date" value={valideJusqu} onChange={(e) => setValideJusqu(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="d-note">Note interne (non envoyée au client)</Label>
                <Textarea id="d-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="lg:sticky lg:top-4">
        <CardContent className="space-y-3">
          <h2 className="text-base font-semibold">Récapitulatif</h2>
          {lignes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Les lignes apparaissent ici au fur et à mesure.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {lignes.map((l, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate text-muted-foreground">
                    {l.libelle}
                    {l.quantite !== 1 ? ` × ${l.quantite}` : ""}
                  </span>
                  <span className="shrink-0">{formaterMontant(montantLigne(l), l.devise)}</span>
                </li>
              ))}
            </ul>
          )}
          {totaux.remises.length > 0 ? (
            <div className="flex justify-between border-t pt-2 text-sm text-emerald-700">
              <span>Remise -{remise?.pourcentage} %</span>
              <span>-{formaterTotaux(totaux.remises, devisDevise)}</span>
            </div>
          ) : null}
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <span>Total</span>
            <span className="text-right">{formaterTotaux(totaux.totaux, devisDevise)}</span>
          </div>
          {totaux.totaux.length > 1 ? <p className="text-xs text-muted-foreground">Plusieurs devises : les montants ne sont pas additionnés entre eux.</p> : null}
          <Button type="button" className="w-full" disabled={enCours || !clientNom.trim() || lignes.length === 0} onClick={enregistrer}>
            {enCours ? "Enregistrement…" : "Enregistrer le devis"}
          </Button>
          <p className="text-xs text-muted-foreground">Le devis est créé en brouillon : tu l&apos;envoies ensuite depuis sa fiche.</p>
        </CardContent>
      </Card>
    </div>
  );
}
