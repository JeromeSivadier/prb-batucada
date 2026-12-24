// Service worker : tout est mis en cache à l'installation, l'appli marche ensuite sans réseau.
const CACHE = 'prb-v12';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './css/pc.css',
  './js/app.js', './js/state.js', './js/store.js', './js/audio.js', './js/model.js', './js/rendering.js', './js/songs.js',
  './js/instruments.js', './js/conductor.js', './js/omr.js', './js/ui.js',
  './js/views/player.js', './js/views/scan.js', './js/views/settings.js', './js/views/signs.js',
  './js/transcribe.js', './js/backup.js', './js/views/editor.js', './js/views/audio-import.js', './css/editor.css',
  './sons/caixa-o.wav', './sons/caixa-o2.wav', './sons/caixa-o3.wav', './sons/repique-o.wav', './sons/repique-x.wav', './sons/repique-g.wav', './sons/voix-luz.wav',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  // `reload` : sans cela, le navigateur peut ressortir de son cache HTTP (10 min sur GitHub Pages) les fichiers
  // de l'ancienne version, et la nouvelle s'installerait avec un contenu périmé.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Cache d'abord (appli hors ligne) ; les polices Google sont mises en cache au premier passage.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      const url = new URL(e.request.url);
      if (res.ok || res.type === 'opaque') {
        if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
      }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
