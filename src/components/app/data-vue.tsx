import { ChevronLeft, ChevronRight, Download, Mail, MessageCircle } from "lucide-react";
import Link from "@/components/app/link";
import { CanalDot } from "@/components/app/canal-badge";
import { PastilleType } from "@/components/app/dashboard-ui";
import { DataFiltres } from "@/components/app/data-filtres";
import { filtrerClients, lienData, synthese, type ClientData, type FiltresData, type TypeData } from "@/lib/data-clients";
import { toWhatsAppUrl } from "@/lib/phone";
import { cn } from "@/lib/utils";

// Onglet « Data » (Kamel, 2026-12-18) : tous les clients depuis le début, un par ligne, classés —
// villa ou appartement, numéro, e-mail, pays, canal, séjours. Administrateurs seulement
// (CHEMINS_ADMIN_SEULEMENT dans lib/acces-roles.ts). Même esprit que le tableau de bord : peu de
// cadres, chiffres nets, rien qui déborde sur téléphone.

const PAR_PAGE = 50;

const ONGLETS: { type: TypeData | null; label: string }[] = [
  { type: null, label: "Tous" },
  { type: "villa", label: "Villas" },
  { type: "appartement", label: "Appartements" },
];

const MOIS = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });
const NOMBRE = new Intl.NumberFormat("fr-FR");

function pourcent(n: number, total: number): string {
  return total > 0 ? `${Math.round((n / total) * 100)} %` : "—";
}

