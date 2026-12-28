import { Ascension, Etoiles, SurMarrakech } from "@/components/app/decor-ciel";
import { Logo } from "@/components/app/logo";

// Ouverture de l'app (Kamel, 2026-12-25, surprise pour l'équipe) : le logo décolle de Marrakech, on
// monte avec lui à travers les nuages, le Maroc puis la Terre s'effacent, et il ne reste que
// l'espace. 5 secondes. L'app se charge dessous pendant ce temps. Uniquement du CSS (globals.css,
// « film-* » et « asc-* ») : ça part dès l'arrivée du HTML.
//
// Une fois par ouverture : un rechargement ou une mise à jour garde le petit écran bordeaux
// (ecran-lancement.tsx). Un appui passe le film. Posé hors du <Suspense> du layout, sinon il
// repartirait de zéro à l'arrivée de l'app.
const SCRIPT = `try{var d=document.documentElement;if(sessionStorage.getItem("sh-film"))d.dataset.film="vu";else{sessionStorage.setItem("sh-film","1");document.addEventListener("click",function f(e){var c=e.target.closest&&e.target.closest(".film");if(c)d.dataset.film="vu";document.removeEventListener("click",f)})}}catch(e){}`;

export function FilmLancement() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <div className="film fixed inset-0 overflow-hidden bg-gradient-to-b from-[#010208] via-[#040716] to-[#0b1230]" aria-hidden>
        <div className="asc-etoiles absolute inset-0"><Etoiles /></div>
        <Ascension />
        <SurMarrakech>
          <div className="film-logo relative">
            <span className="film-trainee absolute left-1/2 top-[88%] h-[26vh] w-8 -translate-x-1/2 rounded-full bg-gradient-to-b from-white/90 via-[#ffb3d1]/50 to-transparent blur-md" />
            <span className="relative block drop-shadow-[0_0_26px_rgba(255,190,215,0.9)]"><Logo size={64} /></span>
          </div>
        </SurMarrakech>
        <svg viewBox="0 0 32 32" className="film-etoile absolute left-1/2 top-[20%] -ml-7 size-14 drop-shadow-[0_0_16px_rgba(255,255,255,0.95)]">
          <path d="M16 1l3 12 12 3-12 3-3 12-3-12-12-3 12-3z" fill="#fff" />
        </svg>
        <p className="film-nom absolute inset-x-0 top-[31%] text-center text-3xl font-bold tracking-[-0.03em] text-white">superhosts</p>
      </div>
    </>
  );
}
