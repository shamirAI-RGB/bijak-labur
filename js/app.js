/* Ar-Rushd: teras app (navigasi, tema, pemasangan, notifikasi, utiliti) */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('bl_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bl_' + k, JSON.stringify(v)); } catch {} }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/* Dalam app asli (Capacitor) atau pelayar biasa */
const Native = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor : null;
const plugin = name => Native && Native.Plugins ? Native.Plugins[name] : null;
if (Native) document.documentElement.classList.add('native');

let toastTimer;
function toast(msg, ms = 2600) {
  $$('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), ms);
}

const scriptCache = {};
function loadScript(src) {
  if (!scriptCache[src]) scriptCache[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = res; s.onerror = () => { delete scriptCache[src]; rej(new Error('Gagal memuat ' + src)); };
    document.head.appendChild(s);
  });
  return scriptCache[src];
}

/* Notifikasi: plugin asli dalam app, Notification API dalam pelayar */
const Notify = {
  async request() {
    const LN = plugin('LocalNotifications');
    if (LN) { const r = await LN.requestPermissions(); return r.display === 'granted'; }
    if (!('Notification' in window)) { toast('Pelayar ini tidak menyokong notifikasi. Di iPhone, pasang ke Home Screen dahulu.', 4000); return false; }
    const p = await Notification.requestPermission();
    if (p !== 'granted') toast('Kebenaran notifikasi ditolak.');
    return p === 'granted';
  },
  granted() {
    if (plugin('LocalNotifications')) return true;
    return 'Notification' in window && Notification.permission === 'granted';
  },
  show(title, body, tag) {
    const LN = plugin('LocalNotifications');
    // Notifikasi serta-merta tidak memerlukan penggera tepat (nilai lalai plugin membuka tetapan "Penggera & peringatan" pada Android 14+)
    if (LN) { LN.schedule({ notifications: [{ id: Math.floor(Math.random() * 1e9), title, body, isExactNotification: false }] }).catch(() => toast(title)); return; }
    if (!this.granted()) { toast(`${title}. ${body}`, 5000); return; }
    // tag yang sama dengan notifikasi tolakan (azan-fajr dan lain-lain) menggantikannya, jadi tiada dua notifikasi bagi satu waktu
    const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', ...(tag ? { tag } : {}) };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, opts));
    else { try { new Notification(title, opts); } catch { toast(`${title}. ${body}`, 5000); } }
  }
};

/* Simpan fail (gambar, PDF, kalendar, CSV): satu laluan untuk semua eksport.
   Pelayar: helaian kongsi jika disokong, jika tidak muat turun biasa.
   App: WebView Android tidak menyokong navigator.share dan tidak memuat turun pautan blob, jadi fail ditulis dengan plugin
   Filesystem dan dibuka dalam helaian kongsi sistem (plugin Share). Android 11 dan ke atas turut menyimpan salinan dalam
   Documents/Ar-Rushd, yang tidak memerlukan kebenaran storan. Mesej "Disimpan" hanya selepas saiz fail disahkan. */