export function DataVue({ tous, filtres, page }: { tous: ClientData[]; filtres: FiltresData; page: number }) {
  // La synthèse et les listes de filtres suivent l'onglet Villas / Appartements, pas les autres filtres.
  const duType = filtres.type ? tous.filter((c) => c.types.includes(filtres.type!)) : tous;
  const s = synthese(duType);
  const resultat = filtrerClients(tous, filtres);
  const nbPages = Math.max(1, Math.ceil(resultat.length / PAR_PAGE));
  const pageCourante = Math.min(page, nbPages);
  const visibles = resultat.slice((pageCourante - 1) * PAR_PAGE, pageCourante * PAR_PAGE);
  const premiereAnnee = s.annees[s.annees.length - 1];
  const topPays = s.pays.slice(0, 6);
  const maxPays = topPays[0]?.clients ?? 1;

  return (
    <div className="flex w-full max-w-full flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">Data</h1>
          <p className="text-sm text-muted-foreground">Tous les clients{premiereAnnee ? ` depuis ${premiereAnnee}` : ""}, un par ligne.</p>
        </div>
        <a
          href={lienData(filtres, "/data/export")}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted md:h-9"
        >
          <Download className="h-4 w-4" aria-hidden />
          Exporter{resultat.length !== tous.length ? ` · ${NOMBRE.format(resultat.length)}` : ""}
        </a>
      </div>

      <nav aria-label="Type de logement" className="flex gap-1 self-start rounded-lg bg-muted p-1">
        {ONGLETS.map((o) => (
          <Link
            key={o.label}
            href={lienData({ ...filtres, type: o.type })}
            aria-current={filtres.type === o.type ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition-colors", filtres.type === o.type ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            {o.label}
          </Link>
        ))}
      </nav>

      <dl className="grid grid-cols-3 overflow-hidden rounded-2xl border bg-card sm:grid-cols-6">
        <Chiffre valeur={NOMBRE.format(s.clients)} label="Clients" />
        <Chiffre valeur={NOMBRE.format(s.sejours)} label="Séjours" />
        <Chiffre valeur={NOMBRE.format(s.fideles)} label="Fidèles" detail="2 séjours ou plus" />
        <Chiffre valeur={pourcent(s.avecTelephone, s.clients)} label="Avec numéro" detail={NOMBRE.format(s.avecTelephone)} />
        <Chiffre valeur={pourcent(s.avecEmail, s.clients)} label="Avec e-mail" detail={NOMBRE.format(s.avecEmail)} />
        <Chiffre valeur={NOMBRE.format(s.pays.length)} label="Pays" />
      </dl>

      {topPays.length > 0 ? (
        <section aria-label="Répartition" className="grid gap-x-6 gap-y-3 rounded-2xl border bg-card p-2.5 md:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <h2 className="px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Pays</h2>
            {topPays.map((p) => (
              <Barre key={p.nom} href={lienData({ ...filtres, pays: filtres.pays === p.nom ? null : p.nom })} actif={filtres.pays === p.nom} label={p.nom} valeur={p.clients} part={p.clients / maxPays} total={s.clients} />
            ))}
            {s.paysInconnu > 0 ? <p className="px-2 pt-0.5 text-xs text-muted-foreground">{NOMBRE.format(s.paysInconnu)} sans pays connu</p> : null}
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Canaux</h2>
            {s.canaux.map((c) => (
              <Barre
                key={c.canal}
                href={lienData({ ...filtres, canal: filtres.canal === c.canal ? null : c.canal })}
                actif={filtres.canal === c.canal}
                label={<CanalLibelle canal={c.canal} />}
                valeur={c.clients}
                part={c.clients / Math.max(...s.canaux.map((x) => x.clients))}
                total={s.clients}
              />
            ))}
            <p className="px-2 pt-0.5 text-xs text-muted-foreground">
              {NOMBRE.format(s.villas)} en villa · {NOMBRE.format(s.appartements)} en appartement
            </p>
          </div>
        </section>
      ) : null}

      <DataFiltres filtres={filtres} pays={s.pays} paysInconnu={s.paysInconnu} canaux={s.canaux.map((c) => c.canal)} annees={s.annees} />

      <section aria-label="Clients" className="space-y-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[0.9375rem] font-semibold">Clients</h2>
          <span className="text-sm tabular-nums text-muted-foreground">· {NOMBRE.format(resultat.length)}</span>
        </div>

        {visibles.length === 0 ? (
          <p className="rounded-2xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Aucun client ne correspond à ces filtres.</p>
        ) : (
          <>
            {/* Téléphone et tablette : une carte fine par client. */}
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card lg:hidden">
              {visibles.map((c) => (
                <li key={c.id} className="px-3 py-2.5">
                  <div className="flex items-baseline gap-2">
                    <TypeClient c={c} />
                    <Link href={`/reservations/${c.id}`} className="min-w-0 truncate text-sm font-semibold underline-offset-4 hover:underline">
                      {c.nom}
                    </Link>
                    <Canaux c={c} />
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{c.pays ?? "—"}</span>
                  </div>
                  <Contact c={c} className="mt-1" />
                  <p className="mt-1 text-[0.8125rem] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                    <span className="font-medium text-foreground">{sejoursTexte(c)}</span> · {c.logements.map(court).join(", ") || "logement inconnu"} · {MOIS.format(new Date(c.dernierSejour))}
                    <Statut c={c} />
                  </p>
                </li>
              ))}
            </ul>

            {/* Ordinateur : un tableau aligné. */}
            <div className="hidden overflow-hidden rounded-2xl border bg-card lg:block">
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                    <th className="w-[23%] py-2 pl-4 pr-2 font-medium">Client</th>
                    <th className="w-[26%] px-2 py-2 font-medium">Coordonnées</th>
                    <th className="w-[13%] px-2 py-2 font-medium">Pays</th>
                    <th className="w-[12%] px-2 py-2 font-medium">Séjours</th>
                    <th className="w-[15%] px-2 py-2 font-medium">Logements</th>
                    <th className="w-[11%] py-2 pl-2 pr-4 text-right font-medium">Dernier séjour</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visibles.map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="py-2 pl-4 pr-2">
                        <div className="flex items-center gap-1.5">
                          <TypeClient c={c} />
                          <Link href={`/reservations/${c.id}`} className="min-w-0 truncate font-semibold underline-offset-4 hover:underline" title={c.nom}>
                            {c.nom}
                          </Link>
                          <Canaux c={c} />
                        </div>
                        <Statut c={c} bloc />
                      </td>
                      <td className="px-2 py-2">
                        <Contact c={c} colonne />
                      </td>
                      <td className="px-2 py-2">
                        {c.pays ? (
                          <span className="block truncate" title={c.paysOrigine === "numero" ? "D'après l'indicatif du numéro" : "Transmis par la plateforme"}>
                            {c.pays}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                        {c.paysOrigine === "numero" ? <span className="block text-xs text-muted-foreground">d&apos;après le numéro</span> : null}
                      </td>
                      <td className="px-2 py-2 tabular-nums">
                        <span className="font-medium">{c.nbSejours}</span>
                        <span className="text-muted-foreground"> · {c.nbNuits} nuit{c.nbNuits > 1 ? "s" : ""}</span>
                        {c.voyageursMax ? <span className="block text-xs text-muted-foreground">{c.voyageursMax} voyageur{c.voyageursMax > 1 ? "s" : ""}</span> : null}
                      </td>
                      <td className="px-2 py-2 text-muted-foreground [overflow-wrap:anywhere]">{c.logements.map(court).join(", ") || "—"}</td>
                      <td className="whitespace-nowrap py-2 pl-2 pr-4 text-right tabular-nums text-muted-foreground">{MOIS.format(new Date(c.dernierSejour))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {nbPages > 1 ? <Pagination filtres={filtres} page={pageCourante} nbPages={nbPages} total={resultat.length} /> : null}
          </>
        )}
      </section>
    </div>
  );
}

// « Villa Tania » → « Tania » : l'icône devant le nom dit déjà villa ou appartement.
function court(logement: string): string {
  return logement.replace(/^Villa\s+/i, "");
}

function sejoursTexte(c: ClientData): string {
  return `${c.nbSejours} séjour${c.nbSejours > 1 ? "s" : ""} · ${c.nbNuits} nuit${c.nbNuits > 1 ? "s" : ""}`;
}

// Même icône que sur le tableau de bord (villa ou appartement, sans couleur), celle du séjour le
// plus récent quand le client a fait les deux.
function TypeClient({ c }: { c: ClientData }) {
  if (c.types.length === 0) return null;
  return <PastilleType type={c.types[0] === "villa" ? "villa" : "appartement"} className="h-4 w-4 self-center text-muted-foreground" />;
}

function Chiffre({ valeur, label, detail }: { valeur: string; label: string; detail?: string }) {
  return (
    <div className="min-w-0 border-b border-r px-3 py-2.5 [&:nth-child(3n)]:border-r-0 [&:nth-last-child(-n+3)]:border-b-0 sm:border-b-0 sm:[&:nth-child(3n)]:border-r sm:last:!border-r-0" title={detail}>
      <dd className="text-xl font-semibold leading-tight tabular-nums">{valeur}</dd>
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
    </div>
  );
}

// Une ligne par pays ou canal : la barre est le fond de la ligne (rien d'empilé), un toucher filtre.
function Barre({ href, actif, label, valeur, part, total }: { href: string; actif: boolean; label: React.ReactNode; valeur: number; part: number; total: number }) {
  return (
    <Link href={href} scroll={false} className="relative block overflow-hidden rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted" aria-pressed={actif}>
      <span className={cn("absolute inset-y-0 left-0 rounded-md", actif ? "bg-primary/25" : "bg-primary/10")} style={{ width: `${Math.max(2, Math.round(part * 100))}%` }} aria-hidden />
      <span className="relative flex items-baseline justify-between gap-2">
        <span className={cn("min-w-0 truncate", actif && "font-semibold")}>{label}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {NOMBRE.format(valeur)} · {pourcent(valeur, total)}
        </span>
      </span>
    </Link>
  );
}

function CanalLibelle({ canal }: { canal: ClientData["canaux"][number] }) {
  const LIBELLES = { airbnb: "Airbnb", booking: "Booking.com", direct: "En direct", autre: "Autre", bloque: "Blocage" } as const;
  return (
    <span className="inline-flex items-center gap-1.5">
      <CanalDot source={canal} size="xs" />
      {LIBELLES[canal]}
    </span>
  );
}

function Canaux({ c }: { c: ClientData }) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {c.canaux
        .filter((k) => k !== "bloque")
        .map((k) => (
          <CanalDot key={k} source={k} size="xs" />
        ))}
    </span>
  );
}

function Statut({ c, bloc = false }: { c: ClientData; bloc?: boolean }) {
  const textes: string[] = [];
  if (c.statut === "sur-place") textes.push("sur place");
  if (c.statut === "a-venir") textes.push("à venir");
  if (c.nbSejours >= 2) textes.push("fidèle");
  if (textes.length === 0) return null;
  const classe = c.statut === "sur-place" ? "text-emerald-700 dark:text-emerald-400" : "text-primary dark:text-pink-300";
  return bloc ? <span className={cn("block text-xs font-medium", classe)}>{textes.join(" · ")}</span> : <span className={cn("font-medium", classe)}> · {textes.join(" · ")}</span>;
}

function Contact({ c, colonne = false, className }: { c: ClientData; colonne?: boolean; className?: string }) {
  if (!c.telephone && !c.email) return <p className={cn("text-[0.8125rem] text-muted-foreground", className)}>Aucune coordonnée</p>;
  return (
    <div className={cn("flex min-w-0 text-[0.8125rem] leading-snug", colonne ? "flex-col gap-0.5" : "flex-wrap gap-x-3.5 gap-y-1", className)}>
      {c.telephone ? (
        <a href={toWhatsAppUrl(c.telephone)} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 tabular-nums underline-offset-4 hover:underline" title="Ouvrir WhatsApp">
          <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <span className="truncate">{c.telephone}</span>
        </a>
      ) : null}
      {c.email ? (
        <a href={`mailto:${c.email}`} className="inline-flex min-w-0 items-center gap-1.5 underline-offset-4 hover:underline" title={c.email}>
          <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{c.email}</span>
        </a>
      ) : null}
    </div>
  );
}

function Pagination({ filtres, page, nbPages, total }: { filtres: FiltresData; page: number; nbPages: number; total: number }) {
  const bouton = "inline-flex h-10 items-center gap-1 rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted md:h-9";
  const debut = (page - 1) * PAR_PAGE + 1;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-2 pt-1">
      {page > 1 ? (
        <Link href={lienData({ ...filtres, page: page - 1 })} className={bouton}>
          <ChevronLeft className="h-4 w-4" aria-hidden />
          <span className="max-sm:sr-only">Précédents</span>
        </Link>
      ) : (
        <span />
      )}
      <span className="text-xs tabular-nums text-muted-foreground">
        {NOMBRE.format(debut)} – {NOMBRE.format(Math.min(total, page * PAR_PAGE))} sur {NOMBRE.format(total)}
      </span>
      {page < nbPages ? (
        <Link href={lienData({ ...filtres, page: page + 1 })} className={bouton}>
          <span className="max-sm:sr-only">Suivants</span>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
