import Link from "@/components/app/link";
import { ChefHat, CircleAlert, Clock, Coffee, ConciergeBell, CreditCard, FileText, GlassWater, Luggage, MessageCircle, Palmtree, Plane, ShoppingBasket, TicketPercent, Utensils, Waves, type LucideIcon } from "lucide-react";
import { temperaturesPiscine, type TemperaturePiscine } from "@/lib/piscine-temperature";
import { commandesCuisine, type NouveauteVoyageur } from "@/lib/activite-voyageur";
import { concerneCuisiniere, quandCourt, reperesDuVoyageur, type CommandeCuisine, type IconeRepere, type Repere } from "@/lib/nouveautes-voyageur-resume";
import { toWhatsAppUrl } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { CanalVoyageur } from "@/components/app/canal-badge";
import { FondSection, PastilleType, compteurSectionClass, panneauImageClass, panneauImageIconeClass } from "@/components/app/dashboard-ui";
import { ListeRepliable } from "@/components/app/liste-repliable";
import { ActualiteDirect } from "@/components/app/actualite-direct";
import { etatActualite, type VoyageurEnLigne } from "@/lib/actualite";
import { MarquerActiviteVue } from "@/components/app/marquer-activite-vue";

// Tableau de bord : ce que les voyageurs ont fait dans leur espace depuis la dernière fois (non
// vu), un voyageur par ligne (Kamel, 2026-12-17).
//
// 2026-12-18, Kamel : « ça prend trop de place, il faut le repenser [...] surtout sur version
// mobile, faut que tout soit clair, uniforme, pas que ça déborde, et bien lisible [...] toujours
// dans le minimalisme, clair au premier coup d'œil ». Le panneau vert listait une phrase entière
// par évènement, avec les e-mails et la date complète : 22 lignes pour 6 voyageurs. Désormais :
// - même gabarit que « Avant l'arrivée » : titre 15 px + nombre, un bloc blanc à lignes
//   fines, liseré de type de logement, 3 voyageurs visibles puis « Voir plus » ;
// - par voyageur : nom, logement, heure, puis des repères courts (icône + deux ou trois mots) —
//   les « oui » d'abord, les refus grisés et barrés, plus d'e-mail (il reste sur la fiche) ;
// - le numéro WhatsApp s'ouvre d'un toucher ; une coche par voyageur pour dire « vu » ;
// - la commande de cuisinière est lisible sans cliquer : jours, heures, menu, courses, précision.

// Kamel, 2026-12-27 : deux lignes, puis « Voir plus » (gagner de la place).
const VISIBLES = 2;

const ICONES: Record<IconeRepere, LucideIcon> = {
  piscine: Waves,
  transfert: Plane,
  bagages: Luggage,
  cuisine: ChefHat,
  promo: TicketPercent,
  whatsapp: MessageCircle,
  fiche: FileText,
  horaires: Clock,
  paiement: CreditCard,
  service: ConciergeBell,
};


export async function NouveautesVoyageur({ nouveautes }: { nouveautes: NouveauteVoyageur[] }) {
  // Actualité en direct (Kamel, 2027-01-01) : qui est dans son espace en ce moment, et une mise à
  // jour automatique dès qu'un voyageur fait quelque chose (fiche de police, extra, paiement).
  const { signature, enLigne } = await etatActualite();
  if (nouveautes.length === 0 && enLigne.length === 0) return <ActualiteDirect signature={signature} />;
  // Détail de la commande, seulement pour les voyageurs dont une nouveauté parle de la cuisinière.
  const avecCuisine = [...new Set(nouveautes.filter((e) => concerneCuisiniere(e) || e.cle === "proposition-cuisiniere").map((e) => e.reservationId))];
  const commandes = await commandesCuisine(avecCuisine);
  // Température de la piscine, comme la voit le voyageur, pour ceux qui parlent de piscine chauffée.
  const avecPiscine = nouveautes.filter((e) => e.villaId && /piscine/i.test(`${e.titre} ${e.detail ?? ""} ${e.cle ?? ""}`)).map((e) => e.villaId as string);
  const temperatures = await temperaturesPiscine(avecPiscine);
  return (
    <>
      <ActualiteDirect signature={signature} />
      <BlocEspaceVoyageur nouveautes={nouveautes} commandes={commandes} maintenant={new Date()} temperatures={temperatures} enLigne={enLigne} />
    </>
  );
}

