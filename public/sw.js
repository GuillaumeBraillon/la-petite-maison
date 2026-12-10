// Service Worker de La Petite Maison : notifications push uniquement.
// Pas de cache ni de mode hors-ligne : l'app dépend de Supabase (en ligne).
// Pas de gestionnaire `fetch` non plus (ROADMAP PWA-01) : Chrome n'en exige plus
// pour l'installation, et relayer chaque requête ajoutait de la latence.
// La détection d'une nouvelle version de l'app est faite côté page (`useAppUpdate`).

self.addEventListener("install", () => {
  // Force l'activation immédiate
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Prend le contrôle des clients immédiatement
  event.waitUntil(self.clients.claim());
});

/**
 * N'autorise que les URL de la même origine que l'application.
 * Toute autre URL (javascript:, data:, domaine externe…) est remplacée par "/".
 */
const toSafeUrl = (value) => {
  if (typeof value !== "string" || value.trim() === "") return "/";
  try {
    const parsed = new URL(value, self.location.origin);
    if (parsed.origin !== self.location.origin) return "/";
    return parsed.pathname + parsed.search + parsed.hash;
  } catch (_error) {
    return "/";
  }
};

self.addEventListener("push", (event) => {
  const fallbackPayload = {
    title: "La Petite Maison",
    body: "Vous avez une nouvelle notification.",
    url: "/",
    type: "request_pending",
  };

  let payload = fallbackPayload;

  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_error) {
      payload = {
        ...fallbackPayload,
        body: event.data.text() || fallbackPayload.body,
      };
    }
  }

  const options = {
    body: payload.body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: {
      url: toSafeUrl(payload.url),
      type: payload.type,
    },
    actions: [
      { action: "open", title: "Ouvrir" },
      { action: "close", title: "Fermer" },
    ],
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, options),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsList) => {
        for (const client of clientsList) {
          client.postMessage({ type: "user-notifications-updated" });
        }
      }),
    ])
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "close") {
    return;
  }

  const targetUrl = toSafeUrl(event.notification.data?.url);

  const openTarget = async () => {
    const clientsList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appClient = clientsList.find((client) => new URL(client.url).origin === self.location.origin);

    if (appClient) {
      try {
        // `navigate` échoue si l'onglet n'est pas contrôlé par ce Service Worker :
        // on se rabat alors sur une nouvelle fenêtre.
        const focused = await appClient.focus();
        if ("navigate" in focused) {
          await focused.navigate(targetUrl);
        }
        return;
      } catch (_error) {
        // repli ci-dessous
      }
    }

    await self.clients.openWindow(targetUrl);
  };

  event.waitUntil(openTarget());
});
