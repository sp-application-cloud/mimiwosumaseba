/**
 * Service Worker：一度開けば、電波がなくても起動できるようにする。
 * - ページ（HTML）：ネット優先。つながらないときは保存しておいたものを使う（更新がすぐ反映される）
 * - JS・画像など：保存したものを優先（ファイル名にハッシュが入っているので古くならない）
 * CACHE の名前は scripts/build-pwa.js がビルドごとに書き換える。
 */
const CACHE = 'kikiwake-dev';
/** 音声・画像・JS の一覧。scripts/build-pwa.js が書き込む。オフラインでも全問遊べるよう、最初にまとめて保存する */
const FILES = [];
const BASE = new URL('./', self.location).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await cache.addAll([BASE, BASE + 'manifest.webmanifest', BASE + 'icons/icon-192.png']);
        // 数が多いので8つずつ。1つ失敗しても、ほかは保存する（失敗した分は、使うときに読み直す）
        const rest = FILES.slice();
        const worker = async () => { while (rest.length) await cache.add(BASE + rest.shift()).catch(() => {}); };
        await Promise.all(Array.from({ length: 8 }, worker));
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kikiwake-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(BASE, response.clone());
    return response;
  } catch {
    return (await cache.match(BASE)) || (await cache.match(request)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  event.respondWith(request.mode === 'navigate' ? networkFirst(request) : cacheFirst(request));
});
