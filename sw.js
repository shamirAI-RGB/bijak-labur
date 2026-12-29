/* Service worker: simpan app shell untuk kegunaan luar talian */
const CACHE = 'bijak-labur-v156';
const SHELL = ['./', 'index.html', 'css/style.css', 'css/langit.css', 'css/ibadah.css', 'css/fiqh.css', 'css/suara.css', 'css/jadual.css', 'css/nota.css', 'css/akaun.css', 'js/ibadah-data.js', 'js/ibadah.js', 'js/fiqh-data.js', 'js/fiqh-soalan.js', 'js/fiqh-bank.js', 'js/fiqh-apa.js', 'js/fiqh.js', 'js/quran-src.js', 'fonts/Geist-Variable.woff2', 'fonts/AmiriQuran-Arabic.woff2', 'js/boot.js', 'js/bingkai.js', 'js/app.js', 'js/suara.js', 'js/kripto-senarai.js', 'js/market.js', 'js/azan-push.js', 'js/hijri-data.js', 'js/hijri.js', 'js/solat.js', 'js/vendor/firebase-app-compat.js', 'js/vendor/firebase-auth-compat.js', 'js/akaun.js', 'js/premium.js', 'js/pro.js', 'js/pro-invest.js', 'js/pro-study.js', 'js/pro-syariah.js', 'js/universiti.js', 'js/jadual-poster.js', 'js/jadual.js', 'js/skrin-kunci.js', 'css/skrin-kunci.css', 'js/nota.js', 'css/alat.css', 'cara.html', 'terma-guna.html', 'bayaran-balik.html', 'penafian-ai.html', 'js/komuniti.js', 'css/komuniti.css', 'js/iklan.js', 'js/pemilik.js', 'css/buku.css', 'css/iklan.css', 'js/vendor/lightweight-charts.js', 'css/menu.css', 'js/menu.js', 'css/hubungi.css', 'js/hubungi.js', 'js/bukupesanan.js', 'css/alat-syariah.css', 'js/vendor/adhan.min.js', 'css/rupa.css', 'css/takwim.css', 'js/takwim.js', 'fonts/Newsreader-Variable.woff2', 'fonts/Newsreader-Italic.woff2', 'fonts/SchibstedGrotesk-Variable.woff2', 'fonts/Fraunces-Variable.woff2', 'audio/azan.mp3', 'css/sinema.css', 'js/sinema.js', 'css/masa-depan.css', 'js/masa-depan.js', 'css/pameran.css', 'js/pameran.js', 'js/pusat-denyut.js', 'pusat.html', 'css/pusat.css', 'js/pusat.js', 'css/suis.css', 'css/baiki-rupa.css', 'css/haram.css', 'js/haram.js', 'js/demo.js', 'css/demo.css', 'css/servis.css', 'servis.html', 'js/bahasa.js', 'icons/favicon.svg', 'data/bahasa/en.json', 'data/bahasa/ar.json', 'images/jelajah/pasaran.svg', 'images/jelajah/solat.svg', 'images/jelajah/belajar.svg', 'images/jelajah/semak.svg', 'images/jelajah/fiqh.svg', 'images/jelajah/ibadah.svg', 'images/jelajah/jadual.svg',
  'manifest.webmanifest', 'images/ar-rushd-datar-cerah.svg', 'images/ar-rushd-datar-gelap.svg', 'images/langit/bulan.webp', 'images/langit/topeng.webp', 'images/langit/topeng-t.webp', 'images/langit/night.webp', 'images/langit/night-t.webp', 'images/langit/dawn.webp', 'images/langit/dawn-t.webp', 'images/langit/morning.webp', 'images/langit/morning-t.webp', 'images/langit/day.webp', 'images/langit/day-t.webp', 'images/langit/afternoon.webp', 'images/langit/afternoon-t.webp', 'images/langit/dusk.webp', 'images/langit/dusk-t.webp', 'js/peta-gaya.js', 'css/peta-gaya.css', 'css/maplibre-gl.css', 'data/peta/gaya-terang.json', 'data/peta/gaya-gelap.json', 'data/peta/gaya-satelit.json', 'privacy.html', 'terma.html', 'terma-app.html', 'tentang.html', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'azan-pref').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Sambungan telefon yang "ada" tetapi tersekat tidak menggagalkan fetch, jadi laman kosong walaupun semuanya tersimpan.
   Selepas 4 saat tanpa jawapan, salinan tersimpan digunakan (jika ada); rangkaian diteruskan di latar untuk mengemas kini simpanan.
   Selepas satu kelewatan, fail lain dalam 30 saat berikutnya menunggu 0.8 saat sahaja supaya lewatnya tidak bertimbun. */
