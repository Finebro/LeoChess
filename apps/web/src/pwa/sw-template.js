/* SevenChess offline cache (service worker). Generated at build: the list of files and the version are filled in.
 * Every file of the app is cached at install, so the app works without the internet; Lichess puzzles still need it.
 * Same-origin GET only (other sites are not touched):
 *   assets/…  — names carry a content hash and never change: cache first;
 *   the rest  — page, library, engine, sounds: network first (a new release shows at once), the cache when offline. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `sevenchess-${VERSION}`;
const SCOPE = new URL('./', self.location.href).href;
// Servers may answer with `Vary: Origin`; module scripts send an Origin header, so lookups ignore Vary.
const MATCH = { ignoreSearch: true, ignoreVary: true };

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('sevenchess-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function fromCache(c, req) {
  return (
    (await c.match(req, { ignoreSearch: true })) ??
    (req.mode === 'navigate' ? await c.match(SCOPE) : undefined)
  );
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !req.url.startsWith(SCOPE)) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      if (url.href.startsWith(`${SCOPE}assets/`)) return (await c.match(req, MATCH)) ?? fetch(req);
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') c.put(req.mode === 'navigate' ? SCOPE : req, res.clone());
        return res;
      } catch (err) {
        const hit = await fromCache(c, req);
        if (hit) return hit;
        throw err;
      }
    }),
  );
});
