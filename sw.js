/* OAS · Service Worker — app shell instan (stale-while-revalidate), pustaka CDN cache-first,
   permintaan ke Google Apps Script TIDAK pernah di-cache (selalu jaringan). */
const VERSI = 'oas-v1.0.0';
const RUNTIME = 'oas-runtime-v1';
const SHELL = [
  './', './index.html', './manifest.json', './css/style.css?v=1.0.0',
  './js/config.js?v=1.0.0', './js/core.js?v=1.0.0', './js/charts.js?v=1.0.0', './js/app.js?v=1.0.0',
  './js/pages/dashboard.js?v=1.0.0', './js/pages/scan.js?v=1.0.0', './js/pages/kartu.js?v=1.0.0', './js/pages/siswa.js?v=1.0.0',
  './js/pages/kelas.js?v=1.0.0', './js/pages/izin.js?v=1.0.0', './js/pages/rekap.js?v=1.0.0', './js/pages/peringkat.js?v=1.0.0',
  './js/pages/crm.js?v=1.0.0', './js/pages/pengguna.js?v=1.0.0', './js/pages/pengaturan.js?v=1.0.0', './js/pages/bantuan.js?v=1.0.0',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg'
];
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|cdn\.sheetjs\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(SHELL)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSI && k !== RUNTIME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Backend GAS & data Google: selalu langsung ke jaringan
  if (/(^|\.)script\.google(usercontent)?\.com$/.test(url.hostname) || url.hostname.endsWith('googleusercontent.com')) return;
  // Pustaka CDN (URL berversi) & font: cache-first
  if (CDN.test(req.url)) {
    e.respondWith(caches.open(RUNTIME).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // Navigasi: tampilkan shell dari cache seketika, perbarui di latar
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) caches.open(VERSI).then((c) => c.put('./index.html', res.clone())); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // config.js: jaringan dulu (agar perubahan GAS_URL langsung berlaku), cadangan dari cache
  if (url.pathname.endsWith('/js/config.js')) {
    e.respondWith(fetch(req).then((res) => { if (res.ok) caches.open(VERSI).then((c) => c.put(req, res.clone())); return res; }).catch(() => caches.match(req)));
    return;
  }
  // Aset lokal: stale-while-revalidate
  e.respondWith(caches.open(VERSI).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
