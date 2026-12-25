/*!
Required Notice: Copyright 2026 Kacper (KWH), https://candles.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/candle-game/blob/main/LICENSE
*/
/* CANDLE service worker: the whole game works offline.
   When you ship a change: raise the ?v= numbers in index.html and here, and CACHE. */
const CACHE = "candle-v23";
const ASSETS = [
  "./",
  "./theme.js?v=23",
  "./styles.css?v=23",
  "./app.js?v=23",
  "./icon.svg?v=2",
  "./icon-192.png?v=2",
  "./manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    // "reload": take the files from the server, never an older copy kept by the browser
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
  // only GET requests to this site, everything else goes straight to the network
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Page loads may carry ?lang= from gamestheory.org or ?c= from a challenge: one cached copy, without the query.
  const u = new URL(req.url);
  const key = req.mode === "navigate" ? u.origin + u.pathname : req;
  event.respondWith(
    // only this version's cache: an older worker may still write to its own one after it was deleted
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key);
      // the cached copy at once, a fresh one in the background for next time
      const network = fetch(req.mode === "navigate" ? req : new Request(req, { cache: "no-cache" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") cache.put(key, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