const Simpan = {
  /** o.judul: tajuk helaian kongsi; o.msg, o.ms: toast selepas muat turun dalam pelayar; o.kongsi = false: terus muat turun;
      o.kongsiSahaja: tiada muat turun jika helaian kongsi gagal;
      o.asli: arahan tambahan selepas fail disimpan dalam app. Dalam app, pulangkan true hanya jika fail disimpan atau dikongsi. */
  async fail(blob, nama, o = {}) {
    if (Native) return this.asli(blob, nama, o);
    const file = o.kongsi !== false && navigator.canShare ? new File([blob], nama, { type: blob.type.split(';')[0] }) : null;
    if (file && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: o.judul || 'Ar-Rushd' }); return true; }
      catch (e) { if (e.name === 'AbortError' || o.kongsiSahaja) return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    if (o.msg) toast(o.msg, o.ms);
    return true;
  },
  async asli(blob, nama, o) {
    const F = plugin('Filesystem'), S = plugin('Share');
    // Studio Skrin Kunci ialah dialog penuh skrin yang menutup toast pada body, jadi toast dipindahkan ke dalamnya
    const papar = (m, ms) => { toast(m, ms); const d = $$('dialog[open]').pop(); if (d) d.appendChild($('.toast')); };
    const gagal = () => { papar('Fail tidak dapat disimpan atau dikongsi. Cuba lagi, atau buka siswacap.my dalam pelayar.', 6000); return false; };
    if (!F || !S) return gagal();
    // Nama ASCII tanpa ruang: jenis fail dalam helaian kongsi Android dikenal pasti daripada sambungan dalam URI
    const [, asas, akhir = ''] = nama.match(/^(.*?)(\.[a-z0-9]{1,8})?$/is);
    const bersih = asas.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^\w()-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'fail', ext = akhir.toLowerCase();
    // Ditulis berperingkat (nota boleh mencapai 24 MB); saiz bahagian ialah gandaan 3 supaya setiap base64 lengkap
    const tulis = async (directory, path) => {
      const n = 786432; let uri = '';
      for (let i = 0; i === 0 || i < blob.size; i += n) {
        const data = await new Promise((ya, tak) => { const r = new FileReader(); r.onload = () => ya(r.result.split(',')[1] || ''); r.onerror = () => tak(r.error); r.readAsDataURL(blob.slice(i, i + n)); });
        if (i) await F.appendFile({ path, directory, data }); else uri = (await F.writeFile({ path, directory, data, recursive: true })).uri;
      }
      if (Number((await F.stat({ path, directory })).size) !== blob.size) throw new Error('fail tidak lengkap');
      return uri;
    };
    let uri = '', disimpan = '';
    try { uri = await tulis('CACHE', `eksport/${bersih}${ext}`); } catch {}
    if (Native.getPlatform() === 'android') {
      // Nama bermasa supaya fail lama pengguna tidak ditimpa
      const d = new Date(), p = x => String(x).padStart(2, '0');
      const path = `Ar-Rushd/${bersih}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${ext}`;
      let mula = false;
      try {
        // Android 10 dan ke bawah memerlukan kebenaran storan yang app ini tidak minta: helaian kongsi sahaja
        if ((await F.checkPermissions()).publicStorage === 'granted') { mula = true; await tulis('DOCUMENTS', path); disimpan = `Documents/${path}`; }
      } catch { if (mula) F.deleteFile({ path, directory: 'DOCUMENTS' }).catch(() => {}); }
    }
    let kongsi = !!uri, batal = false;
    if (uri) try { await S.share({ title: o.judul || 'Ar-Rushd', files: [uri], dialogTitle: 'Simpan atau kongsi' }); }
    catch (e) { kongsi = false; batal = /cancell?ed/i.test((e && e.message) || ''); }
    if (disimpan) { papar(`Disimpan dalam telefon: ${disimpan}.${o.asli ? ' ' + o.asli : ''}`, 7000); return true; }
    return kongsi || (batal ? false : gagal());
  },
  /** PDF satu halaman A4 (melintang, atau menegak jika potret) yang membungkus gambar JPEG (DCTDecode) */
  pdf(bytes, iw, ih, tajuk, potret = false) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0;
    const put = p => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
    const [PW, PH] = potret ? [595, 842] : [842, 595], sc = Math.min(PW / iw, PH / ih), dw = iw * sc, dh = ih * sc;
    const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${((PW - dw) / 2).toFixed(2)} ${((PH - dh) / 2).toFixed(2)} cm /Im0 Do Q`;
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
    obj(4, () => { put(`<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); put(bytes); put('\nendstream'); });
    obj(5, () => put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(6, () => put(`<< /Title (${tajuk}) /Producer (Ar-Rushd) >>`));
    const xref = len;
    put(`xref\n0 7\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
};

/* Tema */
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  // Rupa sinema: Auto memaparkan tema gelap (lihat css/sinema.css)
  return t ? t === 'dark' : true;
};
function paintThemeIcon() {
  // Suis Hitam/Putih di bar atas: aria-checked = gelap
  const tb = $('#themeBtn');
  tb.setAttribute('aria-checked', String(isDark()));
  tb.setAttribute('aria-label', isDark() ? 'Tema gelap (tekan untuk putih)' : 'Tema putih (tekan untuk gelap)');
  const SB = plugin('StatusBar');
  if (SB) SB.setStyle({ style: isDark() ? 'DARK' : 'LIGHT' }).catch(() => {});
}
(function theme() {
  const saved = store.get('theme', null);
  if (saved) document.documentElement.dataset.theme = saved;
  paintThemeIcon();
  $('#themeBtn').addEventListener('click', () => {
    document.documentElement.dataset.theme = isDark() ? 'light' : 'dark';
    store.set('theme', document.documentElement.dataset.theme);
    paintThemeIcon();
    document.dispatchEvent(new CustomEvent('themechange'));
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!document.documentElement.dataset.theme) { paintThemeIcon(); document.dispatchEvent(new CustomEvent('themechange')); }
  });
})();

/* Navigasi berasaskan hash */
const VIEWS = ['utama', 'pasaran', 'solat', 'ibadah', 'alat', 'jadual', 'emel', 'nota', 'komuniti', 'premium', 'soalan', 'demo'];
// Halaman tanpa ikon sendiri dalam bar bawah menyalakan ikon induknya, supaya pengguna tahu di mana mereka berada
const INDUK = { jadual: 'alat', emel: 'alat', nota: 'alat', komuniti: 'alat', demo: 'pasaran', premium: 'tanya' };
let currentView = null, currentHash = null;
function route() {
  // Hash boleh mempunyai sub-laluan, cth. #ibadah/quran/36
  const v = (location.hash || '#utama').slice(1).split('/')[0];
  // Pautan lama: #uitm kini Jadual (semua universiti); halaman yang sudah dibuang (cth. #belajar) dibawa ke Utama
  const name = VIEWS.includes(v) ? v : v === 'uitm' ? 'jadual' : 'utama';
  // Tanya AI Fiqh ialah sub-halaman Ibadah tetapi mempunyai ikon sendiri dalam navigasi
  const nav = /^#ibadah\/fiqh\/tanya/.test(location.hash) ? 'tanya' : name;
  if (location.hash === currentHash && name === currentView) return;
  const tukarHalaman = name !== currentView && currentView !== null;
  currentView = name; currentHash = location.hash;
  const pasang = () => {
    document.documentElement.dataset.view = name;
    // Hanya satu halaman dipaparkan: yang lain disembunyikan (kelas dan atribut hidden)
    $$('.view').forEach(el => { const on = el.id === 'view-' + name; el.classList.toggle('active', on); el.hidden = !on; });
    // Tutup menu terbuka (Alat, bahasa, menu titik tiga) apabila halaman bertukar
    $$('details.nav-more[open]').forEach(d => { d.open = false; });
    $$('#bahasaPop:not([hidden]), #mainMenu:not([hidden])').forEach(m => { m.hidden = true; });
    $$('#bahasaBtn[aria-expanded="true"], #menuBtn[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    $$('[data-nav]').forEach(a => { const on = a.dataset.nav === nav || (!!a.closest('.tabbar') && a.dataset.nav === INDUK[nav]); a.classList.toggle('active', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    // Terus ke atas tanpa tatal lancar (html { scroll-behavior: smooth } melambatkan dan boleh terhenti di tengah semasa peralihan)
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.dispatchEvent(new CustomEvent('viewchange', { detail: name }));
  };
  // Peralihan halus antara halaman (css/sinema.css) jika pelayar menyokong View Transitions
  // Navigasi pantas melangkau peralihan yang sedang berjalan ("Transition was skipped"): janji yang ditolak itu dijangka, bukan ralat
  if (tukarHalaman && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Hentikan tatal lancar yang masih berjalan pada halaman lama; jika tidak, ia menyambung selepas halaman baharu dipasang
    window.scrollTo({ top: window.scrollY, left: window.scrollX, behavior: 'instant' });
    const vt = document.startViewTransition(pasang);
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(p => p && p.catch(() => {}));
  } else pasang();
}
window.addEventListener('hashchange', route);
// Pautan langkau: fokus ke kandungan tanpa menukar hash (hash digunakan untuk navigasi)
document.addEventListener('click', e => { const a = e.target.closest('.skip-link'); if (a) { e.preventDefault(); $('#main').focus(); } });
window.addEventListener('DOMContentLoaded', route);
window.addEventListener('scroll', () => $('.topbar').classList.toggle('scrolled', scrollY > 4), { passive: true });

/* Butang kembali Android: kembali ke Utama dahulu sebelum keluar */
const AppPlugin = plugin('App');
if (AppPlugin) AppPlugin.addListener('backButton', () => {
  // Tetingkap yang terbuka ditutup dahulu
  const dlg = $$('dialog[open]').pop(); if (dlg) { dlg.close(); return; }
  const tutup = $('html.md-buka .md-tutup') || $('.wa-fab.open .wa-btn');
  if (tutup) { tutup.click(); return; }
  if ($('#mainMenu:not([hidden])')) { Menu.close(); return; }
  if (window.ProTools && ProTools.back()) return;
  const bahagian = location.hash.slice(1).split('/');
  if (bahagian[1] === 'quran' && bahagian.length > 3) bahagian.length = 3;
  if (bahagian.length > 1) location.hash = '#' + bahagian.slice(0, -1).join('/');
  else if (currentView && currentView !== 'utama') location.hash = '#utama'; else AppPlugin.exitApp();
});

/* Ucapan & tarikh pada halaman utama */
function greet() {
  // Teks dikira dalam js/boot.js; tukar hanya jika berbeza supaya tajuk tidak dilukis semula tanpa sebab
  const el = $('#greet'), t = greetText();
  if (el.textContent !== t) el.textContent = t;
}
greet(); setInterval(greet, 60000);

/* Kad pasang (pelayar sahaja) */
let deferredPrompt = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone || Native;
if (!standalone && !store.get('installHidden', false)) {
  $('#installCard').classList.remove('hidden');
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) $('#installHow').textContent = 'Tekan butang Kongsi di Safari, kemudian Add to Home Screen.';
  else if (/android/i.test(navigator.userAgent)) $('#installHow').textContent = 'Tekan menu ⋮ di Chrome, kemudian Install app.';
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredPrompt = e;
  $('#installBtn').classList.remove('hidden');
});
$('#installBtn').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null; $('#installCard').classList.add('hidden');
});
// Digunakan oleh halaman lain (cth. Jadual) untuk menawarkan pemasangan ke skrin utama
window.installApp = async () => {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const r = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return r.outcome === 'accepted';
};
$('#installClose').addEventListener('click', () => { $('#installCard').classList.add('hidden'); store.set('installHidden', true); });

if ('serviceWorker' in navigator && location.protocol === 'https:' && !Native) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
