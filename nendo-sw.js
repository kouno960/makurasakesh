// ねんどこねりライナー：ネットが無くても開けるようにする係（サービスワーカー）
// 本体（nendo.html）は、つながっていれば毎回新しいのを取りに行き、つながらないときだけしまっておいたものを使う
// three.js・書体などの部品は、一度取ったらしまっておいたものを使う（版の決まったファイルなので変わらない）
const CACHE = 'nendo-v1';
const CORE = ['nendo.html', 'nendo.webmanifest', 'nendo-icon-192.png', 'nendo-icon-512.png', 'nendo-icon-maskable-512.png', 'nendo-apple-touch-icon.png'];
const PARTS = /^https:\/\/(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('nendo-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
async function put(req, res) { if (res && (res.ok || res.type === 'opaque')) { const c = await caches.open(CACHE); await c.put(req, res.clone()); } return res; }
async function pageFirst(req) { // 本体：新しいのを取りに行く（4秒待って来なければ、しまっておいたもの）
  const cached = caches.match('nendo.html');
  const net = fetch(req).then((res) => (res.ok ? put('nendo.html', res) : res));
  try { return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]); }
  catch { return (await cached) || net; }
}
async function partFirst(req) { // 部品：しまっておいたものがあればそれ
  const hit = await caches.match(req); if (hit) return hit;
  return put(req, await fetch(req));
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && /\/nendo\.html$/.test(url.pathname)) return e.respondWith(pageFirst(req));
  if (PARTS.test(req.url)) return e.respondWith(partFirst(req));
  if (url.origin === location.origin && CORE.some((f) => url.pathname.endsWith('/' + f))) return e.respondWith(partFirst(req));
});
// 開いた直後に読み込んだ部品（サービスワーカーが働きだす前に読んだ分）も、ページから教えてもらってしまう
self.addEventListener('message', (e) => {
  const urls = (e.data && e.data.cacheUrls) || [];
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.filter((u) => PARTS.test(u)).map(async (u) => {
    if (await c.match(u)) return;
    try { const res = await fetch(u, { mode: /fonts\.googleapis|jsdelivr|gstatic/.test(u) ? 'cors' : 'no-cors' }); if (res.ok) await c.put(u, res); }
    catch { try { const r2 = await fetch(u, { mode: 'no-cors' }); await c.put(u, r2); } catch {} }
  }))));
});
