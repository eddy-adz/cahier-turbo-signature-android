// Réseau d'abord (les mises à jour arrivent tout de suite), copie locale si hors ligne.
const CACHE = 'cahier-turbo-v13';
const CORE = ['/app.html', '/app.js', '/plus.js', '/app.css', '/manifest.json', '/privacy.html', '/fonts/titre.woff2', '/fonts/anybody.woff2', '/fonts/texte-400.woff2', '/fonts/texte-700.woff2', '/icon-192.png', '/icon-512.png'];
const SHARE = 'ct-share';
const clean = async (res) => new Response(await res.blob(), { status: 200, headers: res.headers });

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map(async (u) => {
    const res = await fetch(u, { cache: 'reload' });
    if (res.ok) await c.put(u, await clean(res));
  }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SHARE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Un fichier partagé depuis une autre appli est rangé ici, puis lu par la page (plus.js). Il ne passe par aucun serveur.
async function receiveShare(request) {
  const form = await request.formData();
  await caches.delete(SHARE);
  const cache = await caches.open(SHARE);
  const files = form.getAll('files').filter((f) => typeof f !== 'string' && f.size).slice(0, 10);
  await Promise.all(files.map((f, i) => cache.put('/shared/' + i, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name) } }))));
  const text = ['title', 'text', 'url'].map((k) => form.get(k)).filter((v) => typeof v === 'string' && v.trim()).join('\n');
  if (text && !files.length) await cache.put('/shared/text', new Response(text));
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname === '/share-target') {
    e.respondWith(receiveShare(e.request).catch(() => {}).then(() => Response.redirect('/app.html?partage=1' + url.search.replace('?', '&'), 303)));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const vendor = url.pathname.startsWith('/vendor/');
  const keep = vendor || CORE.includes(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(url.pathname);
    if (vendor && saved) return saved;
    const online = fetch(e.request).then(async (res) => {
      if (keep && res.ok && !res.redirected) await cache.put(url.pathname, await clean(res.clone()));
      return res;
    });
    const fallback = saved || (e.request.mode === 'navigate' ? await cache.match('/app.html') : null);
    if (!fallback) return online;
    // Connexion très lente : on affiche la copie après 5 secondes.
    return Promise.race([online.catch(() => fallback), new Promise((r) => setTimeout(() => r(fallback), 5000))]);
  })());
});
