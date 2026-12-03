const BASE_URL = new URL(self.registration.scope).pathname;
const CACHE = `paper-reel-studio-v2-${BASE_URL.replace(/[^a-z0-9]+/gi, '-')}`;
const APP_SHELL = [BASE_URL];
const scopeUrl = new URL(BASE_URL, self.location.origin);
const isInScope = (path) => path === BASE_URL || path.startsWith(BASE_URL);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch(BASE_URL);
    if (!response.ok) throw new Error(`App shell could not be fetched: ${response.status}`);
    await cache.put(BASE_URL, response.clone());

    const html = await response.text();
    const localAssets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((match) => new URL(match[1], scopeUrl).pathname)
      .filter(isInScope);
    const assets = [...new Set([...APP_SHELL, ...localAssets])];
    await cache.addAll(assets);

    const extraAssets = new Set();
    await Promise.all(localAssets.filter((path) => path.endsWith('.css')).map(async (path) => {
      const assetUrl = new URL(path, self.location.origin);
      const css = await (await fetch(assetUrl)).text();
      for (const match of css.matchAll(/url\((\/[^)]+)\)/g)) {
        const assetPath = new URL(match[1], assetUrl).pathname;
        if (isInScope(assetPath)) extraAssets.add(assetPath);
      }
    }));

    await Promise.all(localAssets.filter((path) => path.endsWith('.js')).map(async (path) => {
      const assetUrl = new URL(path, self.location.origin);
      const js = await (await fetch(assetUrl)).text();
      for (const match of js.matchAll(/import\((?:`|\")?\.\/([^`\"]+?)(?:`|\")?\)/g)) {
        const assetPath = new URL(match[1], assetUrl).pathname;
        if (isInScope(assetPath)) extraAssets.add(assetPath);
      }
    }));

    if (extraAssets.size) await cache.addAll([...extraAssets]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('paper-reel-studio-') && key !== CACHE)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Never intercept AI providers, API keys, accounts or other cross-origin traffic.
  if (url.origin !== self.location.origin || !isInScope(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(BASE_URL, copy));
          }
          return response;
        })
        .catch(() => caches.match(BASE_URL, { ignoreVary: true }).then((cached) => cached || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      const network = fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => cached || Response.error());
      return cached || network;
    }),
  );
});
