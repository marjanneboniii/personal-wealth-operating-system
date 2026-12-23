/* PWOS Service Worker — "installed app" behaviour.
   Strategy:
     • Static assets (_next/static, fonts, icons): cache-first.
     • Page navigations: NETWORK-ONLY, falling back to the /offline shell.
       SECURITY (L-03): private, per-user financial pages are NEVER stored in
       Cache Storage. In a previous version navigations were cached
       network-first; on a shared device the next user could open a cached
       page of the previous user after logout.
     • Fonts are self-hosted now (L-02) — no cross-origin caching at all.
     • No API responses are ever cached — accounting reads/writes hit the server.
     • On logout/login the client posts {type:"PURGE_CACHES"} → every cache is
       wiped so no residue of the previous tenant survives on the device. */

const VERSION = "pwos-v9"; // bump → old versioned caches (incl. legacy page cache) are deleted on activate
const STATIC_CACHE = VERSION + "-static";

// Brand assets (VEZAN) — immutable, cache-first.
const BRAND_ASSETS = [
  "/offline",
  "/icon.svg",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/icon-maskable-512.png",
  "/icon-96.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(BRAND_ASSETS))
      .catch(() => {}),
  );
  self.skipWaiting();
});

async function purgeAllCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.map((k) => caches.delete(k)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Delete any cache from older SW versions — removes the legacy
      // "pwos-v1-pages" cache that may hold another user's private pages.
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

// Explicit tenant-switch signal from the app (logout / login / register).
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "PURGE_CACHES") {
    event.waitUntil(purgeAllCaches());
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // No API mutations are ever cached
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // nothing cross-origin is cached

  // Never cache API responses — financial truth is always network-only.
  if (url.pathname.startsWith("/api/")) return;

  // Next.js build assets + brand icons + self-hosted fonts: immutable → cache-first
  if (
    url.pathname.startsWith("/_next/static") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/ir-icons/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/favicon.svg" ||
    url.pathname === "/icon-192.png" ||
    url.pathname === "/icon-512.png" ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === "/icon-maskable-512.png" ||
    url.pathname === "/icon-96.png" ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const isNext = url.pathname.startsWith("/_next/");
        const isImmutable = (res) => (res.headers.get("cache-control") || "").includes("immutable");

        const cached = await cache.match(req);
        if (cached) {
          // A cached /_next/ asset is only trustworthy if the response that was
          // stored declared itself immutable — i.e. it is content-hashed, so
          // this URL can never mean anything else. Anything else under /_next/
          // is a dev-server file whose NAME is reused while its CONTENT changes;
          // serving that from cache freezes the app at an old stylesheet.
          if (!isNext || isImmutable(cached)) return cached;
          await cache.delete(req);
        }

        const res = await fetch(req);
        if (res.ok && (isImmutable(res) || !isNext)) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Page navigations: network only → /offline shell. Private HTML is never
  // written to Cache Storage (tenant isolation on shared devices).
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(req);
        } catch (err) {
          const offline = await caches.match("/offline");
          return offline || Response.error();
        }
      })(),
    );
    return;
  }

  // Remaining GETs (including /api if they reached here): network only.
});
