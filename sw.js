const CACHE_NAME = 'workhub-shell-v6';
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
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(SHELL_ASSETS).catch(function() {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function(event) {
  if (event.request.url.indexOf('script.google.com') !== -1) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then(function(networkRes) {
        if (networkRes && networkRes.status === 200 && event.request.method === 'GET') {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, clone);
          });
        }
        return networkRes;
      })
      .catch(function() {
        return caches.match(event.request);
      })
  );
});

/* ================= NATIVE WEB PUSH ================= */

function buildCategoryRingIcon(cat) {
  const palette = {
    repair: { ring: '#a855f7', glyph: '#d8b4fe' },
    ecom:   { ring: '#f59e0b', glyph: '#fcd34d' },
    social: { ring: '#38bdf8', glyph: '#7dd3fc' },
    hold:   { ring: '#f43f5e', glyph: '#fda4af' },
    open:   { ring: '#10b981', glyph: '#6ee7b7' },
    lunch:  { ring: '#64748b', glyph: '#94a3b8' }
  };
  const c = palette[cat] || palette.open;

  let glyphSvg = '';
  if (cat === 'repair') {
    // Minimalist wrench
    glyphSvg = '<path d="M55.4 38.6a2.5 2.5 0 0 0 0 3.5l4 4a2.5 2.5 0 0 0 3.5 0l9.4-9.4a15 15 0 0 1-19.8 19.8l-17.3 17.3a5.3 5.3 0 0 1-7.5-7.5l17.3-17.3a15 15 0 0 1 19.8-19.8l-9.4 9.4z" fill="none" stroke="' + c.glyph + '" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>';
  } else if (cat === 'ecom') {
    // Minimalist shopping bag / orders glyph
    glyphSvg = '<path d="M35 42h26l-2 26H37l-2-26z" fill="none" stroke="' + c.glyph + '" stroke-width="4.5" stroke-linejoin="round"/><path d="M42 42v-4a6 6 0 0 1 12 0v4" fill="none" stroke="' + c.glyph + '" stroke-width="4.5" stroke-linecap="round"/>';
  } else if (cat === 'social') {
    // Minimalist 4-point sparkle
    glyphSvg = '<path d="M48 28l4.8 14.2L67 47l-14.2 4.8L48 66l-4.8-14.2L29 47l14.2-4.8L48 28z" fill="none" stroke="' + c.glyph + '" stroke-width="4.5" stroke-linejoin="round"/>';
  } else if (cat === 'hold') {
    // Minimalist clock / hold marker
    glyphSvg = '<circle cx="48" cy="48" r="16" fill="none" stroke="' + c.glyph + '" stroke-width="4.5"/><path d="M48 39v9l6 4" fill="none" stroke="' + c.glyph + '" stroke-width="4.5" stroke-linecap="round"/>';
  } else if (cat === 'lunch') {
    // Minimalist pause / unplugged bars
    glyphSvg = '<line x1="42" y1="36" x2="42" y2="60" stroke="' + c.glyph + '" stroke-width="5" stroke-linecap="round"/><line x1="54" y1="36" x2="54" y2="60" stroke="' + c.glyph + '" stroke-width="5" stroke-linecap="round"/>';
  } else {
    // Minimalist check / open floor availability
    glyphSvg = '<path d="M36 49l8 8 16-16" fill="none" stroke="' + c.glyph + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">' +
      '<circle cx="48" cy="48" r="44" fill="#090b0f" stroke="' + c.ring + '" stroke-width="5"/>' +
      glyphSvg +
    '</svg>';

  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

self.addEventListener('push', function(event) {
  event.waitUntil((async function() {
    let data = {
      title: '🔔 WorkHub Schedule Nudge',
      body: 'Next block starting in 5 minutes.',
      blockCat: 'open',
      tag: 'workhub-nudge'
    };

    try {
      if (event.data) {
        const parsed = event.data.json();
        data = Object.assign(data, parsed);
      }
    } catch (e) {
      if (event.data) data.body = event.data.text();
    }

    await self.registration.showNotification(data.title, {
      body: data.body,
      icon: buildCategoryRingIcon(data.blockCat),
      badge: './badge-96.png',
      tag: data.tag || 'workhub-nudge',
      renotify: true,
      vibrate: [140, 60, 140],
      data: { url: './index.html' }
    });
  })());
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(windowClients) {
      for (let i = 0; i < windowClients.length; i++) {
        if ('focus' in windowClients[i]) return windowClients[i].focus();
      }
      if (clients.openWindow) return clients.openWindow('./index.html');
    })
  );
});
