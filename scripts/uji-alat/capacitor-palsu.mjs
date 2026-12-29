/* Capacitor palsu untuk ujian app asli: LocalNotifications, Filesystem dan Share meniru kelakuan sumber plugin
   (local-notifications 8.3.1, filesystem 8.1.7, share 8.0.4). Jejak setiap panggilan berada dalam window.__app. */
export async function appAsli(page, pilihan = {}) {
  await page.addInitScript(p => {
    const A = window.__app = { tepat: true, izin: 'granted', storan: true, kongsi: 'ok', potong: '', plugin: true, platform: 'android', ...p,
      fail: {}, dikongsi: [], tetapan: 0, mintaIzin: 0, saluran: [], jadual: {}, turun: 0, cetak: 0 };
    // Keadaan kebenaran kekal merentas muat semula halaman, seperti tetapan telefon
    const ingat = JSON.parse(sessionStorage.getItem('__app') || 'null'); if (ingat) Object.assign(A, ingat);
    A.simpan = () => sessionStorage.setItem('__app', JSON.stringify({ tepat: A.tepat, izin: A.izin, tetapan: A.tetapan, mintaIzin: A.mintaIzin, jadual: A.jadual }));
    // WebView Android: tiada navigator.share, pautan muat turun blob dan print() tidak berbuat apa-apa
    for (const k of ['share', 'canShare']) Object.defineProperty(navigator, k, { value: undefined, configurable: true });
    const klik = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) { A.turun++; return; } return klik.call(this); };
    window.print = () => { A.cetak++; };
    const and = A.platform === 'android', b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    // doSchedule: skrin tetapan dibuka jika mana-mana notifikasi mahu penggera tepat (nilai lalai) dan kebenarannya tiada
    const LocalNotifications = {
      checkPermissions: async () => ({ display: A.izin }),
      requestPermissions: async () => { A.mintaIzin++; if (A.izin === 'prompt') A.izin = 'granted'; A.simpan(); return { display: A.izin }; },
      getPending: async () => ({ notifications: Object.values(A.jadual).map(n => ({ id: n.id })) }),
      cancel: async o => { o.notifications.forEach(n => delete A.jadual[n.id]); A.simpan(); },
      createChannel: async c => { A.saluran.push(c.id); },
      checkExactNotificationSetting: async () => { if (!and) throw new Error('not implemented'); return { exact_alarm: A.tepat ? 'granted' : 'denied' }; },
      changeExactNotificationSetting: async () => { A.tetapan++; if (A.pengguna === 'benarkan') A.tepat = true; A.simpan(); return { exact_alarm: A.tepat ? 'granted' : 'denied' }; },
      schedule: async o => {
        if (and && A.izin !== 'granted') { A.mintaIzin++; A.simpan(); throw new Error('Notifications not enabled'); }
        if (and && !A.tepat && o.notifications.some(n => n.isExactNotification !== false)) A.tetapan++;
        o.notifications.forEach(n => { if (n.schedule) A.jadual[n.id] = { id: n.id, title: n.title, at: new Date(n.schedule.at).getTime(), tepat: n.isExactNotification !== false && A.tepat }; });
        A.simpan(); return { notifications: o.notifications.map(n => ({ id: n.id })) };
      }
    };
    const kunci = o => `${o.directory}/${o.path}`;
    const tulis = (o, sambung) => {
      if (o.directory === 'DOCUMENTS' && !A.storan) throw new Error('Unable to do file operation, user denied permission request.');
      if (A.potong === 'semua') throw new Error('ENOSPC');
      const k = kunci(o), d = A.potong === o.directory ? b(o.data).slice(1) : b(o.data), lama = sambung ? A.fail[k] : new Uint8Array();
      const baru = new Uint8Array(lama.length + d.length); baru.set(lama); baru.set(d, lama.length); A.fail[k] = baru;
      return { uri: 'file:///data/user/0/com.arrushd.app/' + k };
    };
    const Filesystem = {
      checkPermissions: async () => ({ publicStorage: A.storan ? 'granted' : 'prompt' }),
      requestPermissions: async () => { throw new Error('Kebenaran storan tidak patut diminta'); },
      writeFile: async o => { if (!o.recursive) throw new Error('Missing parent directories'); return tulis(o); },
      appendFile: async o => tulis(o, true),
      stat: async o => { const f = A.fail[kunci(o)]; if (!f) throw new Error('File does not exist'); return { size: f.length }; },
      deleteFile: async o => { delete A.fail[kunci(o)]; }
    };
    const Share = { share: async o => {
      if (!(o.files || []).length || !o.files.every(f => f.startsWith('file:'))) throw new Error('only file urls are supported');
      A.dikongsi.push(o);
      if (A.kongsi === 'batal') throw new Error('Share canceled');
      if (A.kongsi === 'ralat') throw new Error("Can't share while sharing is in progress");
      return { activityType: 'com.google.android.apps.docs' };
    } };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => A.platform, Plugins: { LocalNotifications, ...(A.plugin ? { Filesystem, Share } : {}) } };
  }, pilihan);
}
export const jejak = page => page.evaluate(() => { const A = window.__app; return { ...A, fail: Object.fromEntries(Object.entries(A.fail).map(([k, v]) => [k, v.length])), jadual: Object.values(A.jadual) }; });
/** Kandungan fail pertama yang laluannya sepadan */
export const isiFail = async (page, re) => {
  const r = await page.evaluate(([s]) => { const A = window.__app, k = Object.keys(A.fail).find(x => new RegExp(s).test(x)); return k ? [k, [...A.fail[k]]] : null; }, [re.source]);
  if (!r) throw new Error(`Tiada fail sepadan ${re}: ${await page.evaluate(() => Object.keys(window.__app.fail).join(', ') || 'kosong')}`);
  return { laluan: r[0], data: Buffer.from(r[1]) };
};
