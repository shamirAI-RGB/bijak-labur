/* SiswaCap: notifikasi azan di latar belakang (Web Push) untuk pengguna laman web dan PWA.
   Pelayan azan.siswacap.my (worker-azan) menghantar notifikasi apabila masuk waktu solat JAKIM walaupun SiswaCap ditutup:
   Android dan desktop (Chrome, Edge, Firefox) di mana-mana pelayar, dan iPhone (iOS 16.4+) apabila SiswaCap dipasang ke Skrin Utama.
   App asli (Capacitor) menggunakan notifikasi berjadual (LocalNotifications dalam solat.js), jadi modul ini tidak aktif di sana.
   Hanya zon JAKIM Malaysia disokong; bandar luar negara kekal dengan notifikasi semasa laman dibuka.
   Data yang dihantar ke pelayan: endpoint dan kunci tolakan pelayar, kod zon dan waktu solat yang dipilih. Tiada akaun, nama atau lokasi. */
(function () {
  const API = (store.get('azan_api', '') || 'https://azan.siswacap.my').replace(/\/$/, '');
  const ZON_RE = /^(JHR|KDH|KTN|MLK|NGS|PHG|PRK|PLS|PNG|SBH|SGR|SWK|TRG|WLY)\d{2}$/;
  const BIT = { fajr: 1, dhuhr: 2, asr: 4, maghrib: 8, isha: 16 };
  const SEGAR_MS = 7 * 86400e3;       // daftar semula setiap 7 hari supaya pelayan tahu langganan masih hidup
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const dipasang = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const asli = () => !!(typeof plugin === 'function' && plugin('LocalNotifications'));
  const sokong = () => !asli() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  let keadaan = 'mati';               // mati | aktif | perlu-pasang | zon | tidak-disokong | ditolak | ralat
  let tunda = null, sedangSync = false, lagi = null;
  const beritahu = () => document.dispatchEvent(new CustomEvent('azanpush', { detail: keadaan }));
  const tetap = k => { if (keadaan !== k) { keadaan = k; beritahu(); } };

  const unb64u = s => { const p = String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4); return Uint8Array.from(atob(p), c => c.charCodeAt(0)); };
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sama = (a, b) => a && b && a.byteLength === b.byteLength && new Uint8Array(a).every((v, i) => v === new Uint8Array(b)[i]);

  async function kunciPelayan(segar) {
    const c = store.get('azan_kunci', null);
    if (c && !segar) return unb64u(c);
    const r = await fetch(`${API}/kunci`, { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('kunci');
    const k = (await r.json()).awam;
    if (!/^[A-Za-z0-9_-]{87}$/.test(k)) throw new Error('kunci tidak sah');
    store.set('azan_kunci', k);
    return unb64u(k);
  }
  async function pos(path, badan) {
    const r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(badan) });
    if (!r.ok) { const e = new Error('azan ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  // Pilihan disimpan dalam cache supaya service worker boleh mendaftar semula jika pelayar menukar langganan (pushsubscriptionchange)
  const simpanPilihan = p => { try { caches.open('azan-pref').then(c => c.put('azan-pref.json', new Response(JSON.stringify({ api: API, zon: p.zon, solat: p.solat })))); } catch {} };

  async function langgan(zon, solat) {
    const reg = await navigator.serviceWorker.ready;
    let kunci = await kunciPelayan(false), sub = await reg.pushManager.getSubscription();
    // Pelayan menjana kunci VAPID baharu (cth. storan dipadam): langganan lama tidak lagi sah
    const k0 = sub && sub.options && sub.options.applicationServerKey;
    if (k0 && !sama(k0, kunci)) {
      const s2 = await kunciPelayan(true);
      if (!sama(k0, s2)) { await sub.unsubscribe(); sub = null; }
      kunci = s2;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunci });
    const j = sub.toJSON();
    const isi = { endpoint: j.endpoint, keys: j.keys, zon, solat };
    const tanda = `${j.endpoint}|${zon}|${solat}`, ada = store.get('azan_daftar', null);
    if (!ada || ada.tanda !== tanda || Date.now() - ada.t > SEGAR_MS) { await pos('/langgan', isi); store.set('azan_daftar', { tanda, t: Date.now() }); }
    simpanPilihan({ zon, solat });
    return sub;
  }
  async function batalKan() {
    store.set('azan_daftar', null);
    try {
      const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
      if (!sub) return;
      try { await pos('/batal', { endpoint: sub.endpoint }); } catch {}
      await sub.unsubscribe();
    } catch {}
  }

  /* p = { on: peringatan hidup, zon: kod zon, mati: [kunci waktu yang dimatikan] } */
  async function lakukan(p) {
    if (!sokong()) { tetap('tidak-disokong'); return; }
    const solat = Object.keys(BIT).reduce((m, k) => (p.mati || []).includes(k) ? m : m | BIT[k], 0);
    if (!p.on || !solat) { await batalKan(); tetap('mati'); return; }
    if (!ZON_RE.test(p.zon || '')) { await batalKan(); tetap('zon'); return; }
    if (iOS && !dipasang()) { tetap('perlu-pasang'); return; }
    if (Notification.permission !== 'granted') { tetap('ditolak'); return; }
    try { await langgan(p.zon, solat); tetap('aktif'); }
    catch (e) {
      // Kunci pelayan mungkin berubah: cuba sekali lagi dengan kunci baharu
      if (!lakukan.cubaLagi) { lakukan.cubaLagi = true; try { store.set('azan_kunci', null); await langgan(p.zon, solat); tetap('aktif'); return; } catch {} finally { lakukan.cubaLagi = false; } }
      tetap('ralat');
    }
  }
  /** Segerakkan langganan dengan tetapan semasa. Dipanggil oleh solat.js; ditunda supaya beberapa perubahan berturut-turut menjadi satu panggilan. */
  function sync(p) {
    clearTimeout(tunda);
    tunda = setTimeout(async () => {
      if (sedangSync) { lagi = p; return; }
      sedangSync = true;
      try { await lakukan(p); } finally { sedangSync = false; }
      if (lagi) { const x = lagi; lagi = null; sync(x); }
    }, 500);
  }
  async function uji() {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (!sub) throw new Error('tiada langganan');
    return pos('/uji', { endpoint: sub.endpoint });
  }

  window.AzanPush = { sokong, sync, uji, status: () => keadaan, perluPasang: () => iOS && !dipasang(), aktif: () => keadaan === 'aktif' };
})();
