const CACHE_NAME = 'workhub-shell-v12';
const SYNC_URL = 'https://script.google.com/macros/s/AKfycbwckwMCH3fYTmlx1npocd2HX7nTy84JP_RJbTyBdrbh7R3O3bkNWILtOkY35d9doCPp/exec';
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
    repair: { stroke: '#c084fc', ring: 'rgba(168, 85, 247, 0.45)', fill: 'rgba(168, 85, 247, 0.14)' },
    ecom:   { stroke: '#fbbf24', ring: 'rgba(245, 158, 11, 0.45)', fill: 'rgba(245, 158, 11, 0.14)' },
    social: { stroke: '#38bdf8', ring: 'rgba(56, 189, 248, 0.45)', fill: 'rgba(56, 189, 248, 0.14)' },
    hold:   { stroke: '#fb7185', ring: 'rgba(244, 63, 94, 0.45)',  fill: 'rgba(244, 63, 94, 0.14)' },
    open:   { stroke: '#34d399', ring: 'rgba(16, 185, 129, 0.45)', fill: 'rgba(16, 185, 129, 0.14)' },
    lunch:  { stroke: '#94a3b8', ring: 'rgba(148, 163, 184, 0.36)', fill: 'rgba(148, 163, 184, 0.12)' }
  };
  const c = palette[cat] || palette.open;

  let glyph24 = '';
  if (cat === 'repair') {
    glyph24 = '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>';
  } else if (cat === 'ecom') {
    glyph24 = '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>';
  } else if (cat === 'social') {
    glyph24 = '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z"/>';
  } else if (cat === 'hold') {
    glyph24 = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
  } else if (cat === 'lunch') {
    glyph24 = '<line x1="9.5" y1="6.5" x2="9.5" y2="17.5"/><line x1="14.5" y1="6.5" x2="14.5" y2="17.5"/>';
  } else {
    glyph24 = '<path d="M6.5 12.5l3.8 3.8 7.5-7.8"/>';
  }

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">' +
      '<circle cx="128" cy="128" r="88" fill="' + c.fill + '" stroke="' + c.ring + '" stroke-width="5"/>' +
      '<g transform="translate(128,128) scale(3.6) translate(-12,-12)" fill="none" stroke="' + c.stroke + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        glyph24 +
      '</g>' +
    '</svg>';

  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

self.addEventListener('push', function(event) {
  event.waitUntil((async function() {
    let data = {
      title: 'WorkHub Schedule Nudge',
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

    const cleanTitle = String(data.title || '').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/gu, '');

    await self.registration.showNotification(cleanTitle, {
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

self.addEventListener('pushsubscriptionchange', function(event) {
  event.waitUntil(
    (async function() {
      try {
        const appServerKey =
          (event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey) ||
          null;
        if (!appServerKey) return;

        const oldEndpoint = event.oldSubscription ? event.oldSubscription.endpoint : null;
        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey
        });

        await fetch(SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'savePushSubscription',
            subscription: newSub.toJSON(),
            oldEndpoint: oldEndpoint
          })
        });
      } catch (err) {
        // Fallback auto-heal on next app open will re-sync if offline
      }
    })()
  );
});
