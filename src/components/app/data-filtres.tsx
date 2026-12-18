"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { lienData, PAYS_INCONNU, type FiltresData } from "@/lib/data-clients";
import { SOURCE_META, type CanalKey } from "@/lib/canal";
import { cn } from "@/lib/utils";

// Filtres de l'onglet Data : chaque choix réécrit l'adresse, la page se recalcule côté serveur
// (comme Statistiques). Listes déroulantes natives : sur téléphone elles ouvrent le sélecteur du
// système, le plus simple à manier au doigt.
const CHAMP = "h-10 min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm dark:bg-input/30";

export function DataFiltres({ filtres, pays, paysInconnu, canaux, annees }: { filtres: FiltresData; pays: { nom: string; clients: number }[]; paysInconnu: number; canaux: CanalKey[]; annees: number[] }) {
  const router = useRouter();
  const [enCours, start] = useTransition();
  const [q, setQ] = useState(filtres.q);
  const dernierQ = useRef(filtres.q);

  const aller = (patch: Partial<FiltresData>) => start(() => router.replace(lienData({ ...filtres, q, ...patch }), { scroll: false }));

  // Recherche : on attend la fin de la frappe avant de recharger.
  useEffect(() => {
    if (q === dernierQ.current) return;
    const t = setTimeout(() => {
      dernierQ.current = q;
      start(() => router.replace(lienData({ ...filtres, q }), { scroll: false }));
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const actifs = Boolean(filtres.canal || filtres.pays || filtres.annee || filtres.contact || filtres.fideles || filtres.q);

  return (
    <div className={cn("space-y-2 transition-opacity", enCours && "opacity-60")}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nom, numéro, e-mail, logement…"
          aria-label="Rechercher un client"
          className={cn(CHAMP, "w-full pl-9")}
        />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <select aria-label="Pays" value={filtres.pays ?? ""} onChange={(e) => aller({ pays: e.target.value || null })} className={cn(CHAMP, "sm:max-w-[13rem]")}>
          <option value="">Pays</option>
          {pays.map((p) => (
            <option key={p.nom} value={p.nom}>
              {p.nom} ({p.clients})
            </option>
          ))}
          {paysInconnu > 0 ? <option value={PAYS_INCONNU}>Pays inconnu ({paysInconnu})</option> : null}
        </select>
        <select aria-label="Canal" value={filtres.canal ?? ""} onChange={(e) => aller({ canal: (e.target.value || null) as CanalKey | null })} className={CHAMP}>
          <option value="">Canal</option>
          {canaux.map((c) => (
            <option key={c} value={c}>
              {SOURCE_META[c].label}
            </option>
          ))}
        </select>
        <select aria-label="Année du séjour" value={filtres.annee ?? ""} onChange={(e) => aller({ annee: e.target.value ? Number(e.target.value) : null })} className={CHAMP}>
          <option value="">Année</option>
          {annees.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select aria-label="Coordonnées" value={filtres.contact ?? ""} onChange={(e) => aller({ contact: (e.target.value || null) as FiltresData["contact"] })} className={CHAMP}>
          <option value="">Coordonnées</option>
          <option value="telephone">Avec numéro</option>
          <option value="email">Avec e-mail</option>
          <option value="sans-telephone">Sans numéro</option>
        </select>
        <select aria-label="Tri" value={filtres.tri} onChange={(e) => aller({ tri: e.target.value as FiltresData["tri"] })} className={CHAMP}>
          <option value="recent">Plus récents</option>
          <option value="sejours">Plus de séjours</option>
          <option value="nom">Nom A → Z</option>
        </select>
        <label className={cn(CHAMP, "flex cursor-pointer items-center gap-2 whitespace-nowrap", filtres.fideles && "border-primary/50 bg-primary/5")}>
          <input type="checkbox" checked={filtres.fideles} onChange={(e) => aller({ fideles: e.target.checked })} className="h-4 w-4 accent-[var(--primary)]" />
          Fidèles
        </label>
        {actifs ? (
          <button
            type="button"
            onClick={() => {
              setQ("");
              dernierQ.current = "";
              start(() => router.replace(lienData({ type: filtres.type, tri: filtres.tri }), { scroll: false }));
            }}
            className="col-span-2 inline-flex h-10 items-center justify-center gap-1 rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground sm:col-auto md:h-9"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            Effacer
          </button>
        ) : null}
      </div>
    </div>
  );
}
