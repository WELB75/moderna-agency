"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, CalendarCheck, Megaphone, MessageSquare, Send, Smartphone, TriangleAlert, type LucideIcon } from "lucide-react";
import { iconeEnteteClass, iconeEnteteTrait } from "@/components/app/entete-icone";
import { toast } from "sonner";
import Link from "@/components/app/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { abonnerPush, desabonnerPush, envoyerAnnonceEquipe, envoyerTestPush, marquerVues } from "@/lib/actions/notifications";
import { useRoleAcces } from "@/components/app/role-provider";
import { LONGUEUR_MAX_ANNONCE, quandNotif, type CategorieNotif } from "@/lib/notifications-regles";
import { jouerSonCaisse, jouerSonNotification, preparerSonCaisse, reglerSonCaisse, sonCaisseActif } from "@/lib/son-caisse";
import type { NotificationApp } from "@/lib/notifications";
import { cn } from "@/lib/utils";

// Cloche de l'en-tête (Kamel, 2026-12-18) : les dernières notifications du compte, et le bouton
// pour les recevoir aussi sur l'écran de cet appareil. La liste arrive avec la page (une requête
// dans le layout) ; elle se relit quand une notification est poussée pendant que l'app est ouverte
// — aucun appel à intervalle régulier.

const ICONES: Record<CategorieNotif, LucideIcon> = {
  "espace-voyageur": Smartphone,
  reservation: CalendarCheck,
  message: MessageSquare,
  urgence: TriangleAlert,
  annonce: Megaphone,
};

type EtatAppareil = "inconnu" | "actif" | "a-activer" | "refuse" | "ecran-accueil" | "indisponible";