// Affichage seul (sans lecture en base), un voyageur par ligne, le plus récent en premier.
export function BlocEspaceVoyageur({ nouveautes, commandes, maintenant, temperatures, enLigne = [] }: { nouveautes: NouveauteVoyageur[]; commandes: Map<string, CommandeCuisine>; maintenant: Date; temperatures?: Map<string, TemperaturePiscine>; enLigne?: VoyageurEnLigne[] }) {
  const parResa = new Map<string, NouveauteVoyageur[]>();
  for (const n of nouveautes) parResa.set(n.reservationId, [...(parResa.get(n.reservationId) ?? []), n]);
  return (
    // 2026-12-20 (Kamel : « je veux sentir la coupure entre chaque section [...] par exemple Espace
    // voyageur un background détente »), précisé le soir même : « quand je parle de background je
    // parle d'image, limite même une image avec une légère animation, tout en rendant le texte
    // visible ». Le panneau teinté sable devient une photo de piscine et de transats, sous un voile
    // qui garde les lignes lisibles (FondSection). Seule section en photo (« garde que l'Espace
    // voyageur comme ça, le reste mets des fonds unis ») : elle coupe l'accueil entre deux panneaux
    // unis, « Avant l'arrivée » au-dessus et « Sur place maintenant » en dessous.
    <section className={panneauImageClass} aria-label="Actualité des voyageurs">
      <FondSection fond="voyageur" />
      <div className="flex items-center gap-2 pb-1 pl-4 pr-2 pt-3">
        <span className={panneauImageIconeClass}>
          <Palmtree className="h-3.5 w-3.5" aria-hidden />
        </span>
        <h2 className="truncate text-[0.9375rem] font-semibold text-white">Actualité</h2>
        {parResa.size > 0 ? <span className={cn(compteurSectionClass, "border-white/50 text-white")}>{parResa.size}</span> : null}
        <span className="inline-flex items-center gap-1.5 text-xs text-white/85">
          <PointDirect />
          en direct
        </span>
        {parResa.size > 0 ? <MarquerActiviteVue reservationId={null} label="Tout vu" className="ml-auto shrink-0 border-0 bg-transparent px-2 text-white/85 hover:text-white" /> : null}
      </div>
      {/* En ce moment dans leur espace : ce qu'ils regardent ou remplissent, à la minute. */}
      {enLigne.length > 0 ? (
        <ul className="space-y-1 px-4 pb-2 pt-1">
          {enLigne.map((v) => (
            <li key={v.reservationId} className="flex min-w-0 items-baseline gap-2 text-[0.8125rem] leading-snug">
              <span className="self-center"><PointDirect /></span>
              <Link href={`/reservations/${v.reservationId}`} className="max-w-[45%] shrink-0 truncate font-semibold underline-offset-4 hover:underline">
                {v.guestName}
              </Link>
              <span className="min-w-0 truncate">{v.quoi}</span>
              <span className="ml-auto shrink-0 pl-1 text-xs tabular-nums text-muted-foreground">
                {v.villaNom ? `${v.villaNom.replace(/^Villa\s+/i, "")} · ` : ""}
                {quandCourt(v.derniere, maintenant)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <ListeRepliable visibles={VISIBLES} singulier="autre voyageur" pluriel="autres voyageurs" className="[&>button]:border-white/10 [&>button]:text-white/85 [&>div]:divide-white/10">
        {[...parResa.entries()].map(([id, evts]) => (
          <LigneVoyageur key={id} reservationId={id} evts={evts} commande={commandes.get(id) ?? null} maintenant={maintenant} temperature={(evts[0].villaId && temperatures?.get(evts[0].villaId)) || null} />
        ))}
      </ListeRepliable>
    </section>
  );
}

// Point vert qui bat : un voyageur est actif en ce moment.
function PointDirect() {
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0" aria-hidden>
      <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
    </span>
  );
}

function LigneVoyageur({ reservationId, evts, commande, maintenant, temperature }: { reservationId: string; evts: NouveauteVoyageur[]; commande: CommandeCuisine | null; maintenant: Date; temperature: TemperaturePiscine | null }) {
  const { guestName, villaNom, villaType, canal, proprietaire } = evts[0];
  const tous = reperesDuVoyageur(evts, { sansCuisine: commande !== null });
  // Le numéro de téléphone sur sa propre ligne, à part ; les services demandés ou refusés
  // (cuisinière, bagages, transfert…) ensemble sur la ligne d'en dessous (2026-12-21, Fouad : « le
  // numéro de téléphone, c'est quelque chose d'à part »). Ils ne se mélangent plus sur une même
  // rangée qui passait à la ligne au hasard.
  const telephones = tous.filter((r) => r.whatsapp);
  const reperes = tous.filter((r) => !r.whatsapp);
  return (
    <div className="flex items-start gap-2.5 py-2 pl-4 pr-1.5 sm:pr-2.5">
      {/* Villa ou appartement : même icône que dans « Avant l'arrivée », sans rond ni liseré. */}
      <PastilleType type={villaType} className="mt-0.5 text-white" />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-baseline gap-x-2">
          <CanalVoyageur canal={canal} proprietaire={proprietaire} className="self-center" />
          <Link href={`/reservations/${reservationId}`} className="min-w-0 truncate text-sm font-semibold underline-offset-4 hover:underline">
            {guestName}
          </Link>
          {villaNom ? <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{villaNom.replace(/^Villa\s+/i, "")}</span> : null}
          <time dateTime={evts[0].createdAt} className="ml-auto shrink-0 pl-1 text-xs tabular-nums text-muted-foreground">
            {quandCourt(evts[0].createdAt, maintenant)}
          </time>
        </div>
        {telephones.map((r) => (
          <p key={r.id} className="mt-1 text-[0.8125rem] leading-snug">
            <RepereVoyageur r={r} temperature={null} />
          </p>
        ))}
        {reperes.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[0.8125rem] leading-snug">
            {reperes.map((r) => (
              <li key={r.id} className="max-w-full">
                <RepereVoyageur r={r} temperature={r.icone === "piscine" && r.ton !== "non" ? temperature : null} />
              </li>
            ))}
          </ul>
        ) : commande || telephones.length > 0 ? null : (
          <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">A complété son espace, rien à traiter.</p>
        )}
        {commande ? <CommandeCuisiniere c={commande} /> : null}
      </div>
      <MarquerActiviteVue reservationId={reservationId} label={`Marquer ${guestName} comme vu`} discret />
    </div>
  );
}

function RepereVoyageur({ r, temperature }: { r: Repere; temperature: TemperaturePiscine | null }) {
  const Icone = ICONES[r.icone];
  const contenu = (
    <>
      <Icone className={cn("mt-[0.1875rem] h-3.5 w-3.5 shrink-0", r.ton === "oui" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")} aria-hidden />
      <span className={cn("min-w-0 [overflow-wrap:anywhere]", r.ton === "oui" && "font-medium", r.ton === "non" && "text-muted-foreground line-through decoration-muted-foreground/60")}>{r.texte}</span>
      {r.ton === "non" ? <span className="sr-only"> (refusé)</span> : null}
      {temperature ? <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">· {temperature.valeur.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C</span> : null}
    </>
  );
  if (r.whatsapp) {
    return (
      <a href={toWhatsAppUrl(r.whatsapp)} target="_blank" rel="noopener noreferrer" title={`Ouvrir WhatsApp · ${r.titreComplet}`} className="inline-flex items-start gap-1.5 tabular-nums underline-offset-4 hover:underline">
        {contenu}
      </a>
    );
  }
  return (
    <span title={r.titreComplet} className="inline-flex items-start gap-1.5">
      {contenu}
    </span>
  );
}

// La commande de cuisinière, lisible sans ouvrir la fiche : pour qui, quand, quoi, qui fait les courses.
function CommandeCuisiniere({ c }: { c: CommandeCuisine }) {
  return (
    <div className="mt-1.5 space-y-1 border-l-2 border-primary/30 pl-2.5 text-[0.8125rem] leading-snug">
      <p className="flex items-center gap-1.5">
        <ChefHat className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
        <span className="font-medium">Cuisinière</span>
        <span className="whitespace-nowrap text-muted-foreground">· {c.nbPersonnes} pers.</span>
        {c.aConfirmer ? (
          <Link href="/demandes" className="ml-auto shrink-0 font-medium text-amber-700 underline-offset-4 hover:underline dark:text-amber-400">
            À confirmer
          </Link>
        ) : null}
      </p>
      {c.repas.map((r) => {
        const Icone = r.repas === "petit-dejeuner" ? Coffee : Utensils;
        return (
          <div key={r.repas} className="flex items-start gap-1.5">
            <Icone className="mt-[0.1875rem] h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p>
                <span className="font-medium">
                  {r.repas === "petit-dejeuner" ? "Petit-déj." : "Déjeuner"}
                  {r.heure ? ` ${r.heure}` : ""}
                </span>
                <span className="tabular-nums text-muted-foreground"> · {r.jours}</span>
              </p>
              {r.menu ? <p>{r.menu}</p> : null}
              {r.menuParJour.map((m) => (
                <p key={m.jour}>
                  <span className="tabular-nums text-muted-foreground">{m.jour}</span> {m.menu}
                </p>
              ))}
              {r.accompagnements ? <p className="text-muted-foreground">avec {r.accompagnements}</p> : null}
            </div>
          </div>
        );
      })}
      {c.boissons ? (
        <p className="flex items-start gap-1.5 [overflow-wrap:anywhere]">
          <GlassWater className="mt-[0.1875rem] h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0">{c.boissons}</span>
        </p>
      ) : null}
      {c.courses ? (
        <p className="flex items-start gap-1.5 text-muted-foreground">
          <ShoppingBasket className="mt-[0.1875rem] h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">Courses {c.courses === "voyageurs" ? "faites par les voyageurs" : "par notre coursier"}</span>
        </p>
      ) : null}
      {c.precision ? (
        <p className="flex items-start gap-1.5 font-medium text-amber-700 dark:text-amber-400">
          <CircleAlert className="mt-[0.1875rem] h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{c.precision}</span>
        </p>
      ) : null}
    </div>
  );
}
