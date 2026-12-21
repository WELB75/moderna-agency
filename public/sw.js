// Service worker de Superhosts : il n'a qu'un rôle, afficher les notifications poussées par l'app
// (lib/notifications.ts) et ouvrir la bonne page quand on touche l'une d'elles. Aucun cache, aucune
// interception des requêtes : l'app se comporte exactement comme avant.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Demande à une fenêtre de l'app, à l'écran, de jouer le son de la notification (bruit de caisse
// pour une réservation, tintement pour le reste). Elle répond si elle l'a vraiment joué : son coupé
// sur cet appareil, page qui n'a pas encore le droit d'émettre du son, ou ancienne version de
// l'app = pas de réponse, et c'est alors le son du téléphone qui sonne. Jamais de notification muette.
function demanderSon(fenetre, son) {
  return new Promise((resolve) => {
    try {
      const canal = new MessageChannel();
      const minuterie = setTimeout(() => resolve(false), 400);
      canal.port1.onmessage = (e) => {
        clearTimeout(minuterie);
        resolve(Boolean(e.data && e.data.joue));
      };
      fenetre.postMessage({ type: "son-superhosts", son }, [canal.port2]);
    } catch {
      resolve(false);
    }
  });
}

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
      // L'app est à l'écran : elle joue son propre son, et la notification s'affiche alors sans
      // celui du téléphone (pour ne pas en entendre deux). Sinon le téléphone sonne normalement.
      const visible = fenetres.find((f) => f.visibilityState === "visible");
      const sonJoue = visible ? await demanderSon(visible, son) : false;
      const tag = typeof charge.tag === "string" && charge.tag ? charge.tag : null;
      const options = {
        body: typeof charge.corps === "string" ? charge.corps : "",
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        silent: sonJoue,
        data: { lien },
      };
      if (tag) {
        // Une notification qui en remplace une autre (même étiquette) doit sonner elle aussi.
        options.tag = tag;
        options.renotify = !sonJoue;
      }
      // Vibration (Android ; ignorée ailleurs).
      if (!sonJoue) options.vibrate = [180, 80, 180];
      await self.registration.showNotification(titre, options);
      // L'app est ouverte quelque part : sa cloche se met à jour sans attendre. Le son a déjà été
      // demandé ci-dessus : `son` reste vide ici pour qu'aucune fenêtre ne le rejoue.
      for (const f of fenetres) f.postMessage({ type: "notification-superhosts", son: null, tag });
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
