/* 입금관리 PWA 서비스워커
   - 항상 최신 버전을 받아오도록: install에서 skipWaiting, activate에서 clients.claim
   - HTML/화면 요청은 네트워크 우선(no-store). 네트워크 실패 시에만 캐시로 대체(오프라인용)
   - 외부 도메인(script.google.com 등) 요청은 가로채지 않음
*/
var CACHE = 'imgapp-v1';
var ROOT = new URL('./', self.location.href).href;

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) {
          if (k !== CACHE) return caches.delete(k);
        }));
      })
    ])
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  // 다른 도메인(구글 Apps Script API 등)은 그대로 통과시킨다.
  if (url.origin !== self.location.origin) return;

  var isNavigate = req.mode === 'navigate';
  var p = url.pathname;
  var isHtml = /\.html?$/i.test(p) || p.charAt(p.length - 1) === '/' || /\/zigizzang2$/.test(p);
  if (!isNavigate && !isHtml) return;

  // 네트워크 우선(캐시 무시). navigations 요청은 Request 재구성이 막히는 경우가 있어 URL로 대체한다.
  var net;
  try {
    net = fetch(req, { cache: 'no-store' });
  } catch (err) {
    net = fetch(url.href, { cache: 'no-store', credentials: 'same-origin', redirect: 'follow' });
  }

  e.respondWith(
    Promise.resolve(net).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        return caches.open(CACHE)
          .then(function (c) { return c.put(req.url, copy); })
          .catch(function () {})
          .then(function () { return res; });
      }
      return res;
    }).catch(function () {
      return caches.match(req.url).then(function (hit) {
        return hit || caches.match(ROOT);
      }).then(function (fallback) {
        if (fallback) return fallback;
        return new Response(
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<body style="font-family:sans-serif;padding:24px;text-align:center">' +
          '<h2>오프라인 상태입니다</h2><p>인터넷에 연결한 뒤 다시 열어 주세요.</p></body>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      });
    })
  );
});
