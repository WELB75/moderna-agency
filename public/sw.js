// Service worker de Superhosts : il n'a qu'un rôle, afficher les notifications poussées par l'app
// (lib/notifications.ts) et ouvrir la bonne page quand on touche l'une d'elles. Aucun cache, aucune
// interception des requêtes : l'app se comporte exactement comme avant.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let charge = {};
  try {
    charge = event.data ? event.data.json() : {};
  } catch {
    charge = {};
  }
  const titre = typeof charge.titre === "string" && charge.titre ? charge.titre : "Superhosts";
  const lien = typeof charge.lien === "string" && charge.lien.startsWith("/") ? charge.lien : "/dashboard";
  const son = charge.son === "caisse" ? "caisse" : null;
  event.waitUntil(
    (async () => {
      const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // L'app est à l'écran et va jouer son propre son (nouvelle réservation = bruit de caisse) :
      // la notification s'affiche sans le son du système, pour ne pas en entendre deux à la fois.
      const appVisible = fenetres.some((f) => f.visibilityState === "visible");
      await self.registration.showNotification(titre, {
        body: typeof charge.corps === "string" ? charge.corps : "",
        tag: typeof charge.tag === "string" ? charge.tag : undefined,
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        silent: Boolean(son && appVisible),
        data: { lien },
      });
      // L'app est ouverte quelque part : sa cloche se met à jour sans attendre, et elle joue le son.
      for (const f of fenetres) f.postMessage({ type: "notification-superhosts", son, tag: typeof charge.tag === "string" ? charge.tag : null });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const lien = (event.notification.data && event.notification.data.lien) || "/dashboard";
  event.waitUntil(
    (async () => {
      const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const f of fenetres) {
        if ("focus" in f) {
          await f.focus();
          if ("navigate" in f) await f.navigate(lien).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(lien);
    })()
  );
});
