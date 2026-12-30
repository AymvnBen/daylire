/* Garde l'appli en réserve pour qu'elle s'ouvre sans connexion. Change VERSION à chaque mise à jour. */
const VERSION = 'v6';
const FICHIERS = ['./','index.html','style.css','app.js','stockage.js','brouillon.js','boite.js','figtree.woff2','manifest.webmanifest','icones/icone-180.png','icones/icone-192.png','icones/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open('daylire-'+VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache:'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('daylire-') && n !== 'daylire-'+VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch:true }).then(r => r || fetch(e.request)));
});
