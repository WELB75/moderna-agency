"use client";

import { createContext, useContext } from "react";
import type { RoleAcces } from "@/lib/acces-roles";

// Rôle du compte connecté, posé par le layout de l'app (serveur) pour que le menu (barre latérale,
// barre du bas, grille « Plus ») ne montre que les pages permises — voir lib/acces-roles.ts.
// Le contrôle réel reste côté serveur (src/proxy.ts) : ici ce n'est que de l'affichage.
const RoleContext = createContext<RoleAcces>("membre");

export function RoleProvider({ role, children }: { role: RoleAcces; children: React.ReactNode }) {
  return <RoleContext.Provider value={role}>{children}</RoleContext.Provider>;
}

export function useRoleAcces(): RoleAcces {
  return useContext(RoleContext);
}
