// Service worker: keeps the game's files on the device, so a second visit does not download the 25 MB of models and textures again, and the game opens offline.
// Pictures, models, people, three.js and fonts are taken from the cache first (they only change under a new name). The page and the game's own code are fetched fresh when there is a connection, and come from the cache when there is none.
// Change VERSION to throw every old cache away.
const VERSION = 'bike-jikiaze-v1';
const STATIC = /^\/(vendor|assets|props|people)\/|^\/(favicon|apple-touch-icon|icon-|og-image|splash)|fonts\.(googleapis|gstatic)\.com/;
const OURS = /^\/$|^\/(index\.html|legacy\/|js\/|lib\/|vendor\/|assets\/|props\/|people\/|site\.webmanifest|robots\.txt|favicon|apple-touch-icon|icon-|og-image|splash)/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url), own = u.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!font && !(own && OURS.test(u.pathname))) return; // anything else (tooling, other services) goes straight through
  e.respondWith(STATIC.test(font ? u.href : u.pathname) ? cacheFirst(r) : networkFirst(r));
});
async function cacheFirst(r) {
  const c = await caches.open(VERSION), hit = await c.match(r); if (hit) return hit;
  const res = await fetch(r); if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res;
}
async function networkFirst(r) {
  const c = await caches.open(VERSION);
  try { const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; }
  catch (err) { const hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' }) || (r.mode === 'navigate' ? await c.match('/') : null); if (hit) return hit; throw err; }
}
