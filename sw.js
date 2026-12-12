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
/* ================= NATIVE WEB PUSH + TRANSPARENT MONOCHROME BADGE ================= */

async function buildTransparentWorkHubBadge() {
  try {
    if (typeof OffscreenCanvas === 'undefined') return './icon-192.png';
    const canvas = new OffscreenCanvas(96, 96);
    const ctx = canvas.getContext('2d');

    // Transparent background so Android renders only the crisp WorkHub silhouette
    ctx.clearRect(0, 0, 96, 96);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Top row (angled WorkHub top bar)
    ctx.beginPath();
    ctx.moveTo(16, 30);
    ctx.lineTo(32, 16);
    ctx.lineTo(74, 16);
    ctx.quadraticCurveTo(80, 16, 80, 22);
    ctx.lineTo(80, 30);
    ctx.closePath();
    ctx.stroke();

    // Middle split bar
    ctx.strokeRect(16, 30, 16, 17);
    ctx.strokeRect(32, 30, 48, 17);

    // Lower split bar
    ctx.strokeRect(16, 47, 16, 17);
    ctx.strokeRect(32, 47, 48, 17);

    // Bottom angled row
    ctx.beginPath();
    ctx.moveTo(16, 64);
    ctx.lineTo(32, 64);
    ctx.lineTo(32, 80);
    ctx.lineTo(24, 80);
    ctx.quadraticCurveTo(16, 80, 16, 72);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(32, 64);
    ctx.lineTo(80, 64);
    ctx.lineTo(64, 80);
    ctx.lineTo(32, 80);
    ctx.closePath();
    ctx.stroke();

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

    const transparentBadge = await buildTransparentWorkHubBadge();

    await self.registration.showNotification(data.title, {
      body: data.body,
      badge: transparentBadge,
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