const HAD_BIASA = 4000, HAD_LEMBAP = 800, tunggu = ms => new Promise(ok => setTimeout(ok, ms));
let lembap = 0;
function rangkaianDahulu(e, req, url) {
  const simpanan = () => caches.match(e.request, { ignoreSearch: true });
  const had = Date.now() - lembap < 30000 ? HAD_LEMBAP : HAD_BIASA;
  let sampai = false, simpan;
  const net = fetch(req).then(r => {
    sampai = true;
    // Simpan respons yang berjaya sahaja, tanpa rentetan pertanyaan (cth. ?bill= daripada ToyyibPay tidak tersimpan dalam cache)
    if (r.ok) { const copy = r.clone(); simpan = caches.open(CACHE).then(c => c.put(url.origin + url.pathname, copy)).catch(() => {}); }
    return r;
  });
  const lewat = tunggu(had).then(() => sampai ? null : simpanan()).then(r => {
    if (!r || sampai) return net;
    lembap = Date.now();
    return r;
  });
  // Pekerja kekal hidup sehingga salinan baharu disimpan, paling lama seminit
  e.waitUntil(Promise.race([net.then(() => simpan, () => {}), tunggu(60000)]));
  const utama = e.request.mode === 'navigate' && url.pathname === new URL('./', location).pathname;
  return Promise.race([net, lewat]).catch(() => simpanan().then(r => r || (utama ? caches.match('index.html') : Response.error())));
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Rangkaian dahulu supaya kemas kini cepat sampai, cache jika luar talian
    // Sentiasa sahkan dengan pelayan (304 jika sama) supaya kemas kini sampai serta-merta,
    // bukan selepas cache HTTP GitHub Pages (10 minit) tamat
    const req = e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' });
    e.respondWith(rangkaianDahulu(e, req, url));
  } else if (url.hostname === 's3.amazonaws.com' && url.pathname.startsWith('/elevation-tiles-prod/')) {
    // Jubin ketinggian tidak berubah: cache dahulu
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    })));
  } else if (url.hostname === 'tiles.openfreemap.org') {
    // Peta vektor: rangkaian dahulu (TileJSON menunjuk ke versi jubin terkini), cache jika luar talian
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || Response.error())));
  } else if (/^(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|api\.alquran\.cloud|api\.quran\.com|tile\.openstreetmap\.org|([a-z0-9-]+\.)?basemaps\.cartocdn\.com|server\.arcgisonline\.com)$/.test(url.hostname)) {
    // Jubin peta yang pernah dilihat kekal tersedia luar talian
    // Simpan respons yang berjaya sahaja, supaya ralat sementara (cth. 500) tidak tersimpan selama-lamanya
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    })));
  }
});
/* Notifikasi azan di latar belakang (Web Push): muatan disulitkan oleh azan.siswacap.my dan hanya dibuka di sini.
   Setiap tolakan mesti memaparkan notifikasi (userVisibleOnly), jadi sentiasa dipaparkan walaupun muatan rosak. */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  const t = typeof d.t === 'string' && d.t ? d.t.slice(0, 80) : 'Waktu solat';
  const b = typeof d.b === 'string' && d.b ? d.b.slice(0, 200) : 'Telah masuk waktu solat.';
  const g = typeof d.g === 'string' && /^azan(-[a-z]{2,10})?$/.test(d.g) ? d.g : 'azan';
  // tag yang sama dengan notifikasi laman (js/app.js Notify.show) supaya satu waktu hanya satu notifikasi
  e.waitUntil(self.registration.showNotification(t, { body: b, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: g, lang: 'ms', vibrate: [200, 100, 200], data: { u: './#solat' } }));
});
// Pelayar menukar langganan: daftar semula dengan pilihan terakhir (disimpan oleh js/azan-push.js)
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    const r = await (await caches.open('azan-pref')).match('azan-pref.json');
    if (!r) return;
    const p = await r.json();
    if (p.api !== 'https://azan.siswacap.my') return;   // hanya pelayan azan Ar-Rushd
    const kunci = e.oldSubscription && e.oldSubscription.options && e.oldSubscription.options.applicationServerKey;
    const sub = e.newSubscription || (kunci ? await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunci }) : null);
    if (!sub) return;
    const j = sub.toJSON();
    await fetch(p.api + '/langgan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: j.endpoint, keys: j.keys, zon: p.zon, solat: p.solat }) });
  })().catch(() => {}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // Hanya laluan dalam asal yang sama (muatan datang daripada pelayan kami, tetapi jangan percaya sepenuhnya)
  const u = e.notification.data && typeof e.notification.data.u === 'string' && /^\.\/(#[\w/-]*)?$/.test(e.notification.data.u) ? e.notification.data.u : './';
  // Ketik notifikasi azan: laman dibuka dan memainkan suara azan (web push tidak boleh membawa bunyi sendiri)
  const tg = e.notification.tag || '';
  const k = /^azan(-(fajr|dhuhr|asr|maghrib|isha))?$/.test(tg) ? (tg.slice(5) || 'uji') : '';
  const url = k ? './?azan=' + k + '#solat' : u;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => {
    if (!cs.length) return self.clients.openWindow(url);
    return cs[0].focus().then(c => { if (!c) return c; if (k) { c.postMessage({ azan: k }); return c.navigate && c.navigate(u); } return c.navigate ? c.navigate(u) : c; });
  }));
});
