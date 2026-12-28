/*
 * Waktu solat JAKIM untuk notifikasi azan di latar belakang.
 * Data ialah fail awam yang sama digunakan oleh laman: https://siswacap.my/data/solat/<ZON>-<TAHUN>-<BULAN>.json
 * (dikemas kini setiap bulan oleh .github/workflows/solat-data.yml). Masa ialah saat Unix mutlak, jadi tiada kiraan zon waktu.
 */
export const SOLAT = [
  { k: 'fajr', bit: 1, nama: 'Subuh' },
  { k: 'dhuhr', bit: 2, nama: 'Zohor' },
  { k: 'asr', bit: 4, nama: 'Asar' },
  { k: 'maghrib', bit: 8, nama: 'Maghrib' },
  { k: 'isha', bit: 16, nama: 'Isyak' }
];
export const SEMUA_SOLAT = 31;
export const ZON_RE = /^(JHR|KDH|KTN|MLK|NGS|PHG|PRK|PLS|PNG|SBH|SGR|SWK|TRG|WLY)\d{2}$/;
const MY = 8 * 3600;

/** { tahun, bulan } mengikut waktu Malaysia bagi saat Unix t */
export function bulanMY(t) { const d = new Date((t + MY) * 1000); return { tahun: d.getUTCFullYear(), bulan: d.getUTCMonth() + 1 }; }
export const kunciBulan = (zon, tahun, bulan) => `${zon}|${tahun}-${String(bulan).padStart(2, '0')}`;

/** Masa gaya Malaysia: 5:53 pg / 1:06 ptg / 7:20 mlm (sama seperti fmtT dalam js/solat.js) */
export function masaMY(t) {
  const d = new Date((t + MY) * 1000), h24 = d.getUTCHours(), m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${h24 % 12 || 12}:${m} ${h24 < 12 ? 'pg' : h24 < 19 ? 'ptg' : 'mlm'}`;
}

/**
 * Ambil dan bersihkan data satu bulan. Pulangkan { prayers: [{ fajr, dhuhr, asr, maghrib, isha }] } atau null jika tidak sah.
 * Setiap masa mesti berada dalam bulan yang diminta (had sehari di kiri dan kanan), supaya fail yang salah tidak menghantar notifikasi pada masa yang salah.
 */
export function bersihBulan(j, tahun, bulan) {
  if (!j || !Array.isArray(j.prayers) || j.prayers.length < 28 || j.prayers.length > 31) return null;
  const mula = Date.UTC(tahun, bulan - 1, 1, -8) / 1000 - 86400, akhir = Date.UTC(tahun, bulan, 1, -8) / 1000 + 86400;
  const sah = v => Number.isInteger(v) && v >= mula && v < akhir;
  const prayers = [];
  for (const p of j.prayers) {
    const r = {};
    for (const { k } of SOLAT) { if (sah(p && p[k])) r[k] = p[k]; }
    prayers.push(r);
  }
  // Fail yang masanya kebanyakannya di luar bulan ini ialah fail yang salah: jangan gunakan
  return prayers.filter(r => Object.keys(r).length === SOLAT.length).length >= 25 ? { prayers } : null;
}

/** Waktu solat dalam [mula, mula + 60) saat: [{ k, bit, nama, t }] */
export function tiapDalamMinit(data, mula) {
  const out = [];
  if (!data) return out;
  for (const p of data.prayers) for (const s of SOLAT) { const t = p[s.k]; if (t >= mula && t < mula + 60) out.push({ ...s, t }); }
  return out;
}

const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const namaBulan = (tahun, bulan) => `${BULAN[bulan - 1]} ${tahun}`;

export function muatanAzan(s, daerah) {
  const d = String(daerah || '').split(',')[0].trim();
  // Data JAKIM bulan ini tiada: beritahu pengguna, jangan senyap dan jangan hantar waktu anggaran
  if (s.k === 'tiada') return { t: 'Notifikasi azan terhenti seketika', b: `Data waktu solat JAKIM ${s.nama}${d ? ' bagi ' + d.slice(0, 40) : ''} belum kami terima. Semak waktu di e-solat.gov.my. Notifikasi bersambung sendiri apabila data tiba.`, g: 'azan-tiada', u: './#solat' };
  return { t: `Waktu ${s.nama}`, b: `Telah masuk waktu ${s.nama} (${masaMY(s.t)})${d ? ' · ' + d : ''}`, g: `azan-${s.k}`, u: './#solat' };
}

/** Hos perkhidmatan tolak yang dibenarkan. Pelayan ini hanya menghantar POST ke hos ini (elak SSRF). */
const HOS_TOLAK = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];
export function endpointSah(v) {
  const s = String(v || '');
  if (s.length < 20 || s.length > 600) return false;
  let u; try { u = new URL(s); } catch { return false; }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && u.hash === '' && HOS_TOLAK.some(re => re.test(u.hostname));
}
