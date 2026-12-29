// Abre la app sin conexión. "Red primero": cada versión nueva llega al toque.
const CACHE = 'vaquita-v1';
const ARCHIVOS = ['./', './index.html', './styles.css', './manifest.webmanifest', './js/app.js', './js/store.js',
  './js/calculos.js', './js/datos.js', './js/sanear.js', './js/nube.js', './config.js', './icons/icon-192.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  // En GitHub Pages el dominio se comparte con mis otras apps: solo se borran las cachés de esta.
  .then(ks => Promise.all(ks.filter(k => k.startsWith('vaquita-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // El SDK de Firebase tiene versión fija en la dirección: alcanza con bajarlo una vez.
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia))); }
    return r;
  }).catch(async () => {
    const c = await caches.open(CACHE);
    return (await c.match(e.request, { ignoreSearch: true })) || c.match('./index.html');
  }));
});
