// Paiements d'un loyer en plusieurs fois (Kamel, 2026-12-05 : « c'est encaissé, mais une partie en
// virement et une partie en liquide en dirhams, configure aussi ce genre de cas »). Jusqu'ici une
// réservation en direct n'avait qu'un montant reçu et qu'un moyen de paiement, dans une seule
// devise : impossible de noter « 1 500 € par virement + 7 500 MAD en espèces ».
// Chaque paiement garde son montant, SA devise et son moyen. Le « montant reçu » de la réservation
// (dans la devise du loyer) reste la référence du reste de l'app : c'est la somme des paiements,
// convertis (dirham fixe : 10 MAD = 1 €). Fichier sans accès base : testé avec node --test.

export type MoyenEncaissement = "especes" | "virement" | "proprietaire" | "carte";

export const MOYENS_ENCAISSEMENT: { code: MoyenEncaissement; label: string }[] = [
  { code: "especes", label: "Espèces" },
  { code: "virement", label: "Virement" },
  { code: "carte", label: "Carte" },
  { code: "proprietaire", label: "Reçu par le propriétaire" },
];

export type Encaissement = {
  id: string;
  montant: number;
  devise: string; // EUR, MAD, USD, GBP
  moyen: MoyenEncaissement;
  // Le même montant dans la devise du loyer : c'est lui qui s'ajoute au « montant reçu ».
  montantDeviseResa: number;
  par: string | null;
  le: string; // ISO
};

export type EtatEncaissements = {
  encaissements: Encaissement[];
  devise: string; // devise du loyer
  loyerTotal: number | null;
  montantPaye: number;
};

export function libelleMoyen(m: string): string {
  return MOYENS_ENCAISSEMENT.find((x) => x.code === m)?.label ?? m;
}

function montantCourt(n: number, devise: string): string {
  const code = /^(mad|dh|dhs)$/i.test(devise.trim()) ? "MAD" : devise.trim().toUpperCase() || "EUR";
  const nombre = n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).replace(/[  ]/g, " ");
  return `${nombre} ${code === "EUR" ? "€" : code === "USD" ? "$" : code === "GBP" ? "£" : code}`;
}

// « Virement 1 500 € + Espèces 7 500 MAD » : le moyen de paiement affiché sur la réservation.
// Deux paiements du même moyen et de la même devise sont regroupés.
export function resumeEncaissements(liste: Pick<Encaissement, "montant" | "devise" | "moyen">[]): string {
  const groupes = new Map<string, { moyen: string; devise: string; montant: number }>();
  for (const e of liste) {
    const cle = `${e.moyen}|${e.devise.toUpperCase()}`;
    const g = groupes.get(cle) ?? { moyen: e.moyen, devise: e.devise, montant: 0 };
    g.montant = Math.round((g.montant + e.montant) * 100) / 100;
    groupes.set(cle, g);
  }
  return [...groupes.values()].map((g) => `${libelleMoyen(g.moyen)} ${montantCourt(g.montant, g.devise)}`).join(" + ");
}
