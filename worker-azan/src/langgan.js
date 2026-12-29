/*
 * Durable Object "Langgan" (satu objek, SQLite): pelanggan notifikasi azan dan penghantaran pada waktu solat.
 *
 * Data yang disimpan bagi setiap pelanggan: endpoint tolakan pelayar (rahsia, tidak boleh diteka), kunci awam dan rahsia auth
 * untuk menyulitkan muatan, kod zon JAKIM dan waktu solat yang dipilih. Tiada nama, e-mel, IP atau akaun.
 *
 * Laluan dalaman (dipanggil oleh app.js melalui stub):
 *  GET  /kunci                         -> { awam }   kunci awam VAPID (dijana sekali dan disimpan di sini, tidak dalam repo)
 *  POST /langgan { id, endpoint, p256dh, auth, zon, solat }  -> { ok }
 *  POST /batal   { id }                -> { ok }
 *  POST /uji     { id }                -> { ok, status }   hantar satu notifikasi ujian
 *  POST /tik                           -> { kerja }        dipanggil setiap minit oleh cron
 * Penghantaran dipecah kepada kelompok kecil (alarm) kerana pelan percuma Cloudflare hanya membenarkan 50 subpermintaan setiap panggilan.
 */
import { hantarTolak, janaKunciVapid } from './webpush.js';
import { SOLAT, SEMUA_SOLAT, ZON_RE, bulanMY, kunciBulan, bersihBulan, tiapDalamMinit, muatanAzan, namaBulan } from './waktu.js';

const nowSec = () => Math.floor(Date.now() / 1000);
export const KELOMPOK = 30;          // pelanggan setiap panggilan (had 50 subpermintaan, selebihnya untuk ambilan data)
export const BAJET_AMBIL = 6;        // ambilan data waktu solat setiap panggilan tik
const SIMPAN_LANGGAN_HARI = 120;     // pelanggan yang tidak disegarkan lebih lama dibuang (perkhidmatan tolak pun menamatkannya)
const GAGAL_MAKS = 5;                // padam selepas 5 kegagalan berturut-turut
const SEGAR_DATA_SAAT = 7 * 86400;
const ULANG_TIADA_SAAT = 6 * 3600;   // fail bulan depan yang tiada dicuba semula selepas 6 jam
const ULANG_KINI_SAAT = 30 * 60;     // fail bulan ini yang tiada dicuba semula selepas 30 minit (azan zon itu sedang terhenti)
const JAM_MAKLUM = [8, 22];          // makluman "data tiada" hanya antara 8 pagi dan 10 malam waktu Malaysia
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
const MAX_LANGGAN = 50000;
// Had pendaftaran baharu sejam secara keseluruhan: langganan palsu dalam jumlah besar akan menghimpit penghantaran kepada pengguna sebenar
export const BARU_SEJAM = 1000;

