// Water Tracker service worker.
// Strategy:
//   navigation  -> network-first, fall back to cached shell (works offline,
//                  and a fresh deploy is picked up immediately when online)
//   /assets/*   -> cache-first (Vite hashes these filenames, so they're
//                  immutable — safe to serve from cache forever)
//   everything else (Supabase API, etc.) -> straight to network, never cached
//
// Sips logged while offline are held by the app's own localStorage queue,
// not here; this worker only makes the app itself load without a network.

// Both values are injected at build time by scripts/build-sw.mjs; the
// fallbacks keep this file valid when served straight from public/ in dev.
const VERSION = self.__WT_VERSION__ ?? "dev";
const PRECACHE = self.__WT_PRECACHE__ ?? ["/", "/index.html", "/manifest.webmanifest"];

const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      // ignore individual misses so one 404 can't abort the whole install
      .then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

// ---------------------------------------------------------------------------
// Daily check-in notification
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Water Tracker";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "How's Bubbles doing today?",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "daily-summary", // replaces, never stacks up
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (w.url.includes(self.location.origin)) return w.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase & friends: untouched

  // App shell for every in-app route (including /t/{code} sticker taps).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put("/index.html", copy));
          return res;
        })
        // ignoreVary: the server sends `Vary: Accept-Encoding`, and without
        // this a cached entry never matches the real request (silent offline
        // failure — verified in a headless offline test).
        .catch(() =>
          caches.match("/index.html", { ignoreVary: true }).then((r) => r ?? Response.error()),
        ),
    );
    return;
  }

  // Hashed build assets + icons.
  if (url.pathname.startsWith("/assets/") || /\.(png|svg|woff2?|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then(
        (hit) =>
          hit ??
          fetch(request).then((res) => {
            const copy = res.clone();
            caches.open(ASSETS).then((c) => c.put(request, copy));
            return res;
          }),
      ),
    );
  }
});
