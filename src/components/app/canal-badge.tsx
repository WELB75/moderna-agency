import { PlatformIcon, WhatsAppIcon } from "@/components/app/platform-badge";
import { CANAL_PROPRIETAIRE, canalLabel, canalPillStyle, estCanalProprietaire, normaliseCanal, SOURCE_META, type SourceKey } from "@/lib/canal";
import { cn } from "@/lib/utils";

// Pastille ronde de canal (façon SuperHote v2) utilisée partout : barres du calendrier, listes,
// cartes de réservation, boîte de réception. Les logos Airbnb / Booking.com / WhatsApp sont ceux
// déjà présents dans platform-badge.tsx (tracés simple-icons) ; "En direct" et les autres canaux
// n'ont pas de logo : simple lettre (D, ou l'initiale du canal) sur fond de couleur.
// Pas de "use client" : composant sans état, utilisable côté serveur comme côté client.

const SIZES = {
  xs: { box: "h-4 w-4", icon: "h-2.5 w-2.5", text: "text-[0.5rem]" },
  sm: { box: "h-5 w-5", icon: "h-3 w-3", text: "text-[0.625rem]" },
  md: { box: "h-6 w-6", icon: "h-3.5 w-3.5", text: "text-[0.6875rem]" },
  lg: { box: "h-7 w-7", icon: "h-4 w-4", text: "text-[0.8125rem]" },
  xl: { box: "h-10 w-10", icon: "h-6 w-6", text: "text-[1.125rem]" },
  "2xl": { box: "h-11 w-11", icon: "h-6 w-6", text: "text-[1.25rem]" },
} as const;

export type CanalBadgeSize = keyof typeof SIZES;

function resolveSource(canal: string | null | undefined, source: SourceKey | undefined): SourceKey {
  return source ?? normaliseCanal(canal);
}

export function CanalDot({
  canal,
  source,
  size = "sm",
  className,
}: {
  canal?: string | null;
  source?: SourceKey;
  size?: CanalBadgeSize;
  className?: string;
}) {
  const key = resolveSource(canal, source);
  const meta = SOURCE_META[key];
  const s = SIZES[size];
  const label = source ? meta.label : canalLabel(canal);

  // Booking.com : le tracé simple-icons est un carré plein avec le "B." évidé — rempli en bleu
  // et rogné en cercle, il donne directement un disque bleu nuit avec "B." en blanc.
  if (key === "booking") {
    return (
      <span
        className={cn("inline-flex shrink-0 overflow-hidden rounded-full bg-white", s.box, className)}
        style={{ color: meta.brand }}
        title={label}
        aria-label={label}
        role="img"
      >
        <PlatformIcon platform="booking" className="h-full w-full scale-125" />
      </span>
    );
  }

  // Famille / propriétaire : « P » sur jaune vif, lettre foncée pour rester lisible.
  if (!source && estCanalProprietaire(canal)) {
    return (
      <span
        className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-yellow-400 font-bold leading-none text-yellow-950", s.box, className)}
        title={label}
        aria-label={label}
        role="img"
      >
        <span className={s.text}>P</span>
      </span>
    );
  }

  const letter = key === "autre" ? (canal?.trim()[0]?.toUpperCase() ?? meta.letter) : meta.letter;

  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none text-white", s.box, className)}
      style={{ backgroundColor: meta.brand }}
      title={label}
      aria-label={label}
      role="img"
    >
      {key === "airbnb" ? (
        <PlatformIcon platform="airbnb" className={s.icon} />
      ) : key === "whatsapp" ? (
        <WhatsAppIcon className={s.icon} />
      ) : (
        <span className={s.text}>{letter}</span>
      )}
    </span>
  );
}

// Logo du canal devant le nom du voyageur, sur l'accueil (Kamel, 2026-12-25 : « on peut avoir le logo
// Airbnb, Booking ou direct » dans « Avant l'arrivée », « Sur place maintenant » et « Espace
// voyageur »). Séjour famille ou propriétaire : « P » jaune. Rien pour un blocage ou des travaux.
export function CanalVoyageur({ canal, proprietaire = false, className }: { canal: string | null | undefined; proprietaire?: boolean; className?: string }) {
  if (proprietaire || estCanalProprietaire(canal)) {
    return <CanalDot canal={estCanalProprietaire(canal) ? canal : CANAL_PROPRIETAIRE} size="xs" className={className} />;
  }
  if (!canal || normaliseCanal(canal) === "bloque") return null;
  return <CanalDot canal={canal} size="xs" className={className} />;
}

// Pastille + libellé (remplace PlatformBadge dans les listes et cartes) ; avec label={false},
// juste la pastille ronde.
export function CanalBadge({
  canal,
  source,
  label = true,
  size = "sm",
  className,
}: {
  canal?: string | null;
  source?: SourceKey;
  label?: boolean;
  size?: CanalBadgeSize;
  className?: string;
}) {
  if (!label) return <CanalDot canal={canal} source={source} size={size} className={className} />;

  const key = resolveSource(canal, source);
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-xs font-medium", className)}
      style={canalPillStyle(key)}
    >
      <CanalDot canal={canal} source={source} size="xs" />
      {source ? SOURCE_META[key].label : canalLabel(canal)}
    </span>
  );
}
