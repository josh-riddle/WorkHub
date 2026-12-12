const CACHE_NAME = 'workhub-shell-v4';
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
