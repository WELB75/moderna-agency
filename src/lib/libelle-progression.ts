// « 5/6 passeports » → « Passeports 5/6 » : la forme courte utilisée dans les listes de l'accueil.
export function libelleProgression(progression: string): string {
  return progression.includes("/") ? `Passeports ${progression.split(" ")[0]}` : progression.charAt(0).toUpperCase() + progression.slice(1);
}
