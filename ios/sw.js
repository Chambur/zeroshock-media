/**
 * ZeroShock iOS PWA Service Worker — 100% Offline, Cache-First, Same-Origin Only.
 *
 * - Precachea los assets estáticos locales al instalarse.
 * - En peticiones de navegación (incluyendo Atajos Apple Pay con `?add=1&amount=...`),
 *   devuelve `./index.html` desde caché ignorando query params para operar en Modo Avión.
 * - Bloquea implícitamente cualquier origen externo (solo atiende `url.origin === self.location.origin`).
 */

const CACHE_NAME = "zeroshock-ios-v3";

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./icons/z0-mark.svg",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./js/domain/defaultCategories.js",
  "./js/domain/money.js",
  "./js/domain/merchantNormalizer.js",
  "./js/domain/categorizer.js",
  "./js/domain/recurringScheduler.js",
  "./js/domain/donutLogic.js",
  "./js/domain/appearance.js",
  "./js/domain/balanceMode.js",
  "./js/domain/csvCodec.js",
  "./js/domain/backupCodec.js",
  "./js/domain/shortcutParser.js",
  "./js/data/db.js",
  "./js/data/preferences.js",
  "./js/data/repository.js",
  "./js/i18n/es.js",
  "./js/i18n/en.js",
  "./js/i18n/i18n.js",
  "./js/ui/dom.js",
  "./js/ui/icons.js",
  "./js/ui/themeManager.js",
  "./js/ui/periodSelector.js",
  "./js/ui/dialogs.js",
  "./js/ui/transactionModal.js",
  "./js/ui/dashboardView.js",
  "./js/ui/chartsView.js",
  "./js/ui/appearanceView.js",
  "./js/ui/settingsView.js",
  "./js/ui/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Precacheo resiliente: guarda todos los assets disponibles sin fallar si falta alguno en desarrollo
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (assetUrl) => {
          try {
            const response = await fetch(assetUrl, { cache: "no-cache" });
            if (response && response.ok) {
              await cache.put(assetUrl, response);
            }
          } catch {
            // Ignorado durante precacheo si el asset aún no existe en fases tempranas
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Privacidad estricta: jamás interceptar ni reenviar peticiones a orígenes externos
  if (url.origin !== self.location.origin) return;

  // Navegación SPA (ignora query params para que `?add=1&amount=...` abra index.html en Modo Avión)
  if (request.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedIndex =
          (await cache.match("./index.html", { ignoreSearch: true })) ||
          (await cache.match("./", { ignoreSearch: true }));
        if (cachedIndex) {
          return cachedIndex;
        }
        try {
          const networkResponse = await fetch("./index.html");
          if (networkResponse && networkResponse.ok) {
            cache.put("./index.html", networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return new Response("ZeroShock Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        }
      })
    );
    return;
  }

  // Assets estáticos del mismo origen: cache-first
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) {
        return cached;
      }
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
          cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        return new Response("", { status: 503 });
      }
    })
  );
});
