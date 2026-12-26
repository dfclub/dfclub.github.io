/* 站点离线缓存：首屏之外，重复打开直接读本地缓存，后台再更新 */
const CACHE = 'dfclub-v1';
const PAGES = ['./', './index.html', './facts.html', './log.html'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(PAGES.map(function (url) {
        return fetch(url, { cache: 'reload' }).then(function (res) {
          if (res && res.ok) return cache.put(url, res.clone());
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith(handle(req));
});

function handle(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (cached) {
      const network = fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(function () { return null; });

      if (cached) {
        // 先给缓存（秒开），后台悄悄拉新的那份留给下次
        network.catch(function () {});
        return cached;
      }
      return network.then(function (res) {
        if (res) return res;
        // 断网且没有缓存：首页兜底
        return cache.match('./index.html').then(function (fb) {
          return fb || new Response('当前网络不可用，且本地还没有缓存。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      });
    });
  });
}
