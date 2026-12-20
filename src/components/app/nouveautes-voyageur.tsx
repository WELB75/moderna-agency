import Link from "@/components/app/link";
import { ChefHat, CircleAlert, Clock, Coffee, ConciergeBell, CreditCard, FileText, GlassWater, Luggage, MessageCircle, Palmtree, Plane, ShoppingBasket, TicketPercent, Utensils, Waves, type LucideIcon } from "lucide-react";
import { temperaturesPiscine, type TemperaturePiscine } from "@/lib/piscine-temperature";
import { commandesCuisine, type NouveauteVoyageur } from "@/lib/activite-voyageur";
import { concerneCuisiniere, quandCourt, reperesDuVoyageur, type CommandeCuisine, type IconeRepere, type Repere } from "@/lib/nouveautes-voyageur-resume";
import { toWhatsAppUrl } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { LISERE_TYPE, PastilleType } from "@/components/app/dashboard-ui";
import { ListeRepliable } from "@/components/app/liste-repliable";
import { MarquerActiviteVue } from "@/components/app/marquer-activite-vue";

// Tableau de bord : ce que les voyageurs ont fait dans leur espace depuis la dernière fois (non
// vu), un voyageur par ligne (Kamel, 2026-12-17).
//
// 2026-12-18, Kamel : « ça prend trop de place, il faut le repenser [...] surtout sur version
// mobile, faut que tout soit clair, uniforme, pas que ça déborde, et bien lisible [...] toujours
// dans le minimalisme, clair au premier coup d'œil ». Le panneau vert listait une phrase entière
// par évènement, avec les e-mails et la date complète : 22 lignes pour 6 voyageurs. Désormais :
// - même gabarit que « À régler avant l'arrivée » : titre 15 px + nombre, un bloc blanc à lignes
//   fines, liseré de type de logement, 3 voyageurs visibles puis « Voir plus » ;
// - par voyageur : nom, logement, heure, puis des repères courts (icône + deux ou trois mots) —
//   les « oui » d'abord, les refus grisés et barrés, plus d'e-mail (il reste sur la fiche) ;
// - le numéro WhatsApp s'ouvre d'un toucher ; une coche par voyageur pour dire « vu » ;
// - la commande de cuisinière est lisible sans cliquer : jours, heures, menu, courses, précision.

const VISIBLES = 3;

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

const LISERE = LISERE_TYPE;

export async function NouveautesVoyageur({ nouveautes }: { nouveautes: NouveauteVoyageur[] }) {
  if (nouveautes.length === 0) return null;
  // Détail de la commande, seulement pour les voyageurs dont une nouveauté parle de la cuisinière.
  const avecCuisine = [...new Set(nouveautes.filter((e) => concerneCuisiniere(e) || e.cle === "proposition-cuisiniere").map((e) => e.reservationId))];
  const commandes = await commandesCuisine(avecCuisine);
  // Température de la piscine, comme la voit le voyageur, pour ceux qui parlent de piscine chauffée.
  const avecPiscine = nouveautes.filter((e) => e.villaId && /piscine/i.test(`${e.titre} ${e.detail ?? ""} ${e.cle ?? ""}`)).map((e) => e.villaId as string);
  const temperatures = await temperaturesPiscine(avecPiscine);
  return <BlocEspaceVoyageur nouveautes={nouveautes} commandes={commandes} maintenant={new Date()} temperatures={temperatures} />;
}

// Affichage seul (sans lecture en base), un voyageur par ligne, le plus récent en premier.
export function BlocEspaceVoyageur({ nouveautes, commandes, maintenant, temperatures }: { nouveautes: NouveauteVoyageur[]; commandes: Map<string, CommandeCuisine>; maintenant: Date; temperatures?: Map<string, TemperaturePiscine> }) {
  const parResa = new Map<string, NouveauteVoyageur[]>();
  for (const n of nouveautes) parResa.set(n.reservationId, [...(parResa.get(n.reservationId) ?? []), n]);
  return (
    // 2026-12-20 (Kamel : « je veux sentir la coupure entre chaque section, j'aurais bien mis un
    // background une fois sur deux, par exemple Espace voyageur un background détente ») : le bloc
    // devient un panneau teinté sable, avec son icône et son titre à l'intérieur, sur le modèle de
    // « Sur place maintenant » (bordeaux). L'accueil alterne ainsi : « À régler » en cadre neutre,
    // « Espace voyageur » sable, « Sur place » bordeaux, puis l'agenda en tuiles neutres.
    <section
      className="overflow-hidden rounded-2xl border border-amber-900/15 bg-gradient-to-br from-amber-200/55 via-amber-100/35 to-amber-50/20 dark:border-amber-200/15 dark:from-amber-200/[0.10] dark:via-amber-200/[0.04] dark:to-transparent"
      aria-label="Nouveautés espace voyageur"
    >
      <div className="flex items-center gap-2 pb-0.5 pl-4 pr-2 pt-2.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-900/10 text-amber-900 dark:bg-amber-200/15 dark:text-amber-200">
          <Palmtree className="h-3.5 w-3.5" aria-hidden />
        </span>
        <h2 className="truncate text-[0.9375rem] font-semibold">Espace voyageur</h2>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">· {parResa.size}</span>
        <MarquerActiviteVue reservationId={null} label="Tout vu" className="ml-auto shrink-0 border-0 bg-transparent px-2 text-muted-foreground hover:text-foreground" />
      </div>
      <ListeRepliable visibles={VISIBLES} singulier="autre voyageur" pluriel="autres voyageurs" className="[&>button]:border-amber-900/10 [&>div]:divide-amber-900/10 dark:[&>button]:border-amber-200/10 dark:[&>div]:divide-amber-200/10">
        {[...parResa.entries()].map(([id, evts]) => (
          <LigneVoyageur key={id} reservationId={id} evts={evts} commande={commandes.get(id) ?? null} maintenant={maintenant} temperature={(evts[0].villaId && temperatures?.get(evts[0].villaId)) || null} />
        ))}
      </ListeRepliable>
    </section>
  );
}

function LigneVoyageur({ reservationId, evts, commande, maintenant, temperature }: { reservationId: string; evts: NouveauteVoyageur[]; commande: CommandeCuisine | null; maintenant: Date; temperature: TemperaturePiscine | null }) {
  const { guestName, villaNom, villaType } = evts[0];
  const reperes = reperesDuVoyageur(evts, { sansCuisine: commande !== null });
  return (
    <div className={cn("flex items-start gap-2.5 border-l-[3px] py-2 pl-3 pr-1.5 sm:pr-2.5", LISERE[villaType ?? "inconnu"])}>
      {/* Villa ou appartement : même pastille que dans « À régler avant l'arrivée ». */}
      <PastilleType type={villaType} className="mt-0.5" />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-baseline gap-x-2">
          <Link href={`/reservations/${reservationId}`} className="min-w-0 truncate text-sm font-semibold underline-offset-4 hover:underline">
            {guestName}
          </Link>
          {villaNom ? <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{villaNom.replace(/^Villa\s+/i, "")}</span> : null}
          <time dateTime={evts[0].createdAt} className="ml-auto shrink-0 pl-1 text-xs tabular-nums text-muted-foreground">
            {quandCourt(evts[0].createdAt, maintenant)}
          </time>
        </div>
        {reperes.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-[0.8125rem] leading-snug">
            {reperes.map((r) => (
              <li key={r.id} className="max-w-full">
                <RepereVoyageur r={r} temperature={r.icone === "piscine" && r.ton !== "non" ? temperature : null} />
              </li>
            ))}
          </ul>
        ) : commande ? null : (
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
