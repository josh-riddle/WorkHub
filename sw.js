const CACHE_NAME = 'workhub-shell-v3';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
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

/* ================= NATIVE WEB PUSH + BLOCK-COLORED ICON ================= */

const BLOCK_COLORS = {
  'repair':  { bg: '#2e1065', accent: '#a855f7', light: '#e9d5ff' },
  'social':  { bg: '#0c4a6e', accent: '#38bdf8', light: '#bae6fd' },
  'ecom':    { bg: '#451a03', accent: '#f59e0b', light: '#fde68a' },
  'hold':    { bg: '#4c0519', accent: '#f43f5e', light: '#fecdd3' },
  'open':    { bg: '#052e16', accent: '#10b981', light: '#a7f3d0' },
  'lunch':   { bg: '#1e293b', accent: '#94a3b8', light: '#e2e8f0' }
};

async function buildBlockColoredIcon(blockCat) {
  try {
    if (typeof OffscreenCanvas === 'undefined') return './icon-192.png';
    const palette = BLOCK_COLORS[blockCat] || BLOCK_COLORS['open'];
    const canvas = new OffscreenCanvas(192, 192);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = palette.bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, 192, 192, 42);
    ctx.fill();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(8, 8, 176, 176, 36);
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.roundRect(38, 44, 116, 22, 11);
    ctx.fill();

    ctx.fillStyle = palette.light;
    ctx.beginPath();
    ctx.roundRect(38, 84, 86, 22, 11);
    ctx.fill();

    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.roundRect(38, 124, 104, 22, 11);
    ctx.fill();

    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return await new Promise(function(resolve) {
      const reader = new FileReader();
      reader.onloadend = function() { resolve(reader.result || './icon-192.png'); };
      reader.onerror = function() { resolve('./icon-192.png'); };
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    return './icon-192.png';
  }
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

    const coloredIcon = await buildBlockColoredIcon(data.blockCat);

    await self.registration.showNotification(data.title, {
      body: data.body,
      icon: coloredIcon,
      badge: './icon-192.png',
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
