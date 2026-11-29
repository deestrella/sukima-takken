// オフラインで動かすための保存係。中身を変えたら VERSION を上げる
const VERSION = 'tk-v32';
const FILES = [
  './', 'index.html', 'assets/style.css', 'assets/figs.js', 'assets/app.js', 'assets/shiba.webp', 'assets/shiba-think.webp',
  'assets/shiba-genba.webp', 'assets/shiba-yorokobi.webp',
  'data/topics.json', 'data/terms.json', 'data/questions.json', 'data/numbers.json', 'data/mc.json', 'manifest.webmanifest',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 保存してあるものをすぐ返し、裏で新しいものに入れ替える
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
