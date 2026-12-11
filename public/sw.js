/* زيتونة — Service Worker: يشغّل المنصة بدون إنترنت */
const V = 'zy-v3';
const SHELL = ['/', '/manifest.json', '/icons/icon-192.png?v=3', '/icons/icon-512.png?v=3',
  '/icons/logo-mark.png?v=3', '/icons/logo.png?v=3', '/icons/apple-touch-icon.png?v=3'];
const CDN = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});

const put = (req, res) => { if (res && (res.ok || res.type === 'opaque')) caches.open(V).then(c => c.put(req, res.clone())).catch(() => {}); return res; };

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === location.origin;
  if (!same && !CDN.includes(u.hostname)) return;          // Firebase / Supabase / غيرها: مباشرة من الشبكة
  if (same && /^\/(api|__)\//.test(u.pathname)) return;

  // صفحات التطبيق: الشبكة أولاً (آخر نسخة)، ولو فشلت أو بطؤت نرجع للمحفوظ
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const net = await Promise.race([fetch(r), new Promise((_, rej) => setTimeout(rej, 4000))]);
        if (net && net.ok) { caches.open(V).then(c => c.put('/', net.clone())).catch(() => {}); }
        return net;
      } catch {
        return (await caches.match('/')) || (await caches.match('/index.html')) ||
          new Response('<meta charset="utf-8"><body dir="rtl" style="font-family:sans-serif;padding:30px;background:#141a0a;color:#f3df8a"><h2>أنت غير متصل</h2><p>افتح التطبيق مرة واحدة وأنت متصل ليُحفظ للعمل بدون إنترنت.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // باقي الملفات: من المحفوظ فوراً وتتحدّث في الخلفية
  e.respondWith((async () => {
    const hit = await caches.match(r);
    const net = fetch(r).then(res => put(r, res)).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || Response.error();
  })());
});
