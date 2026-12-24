/* CANDLE service worker — offline app shell, stale-while-revalidate.
   Bump CACHE when you ship changes to force clients to update. */
const CACHE = "candle-v17";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    // "reload": take the files from the server. The browser may keep an old copy for hours, and a new version
    // installed with an old app.js would ignore newer features (this is how ?lang= got lost after an update).
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Only handle same-origin GETs; everything else goes to the network.
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Page loads may carry ?lang= from gamestheory.org: keep one cached copy of the page, without the query.
  const u = new URL(req.url);
  const key = req.mode === "navigate" ? u.origin + u.pathname : req;
  event.respondWith(
    caches.match(key).then((cached) => {
      // "no-cache": always ask the server if the file has changed (a page load can only be passed on as it is).
      const network = fetch(req.mode === "navigate" ? req : new Request(req, { cache: "no-cache" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(key, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
