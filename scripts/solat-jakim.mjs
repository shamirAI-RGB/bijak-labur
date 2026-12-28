/* Sumber kedua waktu solat: portal e-Solat JAKIM (www.e-solat.gov.my), iaitu sumber rasmi data yang dibawa oleh api.waktusolat.app.
   Digunakan oleh scripts/fetch-solat.mjs hanya bagi zon dan bulan yang tiada di api.waktusolat.app dan belum ada dalam data/solat.
   Disahkan pada 29 Disember 2026: 26 fail zon-bulan yang sudah ada dalam data/solat (6,448 nilai) sama tepat hingga ke minit. */
const ALAMAT = 'https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=duration&zone=';
const BULAN_BM = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
const BULAN_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];   // bentuk api.waktusolat.app
const WAKTU = ['imsak', 'fajr', 'syuruk', 'dhuha', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const SUMBER_JAKIM = 'e-solat.gov.my';
const dua = n => String(n).padStart(2, '0');

/** Tukar jawapan e-Solat kepada bentuk fail data/solat (saat Unix). Sebarang keraguan = ralat; tiada nilai yang diteka. */
export function tukarJakim(j, zon, y, m) {
  const salah = t => { throw new Error(`e-Solat ${zon} ${y}-${dua(m)}: ${t}`); };
  const had = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (!j || j.status !== 'OK!' || !Array.isArray(j.prayerTime)) salah('jawapan tidak sah');
  if (j.zone !== zon) salah(`zon dalam jawapan ialah ${String(j.zone).slice(0, 10)}`);
  if (j.prayerTime.length !== had) salah(`${j.prayerTime.length} hari, sepatutnya ${had}`);
  const prayers = j.prayerTime.map((p, i) => {
    const t = String(p.date).match(/^(\d\d)-([A-Za-z]+)-(\d{4})$/);
    if (!t || +t[1] !== i + 1 || t[2] !== BULAN_BM[m - 1] || +t[3] !== y) salah(`tarikh hari ke-${i + 1} ialah ${String(p.date).slice(0, 20)}`);
    if (!/^14\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|30)$/.test(p.hijri || '')) salah(`tarikh Hijri hari ke-${i + 1} tidak sah`);
    const baris = { day: i + 1, hijri: p.hijri };
    let lepas = 0;
    for (const k of WAKTU) {
      if (!/^([01]\d|2[0-3]):[0-5]\d:00$/.test(p[k] || '')) salah(`${k} hari ke-${i + 1} tidak sah`);
      baris[k] = Date.parse(`${y}-${dua(m)}-${dua(i + 1)}T${p[k]}+08:00`) / 1000;
      if (baris[k] <= lepas) salah(`${k} hari ke-${i + 1} tidak selepas waktu sebelumnya`);
      lepas = baris[k];
    }
    return baris;
  });
  return { zone: zon, year: y, month: BULAN_EN[m - 1], month_number: m, last_updated: null, sumber: SUMBER_JAKIM, prayers };
}

/** Satu permintaan setiap zon-bulan. Julat merentas tahun ditolak oleh e-Solat (500), jadi bulan diminta satu persatu. */
export async function ambilJakim(zon, y, m, fetchFn = fetch) {
  const akhir = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const r = await fetchFn(ALAMAT + zon, {
    method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 (compatible; solat-data)' }, signal: AbortSignal.timeout(30000),
    body: new URLSearchParams({ datestart: `${y}-${dua(m)}-01`, dateend: `${y}-${dua(m)}-${akhir}` })
  });
  if (!r.ok) throw new Error(`e-Solat ${zon} ${y}-${dua(m)}: HTTP ${r.status}`);
  return tukarJakim(await r.json(), zon, y, m);
}
