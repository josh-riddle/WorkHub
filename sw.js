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
    open:   { bg: '#064e3b', ring: '#10b981', fg: '#6ee7b7', glyph: '<path d="M34 52 L45 63 L68 39" fill="none" stroke="#6ee7b7" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>' },
    ecom:   { bg: '#78350f', ring: '#f59e0b', fg: '#fcd34d', glyph: '<path d="M52 30 H34 V48 L52 66 L70 48 L52 30 Z" fill="none" stroke="#fcd34d" stroke-width="6.5" stroke-linejoin="round"/><circle cx="43" cy="39" r="3" fill="#fcd34d"/>' },
    repair: { bg: '#4c1d95', ring: '#a855f7', fg: '#e9d5ff', glyph: '<path d="M62 34 A11 11 0 0 0 47 49 L33 63 A4 4 0 0 0 39 69 L53 55 A11 11 0 0 0 68 40 L61 47 L55 41 Z" fill="none" stroke="#e9d5ff" stroke-width="6" stroke-linejoin="round"/>' },
    social: { bg: '#0c4a6e', ring: '#38bdf8', fg: '#bae6fd', glyph: '<path d="M50 28 L55 43 L70 48 L55 53 L50 68 L45 53 L30 48 L45 43 Z" fill="none" stroke="#bae6fd" stroke-width="6" stroke-linejoin="round"/>' },
    hold:   { bg: '#881337', ring: '#f43f5e', fg: '#fecdd3', glyph: '<circle cx="50" cy="50" r="18" fill="none" stroke="#fecdd3" stroke-width="6.5"/><path d="M50 39 V50 L58 55" fill="none" stroke="#fecdd3" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>' },
    lunch:  { bg: '#1e293b', ring: '#64748b', fg: '#cbd5e1', glyph: '<path d="M35 42 H60 V56 A10 10 0 0 1 50 66 H45 A10 10 0 0 1 35 56 Z M60 45 H66 A5 5 0 0 1 66 55 H60" fill="none" stroke="#cbd5e1" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' }
  };
  const p = palette[cat] || palette.open;

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 100 100">' +
      '<circle cx="50" cy="50" r="44" fill="' + p.bg + '" stroke="' + p.ring + '" stroke-width="7"/>' +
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
