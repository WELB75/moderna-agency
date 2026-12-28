import type { Releve } from "@/lib/releve";
import { loyerNet } from "@/lib/releve";

export const euros = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;
export const jourCourt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const nomMois = (mois: string) => {
  const s = new Date(`${mois}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function Ligne({ libelle, valeur, fort }: { libelle: string; valeur: string; fort?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${fort ? "font-semibold" : ""}`}>
      <span className="min-w-0 truncate">{libelle}</span>
      <span className="shrink-0 tabular-nums">{valeur}</span>
    </div>
  );
}

// Le calcul du solde, ligne par ligne — même présentation pour l'équipe et pour le propriétaire.
export function CalculReleve({ releve }: { releve: Releve }) {
  return (
    <div className="space-y-1 text-sm">
      {releve.loyers.map((l) => (
        <Ligne key={l.reservationId} libelle={`${l.nom} · ${jourCourt(l.arrivee)} → ${jourCourt(l.depart)}`} valeur={euros(loyerNet(l))} />
      ))}
      <Ligne libelle="Loyers nets de commission" valeur={euros(releve.totalLoyers)} fort />
      <div className="border-t pt-1" />
      <Ligne libelle="Reçu par Moderna" valeur={euros(releve.recuModerna)} />
      <Ligne libelle="Gestion 20 %" valeur={`− ${euros(releve.gestion)}`} />
      {releve.depenses.map((d) => (
        <Ligne key={d.id} libelle={`${d.libelle} · ${jourCourt(d.date)}`} valeur={`− ${euros(d.montant)}`} />
      ))}
      {releve.dejaVerse > 0 ? <Ligne libelle="Déjà versé" valeur={`− ${euros(releve.dejaVerse)}`} /> : null}
    </div>
  );
}
