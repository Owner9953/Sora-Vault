const VERSION = 'sv-v5';
const SHELL = 'sv-shell-' + VERSION;
const IMAGES = 'sv-images-' + VERSION;
const SHELL_ASSETS = ['./', './index.html', './manifest.json', './icon.svg', './icon-512.jpg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SHELL && k !== IMAGES).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

function isImageRequest(req) {
  const url = req.url;
  return /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(url) || req.destination === 'image';
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // Navigation: app shell
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.match('./index.html').then((r) => r || fetch(req).catch(() => caches.match('./index.html')))
    );
    return;
  }

  // Images: network-first with cache fallback, cache successful responses
  if (isImageRequest(req)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(IMAGES).then((c) => {
              c.put(req, clone).then(() => trimImageCache());
            });
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Other same-origin assets: cache-first
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then((r) => r || fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(SHELL).then((c) => c.put(req, clone));
        }
        return res;
      }))
    );
    return;
  }

  // Cross-origin API/data: network only
});

async function trimImageCache() {
  const cache = await caches.open(IMAGES);
  const keys = await cache.keys();
  const MAX = 120;
  if (keys.length <= MAX) return;
  // delete oldest (first inserted)
  const toDelete = keys.length - MAX;
  for (let i = 0; i < toDelete; i++) {
    await cache.delete(keys[i]);
  }
}