function cleEnOctets(cle: string): Uint8Array<ArrayBuffer> {
  const base64 = (cle + "=".repeat((4 - (cle.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const brut = atob(base64);
  const octets = new Uint8Array(new ArrayBuffer(brut.length));
  for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
  return octets;
}

function nomAppareil(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Navigateur";
}

async function etatDeCetAppareil(): Promise<EtatAppareil> {
  const surIos = /iPhone|iPad/.test(navigator.userAgent);
  const installee = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return surIos && !installee ? "ecran-accueil" : "indisponible";
  if (Notification.permission === "denied") return "refuse";
  const enregistrement = await navigator.serviceWorker.getRegistration("/");
  const abonnement = await enregistrement?.pushManager.getSubscription();
  return abonnement && Notification.permission === "granted" ? "actif" : "a-activer";
}

// Un appareil peut se croire abonné alors que le serveur ne le connaît plus (ligne supprimée,
// adresse d'envoi renouvelée par le navigateur) : la cloche afficherait « Actives » et rien
// n'arriverait. Une fois par jour et par appareil, l'abonnement du navigateur est donc renvoyé au
// serveur, sans rien afficher.
const CLE_SYNCHRO = "superhosts-push-synchro";
async function resynchroniserAbonnement(): Promise<void> {
  try {
    const derniere = Number(window.localStorage.getItem(CLE_SYNCHRO) ?? 0);
    if (Date.now() - derniere < 24 * 3600_000) return;
    const enregistrement = await navigator.serviceWorker.getRegistration("/");
    const abonnement = await enregistrement?.pushManager.getSubscription();
    if (!abonnement) return;
    const res = await abonnerPush(abonnement.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, nomAppareil());
    if (res.ok) window.localStorage.setItem(CLE_SYNCHRO, String(Date.now()));
  } catch {
    /* stockage ou réseau indisponible : on réessaiera à la prochaine ouverture */
  }
}

// Attend que la notification d'essai arrive vraiment sur cet appareil : le service worker prévient
// l'app à chaque notification affichée (public/sw.js). `tag` absent : ancien service worker.
function attendreEssai(delaiMs: number): { promesse: Promise<boolean>; annuler: () => void } {
  let finir: (recue: boolean) => void = () => undefined;
  const promesse = new Promise<boolean>((resolve) => {
    const surMessage = (e: MessageEvent) => {
      if (e.data?.type !== "notification-superhosts") return;
      if (e.data.tag != null && e.data.tag !== "test") return;
      finir(true);
    };
    const minuterie = setTimeout(() => finir(false), delaiMs);
    finir = (recue) => {
      clearTimeout(minuterie);
      navigator.serviceWorker?.removeEventListener("message", surMessage);
      resolve(recue);
    };
    navigator.serviceWorker?.addEventListener("message", surMessage);
  });
  return { promesse, annuler: () => finir(false) };
}

// Le réglage du son vit dans le stockage du navigateur : la cloche le suit (autre onglet compris).
const REGLAGE_SON_CHANGE = "superhosts-son-caisse-change";
function suivreReglageSon(prevenir: () => void): () => void {
  window.addEventListener("storage", prevenir);
  window.addEventListener(REGLAGE_SON_CHANGE, prevenir);
  return () => {
    window.removeEventListener("storage", prevenir);
    window.removeEventListener(REGLAGE_SON_CHANGE, prevenir);
  };
}

export function NotificationsCloche({ items, nonLues, clePublique }: { items: NotificationApp[]; nonLues: number; clePublique: string | null }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  // Dernière notification affichée au moment où la cloche a été ouverte : tant que c'est encore la
  // plus récente, la pastille reste éteinte ; une nouvelle la rallume.
  const [vuJusqua, setVuJusqua] = useState<string | null>(null);
  const [etat, setEtat] = useState<EtatAppareil>("inconnu");
  const [enCours, start] = useTransition();
  // Annonce à toute l'équipe : réservée aux administrateurs (contrôle réel dans l'action serveur).
  const admin = useRoleAcces() === "admin";
  const [annonceOuverte, setAnnonceOuverte] = useState(false);
  const [annonce, setAnnonce] = useState("");
  // Sons de l'app à chaque notification (réglage de cet appareil, actif par défaut).
  const sonActif = useSyncExternalStore(suivreReglageSon, sonCaisseActif, () => true);
  const plusRecente = items[0]?.id ?? "aucune";
  const compteur = vuJusqua === plusRecente ? 0 : nonLues;

  useEffect(() => {
    void etatDeCetAppareil()
      .then((e) => {
        setEtat(e);
        if (e === "actif") void resynchroniserAbonnement();
      })
      .catch(() => setEtat("indisponible"));
  }, []);

  // Relire la liste quand une notification est poussée pendant que l'app est ouverte (message du
  // service worker). Pas de relecture au retour sur l'onglet : elle rechargerait toute la page
  // (toutes ses requêtes) pour une pastille — la liste arrive déjà à jour à chaque navigation.
  useEffect(() => {
    const surMessage = (e: MessageEvent) => {
      // Le service worker demande à l'app de jouer le son d'une notification qui arrive (caisse
      // pour une réservation, tintement pour le reste). On répond si on l'a vraiment joué : sinon
      // c'est le son du téléphone qui sonne (public/sw.js).
      if (e.data?.type === "son-superhosts") {
        const joue = sonCaisseActif() && (e.data.son === "caisse" ? jouerSonCaisse() : jouerSonNotification());
        e.ports[0]?.postMessage({ joue });
        return;
      }
      if (e.data?.type !== "notification-superhosts") return;
      // Ancien service worker (pas encore mis à jour sur cet appareil) : il passe le son ici.
      if (e.data.son === "caisse" && sonCaisseActif()) jouerSonCaisse();
      // L'essai de la cloche ne crée rien dans la liste : inutile de la relire.
      if (e.data.tag === "test") return;
      router.refresh();
    };
    navigator.serviceWorker?.addEventListener("message", surMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", surMessage);
  }, [router]);

  // Un navigateur ne laisse une page émettre du son qu'après un premier geste : on prépare le son
  // au premier toucher ou clic dans l'app, une fois.
  useEffect(() => {
    const preparer = () => {
      if (sonCaisseActif()) preparerSonCaisse();
    };
    document.addEventListener("pointerdown", preparer, { once: true, passive: true });
    document.addEventListener("keydown", preparer, { once: true });
    return () => {
      document.removeEventListener("pointerdown", preparer);
      document.removeEventListener("keydown", preparer);
    };
  }, []);

  // Le basculer sur « oui » le fait entendre tout de suite.
  function changerSon(actif: boolean) {
    reglerSonCaisse(actif);
    window.dispatchEvent(new Event(REGLAGE_SON_CHANGE));
    if (actif) {
      preparerSonCaisse();
      // Le contexte audio démarre de façon asynchrone juste après le geste.
      if (!jouerSonCaisse()) setTimeout(() => jouerSonCaisse(), 150);
    }
  }

  const ouvrir = useCallback(
    (o: boolean) => {
      setOuvert(o);
      if (o && compteur > 0) {
        setVuJusqua(plusRecente);
        void marquerVues().catch(() => undefined);
      }
    },
    [compteur, plusRecente]
  );

  function activer() {
    start(async () => {
      try {
        if (!clePublique) throw new Error("clé absente");
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setEtat(permission === "denied" ? "refuse" : "a-activer");
          return;
        }
        const enregistrement = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        const abonnement = (await enregistrement.pushManager.getSubscription()) ?? (await enregistrement.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(clePublique) }));
        const res = await abonnerPush(abonnement.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, nomAppareil());
        if (!res.ok) throw new Error(res.erreur);
        setEtat("actif");
        toast.success("Notifications activées sur cet appareil.");
      } catch (e) {
        console.error("Activation des notifications :", e);
        toast.error("Activation impossible sur cet appareil.");
      }
    });
  }

  function desactiver() {
    start(async () => {
      try {
        const enregistrement = await navigator.serviceWorker.getRegistration("/");
        const abonnement = await enregistrement?.pushManager.getSubscription();
        if (abonnement) {
          await desabonnerPush(abonnement.endpoint);
          await abonnement.unsubscribe();
        }
        setEtat("a-activer");
      } catch {
        toast.error("Désactivation impossible.");
      }
    });
  }

  function tester() {
    start(async () => {
      try {
        const enregistrement = await navigator.serviceWorker.getRegistration("/");
        const abonnement = await enregistrement?.pushManager.getSubscription();
        if (!abonnement) {
          setEtat("a-activer");
          toast.error("Cet appareil n'est plus abonné : active de nouveau les notifications.");
          return;
        }
        // On écoute avant d'envoyer : l'arrivée peut précéder la réponse du serveur.
        const arrivee = attendreEssai(15_000);
        let r = await envoyerTestPush(abonnement.endpoint);
        if (!r.connu) {
          // Le serveur ne connaissait plus cet appareil : on le réenregistre, puis on réessaie.
          const res = await abonnerPush(abonnement.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, nomAppareil());
          if (res.ok) r = await envoyerTestPush(abonnement.endpoint);
        }
        if (!r.accepte) {
          arrivee.annuler();
          toast.error("L'essai n'est pas parti : coupe puis réactive les notifications sur cet appareil.");
          return;
        }
        if (await arrivee.promesse) toast.success("Notification d'essai reçue sur cet appareil.");
        else toast.warning("Essai envoyé, mais rien n'est arrivé sur cet appareil en 15 secondes. Vérifie la connexion, puis coupe et réactive les notifications.");
      } catch {
        toast.error("Essai impossible.");
      }
    });
  }

  function envoyerAnnonce() {
    const texte = annonce.trim();
    if (!texte) return;
    start(async () => {
      try {
        const r = await envoyerAnnonceEquipe(texte);
        if (!r.ok) {
          toast.error(r.erreur ?? "Envoi impossible.");
          return;
        }
        setAnnonce("");
        setAnnonceOuverte(false);
        const ou = r.appareils === 0 ? "aucun appareil n'a encore activé les notifications" : `${r.recus} appareil${r.recus > 1 ? "s" : ""} sur ${r.appareils} (${r.comptes} compte${r.comptes > 1 ? "s" : ""})`;
        toast.success(`Annonce envoyée à l'équipe : ${ou}.`);
        router.refresh();
      } catch {
        toast.error("Envoi impossible.");
      }
    });
  }

  const maintenant = new Date();

  return (
    <Popover open={ouvert} onOpenChange={ouvrir}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className={iconeEnteteClass} aria-label={compteur > 0 ? `Notifications : ${compteur} nouvelle${compteur > 1 ? "s" : ""}` : "Notifications"} title="Notifications">
          <Bell className="h-5 w-5" strokeWidth={iconeEnteteTrait} />
          {compteur > 0 ? (
            <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold leading-none text-primary-foreground ring-2 ring-background">
              {compteur > 9 ? "9+" : compteur}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(calc(100vw-1.5rem),23rem)] gap-0 overflow-hidden rounded-2xl p-0">
        <div className="flex items-baseline gap-2 px-4 pb-2 pt-3">
          <h2 className="text-[0.9375rem] font-semibold">Notifications</h2>
          {items.length > 0 ? <span className="text-sm tabular-nums text-muted-foreground">· {items.length}</span> : null}
          {admin ? (
            <button
              type="button"
              onClick={() => setAnnonceOuverte((o) => !o)}
              aria-expanded={annonceOuverte}
              className="ml-auto inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              <Megaphone className="h-3.5 w-3.5" aria-hidden />
              Annonce
            </button>
          ) : null}
        </div>

        {/* Annonce à toute l'équipe (administrateurs) : une ligne, qui ne s'ouvre qu'à la demande. */}
        {admin && annonceOuverte ? (
          <form
            className="flex items-center gap-2 border-t px-4 py-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              envoyerAnnonce();
            }}
          >
            <Input
              value={annonce}
              onChange={(e) => setAnnonce(e.target.value)}
              maxLength={LONGUEUR_MAX_ANNONCE}
              placeholder="Message à toute l'équipe"
              aria-label="Message à toute l'équipe"
              autoFocus
              className="h-9 md:h-8"
            />
            <Button type="submit" size="sm" disabled={enCours || !annonce.trim()} className="h-9 shrink-0 gap-1.5 md:h-8">
              <Send className="h-3.5 w-3.5" aria-hidden />
              Envoyer
            </Button>
          </form>
        ) : null}

        {/* Cet appareil : une seule ligne, selon son état. */}
        <div className="border-y bg-muted/40 px-4 py-2.5 text-[0.8125rem] leading-snug">
          {etat === "actif" ? (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">Actives sur cet appareil</span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <button type="button" onClick={tester} disabled={enCours} className="font-medium underline-offset-4 hover:underline disabled:opacity-50">
                  Tester
                </button>
                <button type="button" onClick={desactiver} disabled={enCours} className="text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50">
                  Couper
                </button>
              </span>
            </div>
          ) : etat === "a-activer" ? (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 text-muted-foreground">Recevoir aussi les alertes sur l&apos;écran de cet appareil.</span>
              <Button type="button" size="sm" onClick={activer} disabled={enCours || !clePublique} className="h-9 shrink-0 md:h-8">
                Activer
              </Button>
            </div>
          ) : etat === "ecran-accueil" ? (
            <p className="text-muted-foreground">
              Sur iPhone : ouvre Superhosts dans Safari, touche <span className="font-medium text-foreground">Partager</span> puis <span className="font-medium text-foreground">Sur l&apos;écran d&apos;accueil</span>. Ouvre ensuite l&apos;app depuis son icône et reviens ici pour activer.
            </p>
          ) : etat === "refuse" ? (
            <p className="text-muted-foreground">Les notifications sont bloquées pour Superhosts sur cet appareil : autorise-les dans les réglages du téléphone ou du navigateur, puis reviens ici.</p>
          ) : etat === "indisponible" ? (
            <p className="text-muted-foreground">Ce navigateur ne sait pas afficher de notifications. La liste ci-dessous reste à jour.</p>
          ) : (
            <p className="text-muted-foreground">Vérification de cet appareil…</p>
          )}
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-b px-4 py-2.5 text-[0.8125rem] leading-snug">
          <span className="min-w-0">
            Sons de l&apos;app à chaque notification
            <span className="block text-xs text-muted-foreground">Caisse pour une réservation, tintement pour le reste. App fermée : le son du téléphone.</span>
          </span>
          <Switch checked={sonActif} onCheckedChange={changerSon} aria-label="Sons de l'app à chaque notification" />
        </label>

        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Rien de nouveau pour l&apos;instant.</p>
        ) : (
          <ul className="max-h-[min(60vh,26rem)] divide-y overflow-y-auto overscroll-contain">
            {items.map((n) => {
              const Icone = ICONES[n.categorie] ?? Bell;
              return (
                <li key={n.id}>
                  <Link href={n.lien} onClick={() => setOuvert(false)} className={cn("flex items-start gap-2.5 px-4 py-2.5 transition-colors hover:bg-muted/60", n.nonLue && "bg-primary/[0.04]")}>
                    <Icone className={cn("mt-0.5 h-4 w-4 shrink-0", n.categorie === "urgence" ? "text-red-600 dark:text-red-400" : "text-muted-foreground")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold">{n.titre}</span>
                        <time dateTime={n.createdAt} className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
                          {quandNotif(n.createdAt, maintenant)}
                        </time>
                      </span>
                      {n.corps ? <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground [overflow-wrap:anywhere] line-clamp-3">{n.corps}</span> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
