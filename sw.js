const CACHE_NAME = 'workhub-shell-v15';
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

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Cache-first for static shell icons/badges (prevents Android Doze stalls during push),
// Network-first for HTML & Apps Script API calls.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticAsset = /\.(png|svg|json)$/i.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

// Handle Native Web Push events sent via Cloudflare Worker relay
self.addEventListener('push', (event) => {
  let data = {
    title: 'WorkHub Schedule Nudge',
    body: 'Upcoming block starting in 5 minutes.',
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

  const iconUrl = buildCategoryIconDataUrl(data.blockCat);

  const options = {
    body: data.body,
    icon: iconUrl,
    badge: './badge-96.png',
    tag: data.tag || ('workhub-' + Date.now()),
    renotify: true,
    requireInteraction: false,
    vibrate: [180, 80, 180],
    data: { url: './index.html' }
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Automatically re-sync rotated push subscriptions while locked/backgrounded
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const sub = event.newSubscription || (
        event.oldSubscription && event.oldSubscription.options
          ? await self.registration.pushManager.subscribe(event.oldSubscription.options)
          : null
      );
      if (!sub) return;
      await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'savePushSubscription',
          subscription: sub.toJSON(),
          oldEndpoint: event.oldSubscription ? event.oldSubscription.endpoint : ''
        })
      });
    } catch (err) {
      // Will retry on next app open if offline
    }
  })());
});

// Open or focus WorkHub PWA when notification is tapped
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL('./index.html', self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Generate colored WorkHub SVG icon matching block category
function buildCategoryIconDataUrl(cat) {
  const palette = {
    open:   { c1: '#10b981', c2: '#34d399', c3: '#059669' }, // Emerald Green
    ecom:   { c1: '#f97316', c2: '#f59e0b', c3: '#fbbf24' }, // Amber Orange
    repair: { c1: '#9333ea', c2: '#a855f7', c3: '#c084fc' }, // Purple
    social: { c1: '#0284c7', c2: '#38bdf8', c3: '#7dd3fc' }, // Sky Blue
    hold:   { c1: '#e11d48', c2: '#f43f5e', c3: '#fb7185' }, // Rose Red
    lunch:  { c1: '#475569', c2: '#64748b', c3: '#94a3b8' }  // Slate Gray
  };
  const p = palette[cat] || palette.open;

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 100 100">' +
      '<rect width="100" height="100" rx="22" fill="#090b0f"/>' +
      '<path d="M16 32 L34 15 H76 C81.5 15 85 18.5 85 24 V32 H16 Z" fill="none" stroke="' + p.c1 + '" stroke-width="8" stroke-linejoin="round"/>' +
      '<rect x="16" y="32" width="17" height="17" fill="none" stroke="' + p.c2 + '" stroke-width="8"/>' +
      '<rect x="33" y="32" width="52" height="17" fill="none" stroke="' + p.c2 + '" stroke-width="8"/>' +
      '<rect x="16" y="49" width="17" height="17" fill="none" stroke="' + p.c2 + '" stroke-width="8"/>' +
      '<rect x="33" y="49" width="52" height="17" fill="none" stroke="' + p.c2 + '" stroke-width="8"/>' +
      '<path d="M16 66 H33 V84 H25 C19.5 84 16 80.5 16 75 Z" fill="none" stroke="' + p.c3 + '" stroke-width="8" stroke-linejoin="round"/>' +
      '<path d="M33 66 H85 V67 L67 84 H33 Z" fill="none" stroke="' + p.c3 + '" stroke-width="8" stroke-linejoin="round"/>' +
    '</svg>';

  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
