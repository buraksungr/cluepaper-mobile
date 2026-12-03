const CACHE = 'paper-reel-studio-v1';
const APP_SHELL = ['/'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch('/');
    await cache.put('/', response.clone());
    const html = await response.text();
    const localAssets = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)]
      .map((match) => match[1])
      .filter((path) => !path.startsWith('//'));
    const assets = [...new Set([...APP_SHELL, ...localAssets])];
    await cache.addAll(assets);
    const extraAssets = new Set();
    await Promise.all(localAssets.filter((path) => path.endsWith('.css')).map(async (path) => {
      const css = await (await fetch(path)).text();
      for (const match of css.matchAll(/url\((\/assets\/[^)]+)\)/g)) extraAssets.add(match[1]);
    }));
    await Promise.all(localAssets.filter((path) => path.endsWith('.js')).map(async (path) => {
      const js = await (await fetch(path)).text();
      for (const match of js.matchAll(/import\((?:`|\")?\.\/([^`\"]+?)(?:`|\")?\)/g)) extraAssets.add(`/assets/${match[1]}`);
    }));
    if (extraAssets.size) await cache.addAll([...extraAssets]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Never intercept AI providers, API keys, accounts or other cross-origin traffic.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy));
          return response;
        })
        .catch(() => caches.match('/')),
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
