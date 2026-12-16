const CACHE_NAME = 'workhub-shell-v16';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './badge-96.png'
];

self.addEventListener('install', function(event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(SHELL_ASSETS).catch(function() {});
    })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    }).then(function() {
      return self.clients.claim();
    })
  );
});

// Cache-first for static shell/icons (so Doze push notifications never stall fetching badge-96.png),
// Network-first for HTML documents & dynamic requests.
self.addEventListener('fetch', function(event) {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticAsset = /\.(png|svg|json|ico|webp)$/i.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then(function(cached) {
        if (cached) return cached;
        return fetch(event.request).then(function(resp) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(function(cache) { cache.put(event.request, copy); });
          return resp;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(function(resp) {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, copy);
        });
        return resp;
      })
      .catch(function() {
        return caches.match(event.request).then(function(cached) {
          return cached || caches.match('./index.html');
        });
      })
  );
});

// Generate colored circle + category-relevant glyph icon matching block category
function buildCategoryIconDataUrl(cat) {
  const palette = {
    open:   { bg: '#064e3b', ring: '#10b981', glyph: '<path d="M40 51 L47 58 L61 43" fill="none" stroke="#6ee7b7" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>' },
    ecom:   { bg: '#78350f', ring: '#f59e0b', glyph: '<path d="M51 38 H40 V49 L51 60 L62 49 L51 38 Z" fill="none" stroke="#fcd34d" stroke-width="4.5" stroke-linejoin="round"/><circle cx="45.5" cy="43.5" r="2.2" fill="#fcd34d"/>' },
    repair: { bg: '#4c1d95', ring: '#a855f7', glyph: '<path d="M58 40 A7 7 0 0 0 48 50 L39 59 A2.6 2.6 0 0 0 43 63 L52 54 A7 7 0 0 0 62 44 L57.5 48.5 L53.5 44.5 Z" fill="none" stroke="#e9d5ff" stroke-width="4.2" stroke-linejoin="round"/>' },
    social: { bg: '#0c4a6e', ring: '#38bdf8', glyph: '<path d="M50 36 L53.5 46.5 L64 50 L53.5 53.5 L50 64 L46.5 53.5 L36 50 L46.5 46.5 Z" fill="none" stroke="#bae6fd" stroke-width="4.2" stroke-linejoin="round"/>' },
    hold:   { bg: '#881337', ring: '#f43f5e', glyph: '<circle cx="50" cy="50" r="11.5" fill="none" stroke="#fecdd3" stroke-width="4.5"/><path d="M50 43 V50 L55 53" fill="none" stroke="#fecdd3" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' },
    lunch:  { bg: '#1e293b', ring: '#64748b', glyph: '<path d="M40 45 H56 V54 A6.5 6.5 0 0 1 49.5 60.5 H46.5 A6.5 6.5 0 0 1 40 54 Z M56 47 H60 A3.2 3.2 0 0 1 60 53.5 H56" fill="none" stroke="#cbd5e1" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' }
  };
  const p = palette[cat] || palette.open;

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 100 100">' +
      '<circle cx="50" cy="50" r="27" fill="' + p.bg + '" stroke="' + p.ring + '" stroke-width="5"/>' +
      p.glyph +
    '</svg>';

  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Native Web Push Listener
self.addEventListener('push', function(event) {
  let data = {
    title: 'WorkHub Schedule Alert',
    body: 'Upcoming schedule block in 5 minutes.',
    blockCat: 'open',
    tag: 'workhub-nudge'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = Object.assign(data, parsed);
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: buildCategoryIconDataUrl(data.blockCat),
    badge: './badge-96.png',
    tag: data.tag || 'workhub-nudge',
    renotify: true,
    vibrate: [180, 90, 180],
    data: { url: './index.html' }
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Open or focus WorkHub when notification is tapped
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./index.html');
    })
  );
});
