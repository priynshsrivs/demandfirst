// Keeps the whole app on this device, so the demo still runs with no internet.
// The build fills in the two constants. The language model has its own cache,
// managed by src/ai/worker.ts, because it is large and rarely changes.
const VERSION = "__VERSION__";
const FILES = ["__FILES__"];
const CACHE = `df-app-${VERSION}`;

self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" })));
      await self.skipWaiting();
    })(),
  ),
);

self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      // Keep one older version: a tab that is still open may ask for its files.
      const old = (await caches.keys()).filter((k) => k.startsWith("df-app-") && k !== CACHE);
      await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  ),
);

/** Pages come from the network while it answers, so a new release shows at once.
 *  "no-cache" asks the server every time: GitHub Pages lets the browser reuse a page for ten minutes. */
async function page(request) {
  const saved = await (await caches.open(CACHE)).match("./");
  if (!saved) return fetch(request);
  try {
    const res = await Promise.race([
      fetch(request, { cache: "no-cache" }),
      new Promise((_, no) => {
        setTimeout(no, 2500);
      }),
    ]);
    return res.status < 500 ? res : saved;
  } catch {
    return saved;
  }
}
async function file(request) {
  return (await (await caches.open(CACHE)).match(request)) ?? (await caches.match(request)) ?? fetch(request);
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(request.mode === "navigate" ? page(request) : file(request));
});
