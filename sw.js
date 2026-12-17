const CACHE_PREFIX = 'tolender:' + self.registration.scope + ':';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const APP_URL = new URL(self.registration.scope);
const INDEX_URL = new URL('index.html', APP_URL);
const FIREBASE_SDK_URL = 'https://www.gstatic.com/firebasejs/10.12.2/';

self.addEventListener('install', (event) => {
  // 初回表示はまだこの Service Worker の管理外なので、ここで HTML を保存する。
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(new Request(INDEX_URL.href, { cache: 'reload' }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isIndex = url.origin === INDEX_URL.origin && url.pathname === INDEX_URL.pathname;
  const isAppNavigation = request.mode === 'navigate' &&
    url.origin === APP_URL.origin && url.pathname === APP_URL.pathname;
  if (isIndex || isAppNavigation) {
    // クエリやディレクトリ URL に関係なく、同じ HTML を使う。
    event.respondWith(networkFirst(request));
  } else if (url.href.startsWith(FIREBASE_SDK_URL) ||
    url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirst(request) {
  let response;
  try {
    response = await fetch(request);
  } catch (err) {
    const cached = await readCache(INDEX_URL.href);
    if (cached) return cached;
    throw err;
  }
  if (response.ok) {
    await saveCache(INDEX_URL.href, response);
    return response;
  }
  return await readCache(INDEX_URL.href) || response;
}

async function cacheFirst(request) {
  const cached = await readCache(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') await saveCache(request, response);
  return response;
}

async function readCache(key) {
  try {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(key);
  } catch (err) {
    console.warn('キャッシュの読み込みに失敗しました', err);
  }
}

async function saveCache(key, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, response.clone());
  } catch (err) {
    console.warn('キャッシュの保存に失敗しました', err);
  }
}
