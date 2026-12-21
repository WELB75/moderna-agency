import { cn } from "@/lib/utils";

// Écran de lancement de l'app (2026-12-21, Fouad : « quand on lance l'application, j'aimerais bien
// une petite animation au lieu d'un écran noir »). L'écran noir venait de l'attente du serveur :
// le back-office ne renvoyait rien tant que la session et les notifications n'étaient pas
// chargées ((app)/layout.tsx), et l'iPhone reste noir tant que la page n'a rien affiché.
// Désormais cet écran part tout de suite, avant ces chargements, puis l'app le remplace.
//
// Même bordeaux que l'icône de l'écran d'accueil : on touche l'icône, l'étoile s'anime au centre,
// on ne voit pas de rupture. Uniquement du CSS (globals.css, « lancement-* ») : l'animation tourne
// dès l'arrivée du HTML, avant même que le JavaScript de la page soit chargé.
//
// sortie : la même image posée par-dessus l'app une fois chargée, qui s'efface en 0,4 s pour passer
// en fondu du lancement à l'app plutôt que d'un coup. Elle ne bloque aucun appui (pointer-events).
export function EcranLancement({ sortie = false }: { sortie?: boolean }) {
  return (
    <div
      className={cn("lancement", sortie && "lancement-sortie")}
      role={sortie ? undefined : "status"}
      aria-label={sortie ? undefined : "Chargement de Superhosts"}
      aria-hidden={sortie || undefined}
    >
      <div className="lancement-centre">
        <div className="lancement-etoile">
          <span className="lancement-onde" />
          <svg viewBox="0 0 32 32" width="104" height="104" aria-hidden>
            <path d="M16 6.5l2.6 6.9 6.9 2.6-6.9 2.6L16 25.5l-2.6-6.9L6.5 16l6.9-2.6z" fill="#fff" />
            <circle cx="16" cy="16" r="2.4" fill="#660033" />
          </svg>
        </div>
        <p className="lancement-nom">superhosts</p>
        <span className="lancement-barre" />
      </div>
    </div>
  );
}
