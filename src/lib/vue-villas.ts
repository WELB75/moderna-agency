import { currentUser } from "@clerk/nextjs/server";
import { sql, type SQL } from "drizzle-orm";
import { villas } from "@/db/schema";
import { normaliserEmail } from "@/lib/acces";
import { perimetreDesEmails, typeVisible, type Perimetre } from "@/lib/perimetre-logements";

export { typeVisible, type Perimetre };

// Périmètre du compte connecté (voir perimetre-logements.ts) : « tout » pour les administrateurs.
export async function perimetreDuCompte(): Promise<Perimetre> {
  try {
    const user = await currentUser();
    return perimetreDesEmails((user?.emailAddresses ?? []).map((e) => normaliserEmail(e.emailAddress)));
  } catch {
    return "tout";
  }
}

// Condition SQL sur le type du logement (villas.type) selon le périmètre ; undefined = pas de filtre.
// Cohérente avec typeVisible : les lignes sans logement restent pour les villas.
export function filtreTypeLogement(p: Perimetre): SQL | undefined {
  if (p === "tout") return undefined;
  if (p === "appartements") return sql`${villas.type} = 'appartement'`;
  return sql`${villas.type} is distinct from 'appartement'`;
}
