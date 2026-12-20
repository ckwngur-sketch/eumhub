// 이음허브 서비스 워커: 한 번 열면 인터넷 없이도 열린다
const CACHE = 'eumhub-v11';
const FILES = [
  './', './index.html', './staff.html', './provider.html', './report.html', './refer.html', './manifest.webmanifest', './manifest-staff.webmanifest',
  './css/app.css', './css/staff.css',
  './js/store.js', './js/engine.js', './js/art.js', './js/resident.js', './js/staff.js', './js/provider.js', './js/report.js', './js/refer.js', './js/gchat.js',
  './fonts/Pretendard-Regular.subset.woff2', './fonts/Pretendard-SemiBold.subset.woff2',
  './fonts/Pretendard-Bold.subset.woff2', './fonts/Pretendard-Medium.subset.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/staff-192.png', './icons/staff-512.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 네트워크 먼저(새 판 반영), 안 되면 저장본
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { c.navigate(url).catch(() => { }); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
