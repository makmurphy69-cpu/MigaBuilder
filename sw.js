/* MigaBuilder offline support.
 * Pages: network first, so visitors always get the latest version when online,
 * falling back to the last copy seen when offline.
 * Styles, scripts and CDN libraries: served from cache and refreshed in the background.
 * Analytics, AI proxies and Wikipedia requests are never cached. */
'use strict';
const VERSION = 'miga-v14';
const PAGES = VERSION + '-pages';
const ASSETS = VERSION + '-assets';
const CDN = VERSION + '-cdn';
const CDN_LIMIT = 80;
const CORE = ['/', '/index.html', '/local-tools.css', '/tutorials.css', '/tutorials.js', '/miga-extras.js', '/miga-fullscreen.js', '/miga-palette.js', '/usage-counter.js', '/i18n.js', '/home-i18n.js', '/favicon.svg', '/assets/icon-192.png', '/manifest.webmanifest', '/404.html'];
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'cdn.sheetjs.com'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(PAGES).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (e) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const home = await cache.match('/index.html');
    return home || new Response('<h1>You are offline</h1><p>Open this page once while online to use it offline.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request).then(response => {
    // Opaque responses (status 0) come from CDN scripts loaded without CORS; they are still usable offline.
    if (response.ok || response.type === 'opaque') {
      cache.put(event.request, response.clone()).then(() => cacheName === CDN && trim(CDN, CDN_LIMIT));
    }
    return response;
  }).catch(() => cached || Response.error());
  if (cached) { event.waitUntil(refresh.catch(() => {})); return cached; }
  return refresh;
}

// "Share to MigaBuilder" (share_target in manifest.webmanifest): the phone posts the shared files or text to
// /share.html. They are kept in this browser (IndexedDB), never sent on, and share.html asks which tool to open.
async function takeShare(request) {
  try {
    const form = await request.formData();
    const files = form.getAll('files').filter(f => f && typeof f === 'object' && f.size).slice(0, 60);
    const text = ['title', 'text', 'url'].map(k => String(form.get(k) || '').trim()).filter((v, i, all) => v && all.indexOf(v) === i);
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('miga-handoff', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    await new Promise((ok, no) => {
      const t = db.transaction('files', 'readwrite');
      t.objectStore('files').put({ id: 'share', files: files.map(f => ({ blob: f, name: f.name || 'shared', type: f.type })), text: text.join('\n'), at: Date.now() });
      t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
    });
    db.close();
    return Response.redirect('/share.html?shared=1', 303);
  } catch (e) { return Response.redirect('/share.html?shared=0', 303); }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method === 'POST' && new URL(request.url).origin === self.location.origin && new URL(request.url).pathname === '/share.html') {
    event.respondWith(takeShare(request));
    return;
  }
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/') {
      event.respondWith(networkFirst(request));
    } else if (!url.pathname.startsWith('/cloudflare-worker/') && !url.pathname.startsWith('/videos/') && !url.pathname.startsWith('/samples/') && !url.pathname.startsWith('/assets/demos/') && !url.pathname.startsWith('/coloring-library/openmoji/')) {
      // Videos and samples are large and use range requests, so they always come from the network.
      // The thousands of coloring-library pictures use the normal browser cache instead of filling this one.
      event.respondWith(staleWhileRevalidate(event, ASSETS));
    }
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(event, CDN));
  }
});

// "Save every tool for offline use" (command palette): cache the pages it lists and report back.
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type !== 'precache' || !Array.isArray(data.urls)) return;
  const port = event.ports && event.ports[0];
  event.waitUntil(caches.open(PAGES).then(async cache => {
    let saved = 0;
    for (const url of data.urls.slice(0, 200)) {
      const u = new URL(url, self.location.origin);
      if (u.origin !== self.location.origin) continue;
      try { const r = await fetch(u.href, { cache: 'no-cache' }); if (r.ok) { await cache.put(u.href, r); saved++; } } catch (e) {}
    }
    if (port) port.postMessage({ saved: saved, total: data.urls.length });
  }));
});

// A tapped "your video is ready" notice (Clip Forge) brings the page back, or opens it.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const page = list.find(c => /clip-forge\.html/.test(c.url));
    if (page) return page.focus();
    return self.clients.openWindow('/clip-forge.html');
  }));
});
