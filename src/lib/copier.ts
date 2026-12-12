// Copie dans le presse-papiers (Kamel, 2026-12-12 : « Imane n'arrive pas à copier la fiche et le
// lien du syndic »). navigator.clipboard est refusé dans certains cas (page pas au premier plan,
// geste de l'utilisateur expiré après un enregistrement, navigateur intégré) : on retombe alors sur
// l'ancienne méthode, et si rien ne marche on lève une erreur pour que l'appelant puisse le dire
// (avant, plusieurs boutons échouaient en silence).
export async function copierTexte(texte: string): Promise<void> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texte);
      return;
    }
  } catch {
    // on tente le repli ci-dessous
  }
  const zone = document.createElement("textarea");
  zone.value = texte;
  zone.setAttribute("readonly", "");
  zone.style.position = "fixed";
  zone.style.top = "0";
  zone.style.left = "0";
  zone.style.opacity = "0";
  // Dans la fenêtre ouverte s'il y en a une : en dehors, le piège à focus l'empêcherait de prendre la sélection.
  const parent = (document.querySelector('[role="dialog"]') as HTMLElement | null) ?? document.body;
  parent.appendChild(zone);
  zone.focus();
  zone.select();
  zone.setSelectionRange(0, texte.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } finally {
    parent.removeChild(zone);
  }
  if (!ok) throw new Error("Copie impossible sur cet appareil.");
}
