// Service worker: keeps the game's files on the device, so a second visit does not download them again and the game opens offline.
// files.json, written by scripts/build.mjs at every publish, lists every file with a fingerprint of its content. It is read fresh each time the page opens, and a kept file is used only if its fingerprint is still
// the listed one: whatever changed is downloaded again, whatever did not stays, and old and new code are never mixed. Nothing has to be renumbered by hand. Without files.json (the preview while building) nothing is kept.
const STORE = 'bike-jikiaze-2', LIST = '/files.json', FONT = /^fonts\.(googleapis|gstatic)\.com$/;
let list = null;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== STORE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return; const u = new URL(r.url);
  if (FONT.test(u.hostname)) e.respondWith(font(r)); else if (u.origin !== location.origin || u.pathname === '/sw.js' || u.pathname === LIST) return; else if (r.mode === 'navigate') e.respondWith(page(r, u)); else e.respondWith(file(r, u));
});
const key = (path, print) => `${path}?print=${print}`;
/** The list as the server has it now; the kept one when there is no connection. */
async function freshList() {
  const c = await caches.open(STORE); let res; try { res = await fetch(LIST, { cache: 'no-store' }); } catch { return list = await keptList(); }
  let j = {}; try { if (res.ok) j = await res.json(); else if (res.status >= 500) return list = await keptList(); } catch { /* not a list: nothing is kept */ }
  list = j; await c.put(LIST, new Response(JSON.stringify(j))); const good = new Set(Object.entries(j).map(([p, h]) => key(p, h))); for (const k of await c.keys()) { const u = new URL(k.url); if (u.origin === location.origin && u.searchParams.has('print') && !good.has(u.pathname + u.search)) await c.delete(k); } return list;
}
async function keptList() { const hit = await (await caches.open(STORE)).match(LIST); return hit ? hit.json() : {}; }
async function page(r, u) {
  const c = await caches.open(STORE), path = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname, [res] = await Promise.all([fetch(r, { cache: 'no-cache' }).catch(() => null), freshList()]);
  if (res) { if (res.ok && list[path]) await c.put('/kept-page' + path, res.clone()).catch(() => {}); return res; } return await c.match('/kept-page' + path) ?? Response.error();
}
async function file(r, u) {
  list ??= await keptList(); const print = list[u.pathname]; if (!print) return fetch(r, { cache: 'no-cache' });
  const c = await caches.open(STORE), k = key(u.pathname, print), hit = await c.match(k); if (hit) return hit;
  const res = await fetch(r, { cache: 'no-cache' }); if (res.status !== 200) return res; const body = await res.arrayBuffer(), type = { headers: { 'content-type': res.headers.get('content-type') ?? 'application/octet-stream' } };
  const got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join(''); if (got === print) await c.put(k, new Response(body, type)).catch(() => {}); /* anything else (a publish in progress, a full device) is used once and not kept */ return new Response(body, type);
}
async function font(r) { const c = await caches.open(STORE), hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok || res.type === 'opaque') c.put(r, res.clone()).catch(() => {}); return res; }