export class Langgan {
  constructor(state, env, deps = {}) {
    this.state = state; this.env = env; this.sql = state.storage.sql;
    this.fetchFn = deps.fetch || ((...a) => fetch(...a));
    this.sibuk = false;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS langgan (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, zon TEXT NOT NULL,
        solat INTEGER NOT NULL, dibuat INTEGER NOT NULL, disegarkan INTEGER NOT NULL, gagal INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS langgan_zon ON langgan (zon);
      CREATE TABLE IF NOT EXISTS kerja (id INTEGER PRIMARY KEY AUTOINCREMENT, zon TEXT NOT NULL, bit INTEGER NOT NULL, k TEXT NOT NULL, nama TEXT NOT NULL,
        t INTEGER NOT NULL, kursor TEXT NOT NULL DEFAULT '', tamat INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS dihantar (kunci TEXT PRIMARY KEY, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS waktu (kunci TEXT PRIMARY KEY, json TEXT NOT NULL, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tetapan (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    `);
  }

  all(q, ...b) { return this.sql.exec(q, ...b).toArray(); }
  one(q, ...b) { return this.all(q, ...b)[0] || null; }
  run(q, ...b) { this.sql.exec(q, ...b); }
  tetapan(k) { const r = this.one('SELECT v FROM tetapan WHERE k = ?', k); return r ? r.v : null; }
  simpanTetapan(k, v) { this.run('INSERT INTO tetapan (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)); }

  async vapid() {
    if (this._vapid) return this._vapid;
    const s = this.tetapan('vapid');
    if (s) return (this._vapid = JSON.parse(s));
    const k = await janaKunciVapid();
    this.simpanTetapan('vapid', JSON.stringify(k));
    return (this._vapid = k);
  }

  async fetch(req) {
    const url = new URL(req.url), p = url.pathname;
    try {
      if (p === '/kunci' && req.method === 'GET') return json({ awam: (await this.vapid()).awam });
      if (req.method !== 'POST') return json({ error: 'Kaedah tidak dibenarkan.' }, 405);
      const b = await req.json().catch(() => ({}));
      if (p === '/langgan') return this.langgan(b);
      if (p === '/batal') { this.run('DELETE FROM langgan WHERE id = ?', String(b.id || '')); return json({ ok: true }); }
      if (p === '/uji') return await this.uji(b);
      if (p === '/tik') return json(await this.tik());
      return json({ error: 'Tidak dijumpai' }, 404);
    } catch (e) {
      console.log('langgan ralat', e && e.stack || e);
      return json({ error: 'Ralat pelayan.' }, 500);
    }
  }

  /* ---------- Pelanggan ---------- */
  langgan(b) {
    const t = nowSec();
    if (!/^[0-9a-f]{64}$/.test(b.id || '') || !ZON_RE.test(b.zon || '') || !Number.isInteger(b.solat) || b.solat < 1 || b.solat > SEMUA_SOLAT)
      return json({ error: 'Data tidak sah.' }, 400);
    const ada = this.one('SELECT id FROM langgan WHERE id = ?', b.id);
    if (!ada) {
      if (this.one('SELECT COUNT(*) AS n FROM langgan').n >= MAX_LANGGAN) return json({ error: 'Perkhidmatan penuh buat masa ini.' }, 503);
      const kj = `baru${Math.floor(t / 3600)}`, n = +this.tetapan(kj) || 0;
      if (n >= BARU_SEJAM) return json({ error: 'Terlalu banyak pendaftaran baharu. Cuba lagi sebentar.' }, 503);
      this.simpanTetapan(kj, n + 1);
    }
    this.run(`INSERT INTO langgan (id, endpoint, p256dh, auth, zon, solat, dibuat, disegarkan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, zon = excluded.zon, solat = excluded.solat, disegarkan = excluded.disegarkan, gagal = 0`,
      b.id, b.endpoint, b.p256dh, b.auth, b.zon, b.solat, t, t);
    return json({ ok: true });
  }

  async uji(b) {
    const s = this.one('SELECT id, endpoint, p256dh, auth FROM langgan WHERE id = ?', String(b.id || ''));
    if (!s) return json({ error: 'Langganan tidak dijumpai. Hidupkan notifikasi semula.' }, 404);
    const r = await hantarTolak(s, JSON.stringify({ t: 'Notifikasi azan aktif', b: 'Anda akan menerima notifikasi apabila masuk waktu solat, walaupun Ar-Rushd ditutup.', g: 'azan-uji', u: './#solat' }),
      await this.vapid(), { ttl: 120, topik: 'azan-uji', fetchFn: this.fetchFn }).catch(() => ({ status: 0, ok: false }));
    if (r.tamat) this.run('DELETE FROM langgan WHERE id = ?', s.id);
    return json({ ok: r.ok, status: r.status }, r.ok ? 200 : 502);
  }

  /* ---------- Data waktu solat ---------- */
  async data(zon, tahun, bulan, bajet, ulang = ULANG_TIADA_SAAT) {
    const kunci = kunciBulan(zon, tahun, bulan), t = nowSec();
    const r = this.one('SELECT json, t FROM waktu WHERE kunci = ?', kunci);
    const lama = !r || (r.json ? t - r.t > SEGAR_DATA_SAAT : t - r.t > ulang);
    if (lama && bajet.ambil > 0) {
      bajet.ambil--;
      try {
        const res = await this.fetchFn(`${(this.env.SITE_URL || 'https://siswacap.my').replace(/\/$/, '')}/data/solat/${kunci.replace('|', '-')}.json`, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
        const bersih = res.ok ? bersihBulan(await res.json(), tahun, bulan) : null;
        this.run('INSERT INTO waktu (kunci, json, t) VALUES (?, ?, ?) ON CONFLICT(kunci) DO UPDATE SET json = excluded.json, t = excluded.t', kunci, bersih ? JSON.stringify(bersih) : '', t);
        if (bersih) return bersih;
      } catch (e) { console.log('data solat', kunci, String(e && e.message || e).slice(0, 100)); }
    }
    if (r && r.json) { try { return JSON.parse(r.json); } catch {} }
    return null;
  }

  async daerah(zon, bajet) {
    const t = nowSec();
    let r = this.one('SELECT json, t FROM waktu WHERE kunci = ?', 'zon');
    if ((!r || t - r.t > 30 * 86400) && bajet.ambil > 0) {
      bajet.ambil--;
      try {
        const res = await this.fetchFn(`${(this.env.SITE_URL || 'https://siswacap.my').replace(/\/$/, '')}/data/solat/zones.json`, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
        const z = res.ok ? await res.json() : null;
        if (Array.isArray(z) && z.length > 20) {
          const peta = Object.fromEntries(z.filter(x => x && ZON_RE.test(x.jakimCode)).map(x => [x.jakimCode, String(x.daerah || '').slice(0, 120)]));
          this.run('INSERT INTO waktu (kunci, json, t) VALUES (?, ?, ?) ON CONFLICT(kunci) DO UPDATE SET json = excluded.json, t = excluded.t', 'zon', JSON.stringify(peta), t);
          r = { json: JSON.stringify(peta) };
        }
      } catch {}
    }
    try { return (JSON.parse(r && r.json || '{}'))[zon] || ''; } catch { return ''; }
  }

  /* ---------- Tik setiap minit: cari waktu solat yang masuk dan beratur kerja ---------- */
  async tik(sekarang = Date.now()) {
    if (this.sibuk) return { kerja: -1 };
    this.sibuk = true;
    try {
      const bajet = { ambil: BAJET_AMBIL, sub: 0 };
      await this.beratur(sekarang, bajet);
      await this.kemas(sekarang);
      const dihantar = await this.hantarKelompok(sekarang, bajet);
      const lagi = this.one('SELECT COUNT(*) AS n FROM kerja').n;
      if (lagi) await this.state.storage.setAlarm(Date.now() + 1200);
      return { kerja: lagi, dihantar };
    } finally { this.sibuk = false; }
  }

  async alarm() {
    if (this.sibuk) { await this.state.storage.setAlarm(Date.now() + 1200); return; }
    this.sibuk = true;
    try {
      await this.hantarKelompok(Date.now(), { ambil: 0, sub: 0 });
      if (this.one('SELECT COUNT(*) AS n FROM kerja').n) await this.state.storage.setAlarm(Date.now() + 1200);
    } finally { this.sibuk = false; }
  }

  async beratur(sekarang, bajet) {
    const cur = Math.floor(sekarang / 60000), terakhir = +this.tetapan('minit') || 0;
    const dari = terakhir ? Math.max(terakhir + 1, cur - 4) : cur;   // kejar sehingga 5 minit jika tik terlewat
    const zon = this.all('SELECT zon, SUM(1) AS n FROM langgan GROUP BY zon');
    for (let m = dari; m <= cur; m++) {
      const mula = m * 60, { tahun, bulan } = bulanMY(mula);
      for (const { zon: z } of zon) {
        const d = await this.data(z, tahun, bulan, bajet, ULANG_KINI_SAAT);
        if (!d && m === cur) this.maklumTiada(z, tahun, bulan, mula);
        for (const s of tiapDalamMinit(d, mula)) {
          const kunci = `${z}|${s.k}|${s.t}`;
          if (this.one('SELECT 1 AS x FROM dihantar WHERE kunci = ?', kunci)) continue;
          this.run('INSERT INTO dihantar (kunci, t) VALUES (?, ?)', kunci, nowSec());
          if (!this.one('SELECT 1 AS x FROM langgan WHERE zon = ? AND (solat & ?) != 0 LIMIT 1', z, s.bit)) continue;
          this.run('INSERT INTO kerja (zon, bit, k, nama, t, tamat) VALUES (?, ?, ?, ?, ?, ?)', z, s.bit, s.k, s.nama, s.t, s.t + 15 * 60);
        }
        // Awal bulan depan: sediakan data lebih awal supaya pertukaran bulan tidak terlepas
        if (m === cur && new Date((mula + 8 * 3600) * 1000).getUTCDate() >= 26) { const n = bulanMY(mula + 10 * 86400); await this.data(z, n.tahun, n.bulan, bajet); }
      }
    }
    if (cur !== terakhir) this.simpanTetapan('minit', cur);
  }

  /** Laman mengesahkan tiada fail bulan ini bagi zon itu (bukan gangguan rangkaian): maklumkan pelanggan sekali sebulan, supaya azan tidak senyap tanpa sebab. */
  maklumTiada(zon, tahun, bulan, mula) {
    const jam = new Date((mula + 8 * 3600) * 1000).getUTCHours(), kunci = `${zon}|tiada|${tahun}-${bulan}`;
    if (jam < JAM_MAKLUM[0] || jam >= JAM_MAKLUM[1]) return;
    const r = this.one('SELECT json FROM waktu WHERE kunci = ?', kunciBulan(zon, tahun, bulan));
    if (!r || r.json || this.one('SELECT 1 AS x FROM dihantar WHERE kunci = ?', kunci)) return;
    this.run('INSERT INTO dihantar (kunci, t) VALUES (?, ?)', kunci, mula + 31 * 86400);   // kekal sehingga bulan itu tamat (lihat kemas)
    this.run('INSERT INTO kerja (zon, bit, k, nama, t, tamat) VALUES (?, ?, ?, ?, ?, ?)', zon, SEMUA_SOLAT, 'tiada', namaBulan(tahun, bulan), mula, mula + 6 * 3600);
  }

  /** Penyelenggaraan harian: buang rekod lama */
  async kemas(sekarang) {
    const t = Math.floor(sekarang / 1000);
    if (t - (+this.tetapan('kemas') || 0) < 20 * 3600) return;
    this.simpanTetapan('kemas', t);
    this.run('DELETE FROM dihantar WHERE t < ?', t - 3 * 86400);
    this.run('DELETE FROM waktu WHERE kunci != ? AND t < ?', 'zon', t - 45 * 86400);
    this.run('DELETE FROM langgan WHERE disegarkan < ?', t - SIMPAN_LANGGAN_HARI * 86400);
    this.run('DELETE FROM kerja WHERE tamat < ?', t);
    this.run("DELETE FROM tetapan WHERE k LIKE 'baru%' AND k != ?", `baru${Math.floor(t / 3600)}`);
  }

  /** Hantar satu kelompok untuk kerja tertua. Pulangkan bilangan yang dihantar. */
  async hantarKelompok(sekarang, bajet) {
    const t = Math.floor(sekarang / 1000);
    this.run('DELETE FROM kerja WHERE tamat < ?', t);
    const kerja = this.one("SELECT * FROM kerja ORDER BY k = 'tiada', id LIMIT 1");   // azan sentiasa didahulukan daripada makluman
    if (!kerja) return 0;
    const baris = this.all('SELECT id, endpoint, p256dh, auth, gagal FROM langgan WHERE zon = ? AND (solat & ?) != 0 AND id > ? ORDER BY id LIMIT ?', kerja.zon, kerja.bit, kerja.kursor, KELOMPOK);
    if (!baris.length) { this.run('DELETE FROM kerja WHERE id = ?', kerja.id); return 0; }
    this.run('UPDATE kerja SET kursor = ? WHERE id = ?', baris[baris.length - 1].id, kerja.id);
    if (baris.length < KELOMPOK) this.run('DELETE FROM kerja WHERE id = ?', kerja.id);
    const vapid = await this.vapid();
    const muatan = JSON.stringify(muatanAzan({ k: kerja.k, nama: kerja.nama, t: kerja.t }, await this.daerah(kerja.zon, bajet)));
    let ok = 0;
    const hantar = async s => {
      let r;
      try { r = await hantarTolak(s, muatan, vapid, { ttl: Math.max(60, kerja.tamat - t), topik: `azan-${kerja.k}`, fetchFn: this.fetchFn }); } catch { r = { status: 0, ok: false, tamat: false }; }
      if (r.ok) { ok++; if (s.gagal) this.run('UPDATE langgan SET gagal = 0 WHERE id = ?', s.id); }
      else if (r.tamat || s.gagal + 1 >= GAGAL_MAKS) this.run('DELETE FROM langgan WHERE id = ?', s.id);
      else this.run('UPDATE langgan SET gagal = gagal + 1 WHERE id = ?', s.id);
    };
    for (let i = 0; i < baris.length; i += 10) await Promise.all(baris.slice(i, i + 10).map(hantar));
    return ok;
  }
}
