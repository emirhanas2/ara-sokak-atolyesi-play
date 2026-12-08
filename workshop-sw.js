'use strict';

const build = "f4e780b07a34";
const scope = self.registration.scope;
const prefix = 'ara-workshop:' + scope + ':';
const cacheName = prefix + build;
const engine = 'game-' + build;
const gameFiles = new Set([
  'index.html', engine + '.js', engine + '.wasm', engine + '.pck',
  engine + '.audio.worklet.js', engine + '.audio.position.worklet.js',
  'workshop-shell.css', 'workshop-shell.js', 'manifest.json',
  'index.icon.png', 'index.apple-touch-icon.png', 'pwa-icon-192.png',
  'photo-share.js', 'analytics.js', 'analytics-config.js',
]);

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  const href = new URL(request.url);
  if (request.method !== 'GET' || !href.href.startsWith(scope) || request.headers.has('Range')) return;
  const name = href.pathname.slice(new URL(scope).pathname.length);
  const navigation = request.mode === 'navigate' && (name === '' || name === 'index.html');
  if (!navigation && !gameFiles.has(name)) return;
  const key = new URL(navigation ? './' : name, scope).href;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        const copy = response.clone();
        try {
          const cache = await caches.open(cacheName);
          // Do not extend single-response latency while caching the WebAssembly stream.
          event.waitUntil(cache.put(key, copy).catch(() => {}));
        } catch (_) {}
      }
      return response;
    } catch (error) {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(key);
      if (cached) return cached;
      throw error;
    }
  })());
});
