"use server";

import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { ecarterTacheAvecLibelle } from "@/lib/pression";

export async function ecarter(formData: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  const cle = String(formData.get("cle") ?? "");
  if (!cle) return;
  await ecarterTacheAvecLibelle(cle, user.fullName ?? user.primaryEmailAddress?.emailAddress ?? user.id);
  revalidatePath("/relances");
}
