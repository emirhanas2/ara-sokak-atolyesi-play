'use strict';

const build = "10c2dcb41b2a";
const scope = self.registration.scope;
const prefix = 'ara-workshop:' + scope + ':';
const cacheName = prefix + build;
const engine = 'game-' + build;
const gameFiles = new Set([
  'index.html', engine + '.js', engine + '.wasm', engine + '.wasm.zst', engine + '.pck',
  'wasm-stream.mjs', 'vendor/fzstd/index.mjs',
  engine + '.audio.worklet.js', engine + '.audio.position.worklet.js',
  'workshop-shell.css', 'workshop-shell.js', 'manifest.json',
  'index.icon.png', 'index.apple-touch-icon.png', 'pwa-icon-192.png',
  'photo-share.js', 'analytics.js', 'analytics-config.js', 'catalog-' + build + '.pck',
]);

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
  await self.clients.claim();
})()));

// The first visit can load some files before this worker controls the page.
// Copy the browser's successful responses only after the bench is interactive.
self.addEventListener('message', event => {
  const message = event.data;
  if (message?.type !== 'cache-workshop-boot' || message.build !== build ||
      !event.source?.url.startsWith(scope)) return;
  const boot = [
    './', engine + '.js', engine + '.pck', engine + (message.compressed ? '.wasm.zst' : '.wasm'),
    engine + '.audio.worklet.js', engine + '.audio.position.worklet.js',
    'workshop-shell.css', 'workshop-shell.js', 'analytics.js', 'analytics-config.js', 'photo-share.js',
    'wasm-stream.mjs', 'vendor/fzstd/index.mjs', 'index.icon.png', 'manifest.json',
  ];
  const shellFiles = new Set([
    'workshop-shell.css', 'workshop-shell.js', 'analytics.js', 'analytics-config.js', 'photo-share.js', 'wasm-stream.mjs',
  ]);
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    for (const name of boot) {
      const key = new URL(name, scope).href;
      if (await cache.match(key)) continue;
      const address = new URL(name === './' ? event.source.url : key);
      if (shellFiles.has(name)) address.searchParams.set('v', build);
      try {
        const response = await fetch(address, { cache: 'force-cache', priority: 'low' });
        if (!response.ok) continue;
        if (name === './' && !(await response.clone().text()).includes('name="ara-build" content="' + build + '"')) continue;
        await cache.put(key, response);
      } catch (_) { /* This page still works if storage or the network is unavailable. */ }
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const href = new URL(request.url);
  if (request.method !== 'GET' || !href.href.startsWith(scope) || request.headers.has('Range')) return;
  const name = href.pathname.slice(new URL(scope).pathname.length);
  const navigation = request.mode === 'navigate' && (name === '' || name === 'index.html');
  const theme = /^audio\/(theme_(tokyo|kyoto|neon|rainy|zen)|warm_workshop(_boss)?)\.ogg$/.test(name);
  const savedModel = name.startsWith('models-' + build + '/') && /^[a-z\d_-]+\.pck$/.test(name.split('/').at(-1));
  if (!navigation && !gameFiles.has(name) && !theme && !savedModel) return;
  const versioned = !navigation && (name.startsWith(engine + '.') || href.searchParams.get('v') === build);
  const key = new URL(navigation ? './' : name, scope).href;
  event.respondWith((async () => {
    try {
      if (versioned) {
        const cache = await caches.open(cacheName);
        const cached = await cache.match(key);
        if (cached) return cached;
      }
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
