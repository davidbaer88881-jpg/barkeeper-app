/* Barkeeper – Service Worker: macht die App installierbar und startet sie auch bei wackeligem Netz */
const CACHE = 'barkeeper-v12';
const CORE = ['./', './index.html', './karte.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './mqtt.min.js', './qrcode.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  // Eigene Dateien: immer zuerst aus dem Netz (damit Updates sofort ankommen), sonst aus dem Speicher
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    );
    return;
  }
  // Bibliotheken und Schriften: aus dem Speicher, im Hintergrund aktualisieren
  if (/(^|\.)cdn\.jsdelivr\.net$|^fonts\.(googleapis|gstatic)\.com$/.test(url.host)) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});

// Tipp auf eine Benachrichtigung: App nach vorne holen (oder öffnen)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.split('#')[0] === url.split('#')[0]) || cs[0];
    if (c) return c.focus().catch(() => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  }));
});

// Echte Push-Nachricht vom Server (kommt auch, wenn die App geschlossen oder das Handy gesperrt ist)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Barkeeper', body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'Barkeeper';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '', tag: d.tag || 'bk', renotify: true, requireInteraction: !!d.sticky,
    icon: './icon-192.png', badge: './icon-192.png',
    vibrate: d.kind === 'ready' ? [500, 150, 500, 150, 900] : [200, 80, 200],
    data: { url: d.url || './' }
  }));
});
