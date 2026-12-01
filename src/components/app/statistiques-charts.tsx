"use client";

import type { CSSProperties } from "react";
import { Bar, BarChart, Line, LineChart, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { MOIS_LABELS, type TypeStats } from "@/lib/logement-stats";

export type PortfolioMoisStats = {
  ca: number;
  tauxOccupation: number; // 0-100
};

// Couleur de l'année précédente : bleu-gris, bien distinct du rose de l'année en cours en thème
// clair comme sombre (Kamel, 2026-12-01 : « des graphiques de l'année dernière avec une autre couleur »).
const COULEUR_ANNEE_PRECEDENTE = "#6fa8c7";

function configs(annee: number) {
  const ca: ChartConfig = {
    ca: { label: `${annee} (EUR)`, color: "var(--chart-1)" },
    caPrec: { label: `${annee - 1} (EUR)`, color: COULEUR_ANNEE_PRECEDENTE },
  };
  const occupation: ChartConfig = {
    tauxOccupation: { label: `${annee} (%)`, color: "var(--chart-1)" },
    tauxPrec: { label: `${annee - 1} (%)`, color: COULEUR_ANNEE_PRECEDENTE },
  };
  return { ca, occupation };
}

function Legende({ annee }: { annee: number }) {
  return (
    <div className="mb-2 flex items-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--chart-1)" }} />
        {annee}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COULEUR_ANNEE_PRECEDENTE }} />
        {annee - 1}
      </span>
    </div>
  );
}

// Fond à pois façon docs.stripe.com/stripe-apps/components/barchart — inspecté en direct
// (capture d'écran réelle du composant BarChart live) : leurs graphiques posent les barres/la
// courbe sur un quadrillage de points plutôt que des lignes pleines. Kamel, 2026-09-08.
const DOT_GRID_STYLE: CSSProperties = {
  backgroundImage: "radial-gradient(circle, var(--border) 1px, transparent 1px)",
  backgroundSize: "16px 16px",
};

// Vue d'ensemble du portefeuille au-dessus du tableau détaillé par logement — les deux
// indicateurs qui manquaient pour se comparer à un vrai dashboard analytics. Kamel, 2026-09-04,
// style graphique repris de Stripe le 2026-09-08.
const LIBELLE_PERIMETRE: Record<TypeStats, string> = {
  villa: "Villas, par mois",
  appartement: "Appartements, par mois",
  total: "Portefeuille complet, par mois",
};

export function StatistiquesCharts({
  mois,
  moisPrecedent,
  annee,
  perimetre,
}: {
  mois: PortfolioMoisStats[];
  moisPrecedent: PortfolioMoisStats[];
  annee: number;
  perimetre: TypeStats;
}) {
  const { ca: caConfig, occupation: occupationConfig } = configs(annee);
  const data = mois.map((m, i) => ({
    month: MOIS_LABELS[i],
    ca: Math.round(m.ca),
    caPrec: Math.round(moisPrecedent[i]?.ca ?? 0),
    tauxOccupation: Math.round(m.tauxOccupation),
    tauxPrec: Math.round(moisPrecedent[i]?.tauxOccupation ?? 0),
  }));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Chiffre d&apos;affaires</CardTitle>
          <CardDescription>{LIBELLE_PERIMETRE[perimetre]}</CardDescription>
        </CardHeader>
        <CardContent>
          <Legende annee={annee} />
          <ChartContainer config={caConfig} className="max-h-64 w-full" style={DOT_GRID_STYLE}>
            <BarChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
              <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={44} />
              <ChartTooltip content={<ChartTooltipContent />} cursor={false} />
              <Bar dataKey="caPrec" fill="var(--color-caPrec)" radius={0} maxBarSize={16} />
              <Bar dataKey="ca" fill="var(--color-ca)" radius={0} maxBarSize={16} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Taux d&apos;occupation</CardTitle>
          <CardDescription>{LIBELLE_PERIMETRE[perimetre]}</CardDescription>
        </CardHeader>
        <CardContent>
          <Legende annee={annee} />
          <ChartContainer config={occupationConfig} className="max-h-64 w-full" style={DOT_GRID_STYLE}>
            <LineChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
              <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={36} unit="%" domain={[0, 100]} />
              <ChartTooltip content={<ChartTooltipContent />} cursor={false} />
              <Line
                dataKey="tauxPrec"
                type="monotone"
                stroke="var(--color-tauxPrec)"
                strokeWidth={2}
                dot={{ r: 2.5, fill: "var(--color-tauxPrec)", strokeWidth: 0 }}
                isAnimationActive={false}
              />
              <Line
                dataKey="tauxOccupation"
                type="monotone"
                stroke="var(--color-tauxOccupation)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "var(--color-tauxOccupation)", strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}
