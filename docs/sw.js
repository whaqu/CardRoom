// 항상 최신 버전을 먼저 받고, 오프라인이면 저장본 사용 (튜토리얼·족보는 오프라인 가능)
const CACHE = 'cardroom-v16';
const FILES = ['./', 'style.css', 'config.js', 'app.js', 'tutorial.js', 'manifest.json', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/music/')) return; // 음악은 용량이 커서 저장하지 않고, 부분 요청도 브라우저에 맡김
  const key = u.pathname;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return r; }).catch(() => caches.match(key).then(r => r || Response.error())));
});
