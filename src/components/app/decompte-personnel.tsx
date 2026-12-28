import { calculerDecompte, type AffectationDecompte } from "@/lib/decompte-personnel";
import type { RepasLigne } from "@/lib/cuisine-repas-format";
import type { PersonnelAssigne } from "@/components/app/personnel-affectation-editor";
import { cn } from "@/lib/utils";

const mad = (n: number) => `${Math.round(n).toLocaleString("fr-FR").replace(/ /g, " ")} MAD`;

const versAffectation = (a: PersonnelAssigne): AffectationDecompte => ({ personnelId: a.personnelId, nom: a.nom, nbJours: a.nbJours, avecDejeuner: a.avecDejeuner, nbRepas: a.nbRepas ?? null, montantMenage: a.montantMenage ?? null, faitAt: a.faitAt, payeAt: a.payeAt });

// « Décompte » d'un séjour pour Mohamed (Kamel, 2026-12-19) : ce qu'il remet à chaque personne
// (cuisinière, femme de ménage), ce que le client paie pour la cuisinière et ce que Moderna garde.
// Se calcule tout seul à partir des affectations : personne choisie, nombre de jours, petit-déjeuner
// seul ou petit-déjeuner + déjeuner.
export function DecomptePersonnel({
  checkIn,
  checkOut,
  cuisine,
  menageSejour,
  menageDepart,
  grosMenage = [],
  payeParProprietaireNoms,
  cuisineIncluse,
  petitDejOffert = false,
  villa,
  repas,
}: {
  checkIn: Date;
  checkOut: Date;
  cuisine: PersonnelAssigne[];
  menageSejour: PersonnelAssigne[];
  menageDepart: PersonnelAssigne[];
  grosMenage?: PersonnelAssigne[];
  payeParProprietaireNoms: string[];
  cuisineIncluse: boolean;
  petitDejOffert?: boolean;
  villa: { domaineNom: string | null; nbChambres: number | null } | null;
  repas?: RepasLigne[];
}) {
  if (cuisine.length + menageSejour.length + menageDepart.length + grosMenage.length === 0) return null;
  const d = calculerDecompte({
    checkIn: new Date(checkIn),
    checkOut: new Date(checkOut),
    cuisine: cuisine.map(versAffectation),
    menageSejour: menageSejour.map(versAffectation),
    menageDepart: menageDepart.map(versAffectation),
    grosMenage: grosMenage.map(versAffectation),
    payeParProprietaireNoms,
    cuisineIncluse,
    petitDejOffert,
    villa,
    repas,
  });

  return (
    <section className="space-y-3 rounded-xl border-2 border-foreground/80 bg-card p-3" aria-label="Décompte">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide">Décompte du séjour</h3>
        <p className={cn("text-sm font-semibold", d.totalADonner === 0 ? "text-emerald-700" : "")}>
          {d.totalADonner === 0 ? "Tout est payé" : `Reste à remettre : ${mad(d.totalADonner)}`}
        </p>
      </div>

      <div className="space-y-2">
        {d.personnes.map((p) => (
          <div key={p.personnelId} className="rounded-lg bg-muted/50 p-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-base font-semibold">À donner à {p.nom}</p>
              <p className="text-lg font-bold tabular-nums">{mad(p.total)}</p>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-sm text-muted-foreground">
              {p.cuisine.map((l, i) => (
                <li key={`c${i}`} className="flex justify-between gap-3">
                  <span>
                    Cuisine : {l.nbRepas} repas sur {l.jours} jour{l.jours > 1 ? "s" : ""} × 100 MAD
                    {l.parProprietaire ? " · payée par le propriétaire" : ""}
                  </span>
                  <span className={cn("shrink-0 tabular-nums", l.payee && "text-emerald-700")}>
                    {mad(l.total)}
                    {l.payee ? " · payée" : ""}
                  </span>
                </li>
              ))}
              {p.menages.map((l, i) => (
                <li key={`m${i}`} className="flex justify-between gap-3">
                  <span>
                    {l.libelle}
                    {l.parProprietaire ? " · payé par le propriétaire" : l.fait ? "" : " · pas encore fait"}
                  </span>
                  <span className={cn("shrink-0 tabular-nums", l.payee && "text-emerald-700")}>
                    {mad(l.total)}
                    {l.payee ? " · payé" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {d.cuisine ? (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cuisinière : ce que le client paie et ce que Moderna garde</p>
          {cuisineIncluse ? (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">Cuisinière comprise dans le loyer : le client ne paie rien en plus, Moderna paie {mad(d.cuisine.cuisiniereRecoit)}.</p>
          ) : (
            <div className="grid grid-cols-3 overflow-hidden rounded-lg border text-center">
              <div className="p-2.5">
                <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">Le client paie</p>
                <p className="text-base font-bold tabular-nums">{mad(d.cuisine.clientPaie)}</p>
              </div>
              <div className="border-l p-2.5">
                <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">Cuisinière reçoit</p>
                <p className="text-base font-bold tabular-nums">{mad(d.cuisine.cuisiniereRecoit)}</p>
              </div>
              <div className="border-l bg-emerald-50 p-2.5 dark:bg-emerald-950/30">
                <p className="text-[0.6875rem] uppercase tracking-wide text-emerald-800 dark:text-emerald-300">Moderna garde</p>
                <p className="text-base font-bold tabular-nums text-emerald-800 dark:text-emerald-300">{mad(d.cuisine.modernaGarde)}</p>
              </div>
            </div>
          )}
          {petitDejOffert ? <p className="mt-1.5 text-xs font-medium">Petit-déjeuner offert : cuisinière, courses et essence aux frais de Moderna, rien à demander au client ni au propriétaire.</p> : null}
          <p className="mt-1.5 text-xs text-muted-foreground">
            Chaque repas (petit-déjeuner, déjeuner ou dîner) = 100 MAD pour la cuisinière. Par jour : 1 repas = client 200, cuisinière 100, Moderna 100 ; 2 repas = client 300, cuisinière 200, Moderna 100 ; les 3 repas = client 500, cuisinière 300, Moderna 200.
          </p>
        </div>
      ) : null}
    </section>
  );
}
