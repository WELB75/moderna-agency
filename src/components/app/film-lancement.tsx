import { Etoiles, Nuages, Terre } from "@/components/app/decor-ciel";
import { Logo } from "@/components/app/logo";

// Ouverture de l'app (Kamel, 2026-12-25, surprise pour l'équipe) : le logo traverse les nuages,
// quitte la Terre et file vers les étoiles, en un peu moins de 4 secondes. L'app se charge dessous
// pendant ce temps. Uniquement du CSS (globals.css, « film-* ») : ça part dès l'arrivée du HTML.
//
// Une fois par ouverture : un rechargement ou une mise à jour garde le petit écran bordeaux
// (ecran-lancement.tsx). Un appui passe le film. Posé hors du <Suspense> du layout, sinon il
// repartirait de zéro à l'arrivée de l'app.
const SCRIPT = `try{var d=document.documentElement;if(sessionStorage.getItem("sh-film"))d.dataset.film="vu";else{sessionStorage.setItem("sh-film","1");document.addEventListener("click",function f(e){var c=e.target.closest&&e.target.closest(".film");if(c)d.dataset.film="vu";document.removeEventListener("click",f)})}}catch(e){}`;

export function FilmLancement() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <div className="film fixed inset-0 overflow-hidden bg-gradient-to-b from-[#03040f] via-[#0a0f2c] to-[#1c2a5c]" aria-hidden>
        <Etoiles nombre={45} />
        <div className="film-terre absolute inset-0"><Terre /></div>
        <div className="film-ciel absolute inset-0 bg-gradient-to-b from-[#8cc4ee] via-[#cfe7f8] to-white"><Nuages /></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="film-logo relative">
            <span className="film-trainee absolute left-1/2 top-[88%] h-[34vh] w-10 -translate-x-1/2 rounded-full bg-gradient-to-b from-white/90 via-[#ffb3d1]/50 to-transparent blur-md" />
            <span className="relative block drop-shadow-[0_0_26px_rgba(255,190,215,0.6)]"><Logo size={96} /></span>
          </div>
        </div>
        <svg viewBox="0 0 32 32" className="film-etoile absolute left-1/2 top-[24%] -ml-7 size-14 drop-shadow-[0_0_16px_rgba(255,255,255,0.95)]">
          <path d="M16 1l3 12 12 3-12 3-3 12-3-12-12-3 12-3z" fill="#fff" />
        </svg>
        <p className="film-nom absolute inset-x-0 top-[38%] text-center text-3xl font-bold tracking-[-0.03em] text-white">superhosts</p>
      </div>
    </>
  );
}
