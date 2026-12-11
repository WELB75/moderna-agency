import { currentUser } from "@clerk/nextjs/server";
import { caisseSeuleDeLEmail, type CaissePerso } from "@/lib/caisses-perso";

// La caisse unique à laquelle le compte connecté a droit, ou null s'il voit tout (admin, manager).
export async function caisseSeuleDuCompte(): Promise<CaissePerso | null> {
  try {
    const user = await currentUser();
    return caisseSeuleDeLEmail((user?.emailAddresses ?? []).map((e) => e.emailAddress));
  } catch {
    return null;
  }
}

// Refuse l'action si le compte est limité à sa caisse et que celle-ci n'est pas la sienne.
export async function exigerAccesCaisse(caisse: string): Promise<void> {
  const seule = await caisseSeuleDuCompte();
  if (seule && seule !== caisse) throw new Error("Tu n'as accès qu'à ta propre caisse.");
}
