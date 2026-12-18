import { DataVue } from "@/components/app/data-vue";
import { chargerClientsData } from "@/lib/data-clients-chargement";
import { lireFiltres } from "@/lib/data-clients";
import { nowInMorocco } from "@/lib/now";

// Onglet « Data » (Kamel, 2026-12-18) : tous les clients depuis le début, un par ligne, classés.
// Administrateurs seulement (CHEMINS_ADMIN_SEULEMENT dans lib/acces-roles.ts). L'affichage est
// dans components/app/data-vue.tsx, le calcul dans lib/data-clients.ts.
export default async function DataPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(Array.isArray(params.page) ? params.page[0] : params.page)) || 1);
  return <DataVue tous={await chargerClientsData(nowInMorocco())} filtres={lireFiltres(params)} page={page} />;
}
