/* Ar-Rushd: ujian hujung ke hujung kumpulan "Ibadah & Hidup".
   Waktu Solat (dan Takwim), Ibadah (Al-Quran, tasbih, kalendar, tukar tarikh, zakat, doa, Asmaul Husna, galeri, panduan,
   mod uzur, profil, tetapan), serta Fiqh dan Tanya AI (APA 7).
   Masa pelayar ditetapkan (Sabtu, 10 Oktober 2026, 3:00 ptg waktu Malaysia) supaya kiraan detik dan tarikh Hijri tetap.
   Jalankan: NODE_PATH=$(npm root -g) node scripts/uji-alat/jalan.mjs islam   (UJI_UKUR=1 untuk masa setiap langkah) */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, panggilanAI, logMasuk, TANYA } from './harness.mjs';
import { appAsli, jejak, isiFail } from './capacitor-palsu.mjs';
import { verify } from '../../worker-fiqh/src/app.js';
import { DOC } from '../../worker-fiqh/src/rujukan.js';
import { bankSoalan } from '../../worker-fiqh/src/soalan.js';

const K = 'Ibadah & Hidup';
const SEKARANG = '2026-10-10T15:00:00+08:00';

/* ---------- Pembantu masa (waktu Malaysia, UTC+8) ---------- */
// Awal bulan mengikut data JAKIM (sama seperti api.waktusolat.app), ditulis di sini supaya bebas daripada js/hijri-data.js
const AWAL = [['1448-04', '2026-09-13'], ['1448-05', '2026-10-12'], ['1448-06', '2026-11-11'], ['1448-07', '2026-12-11'], ['1448-08', '2027-01-10'], ['1448-09', '2027-02-08'], ['1448-10', '2027-03-10']]
  .map(([h, g]) => [...h.split('-').map(Number), Date.parse(g + 'T00:00:00Z')]);
const hFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'numeric', year: 'numeric' });
const hijriOf = (y, m, d) => {
  const n = Date.UTC(y, m - 1, d), i = AWAL.findLastIndex(a => a[2] <= n);
  if (i >= 0 && i < AWAL.length - 1) { const [hy, hm, g] = AWAL[i], hd = (n - g) / 864e5 + 1; return { y: hy, m: hm, d: hd, iso: `${hy}-${String(hm).padStart(2, '0')}-${String(hd).padStart(2, '0')}` }; }
  const p = Object.fromEntries(hFmt.formatToParts(new Date(Date.UTC(y, m - 1, d, 4))).filter(x => x.type !== 'literal').map(x => [x.type, parseInt(x.value, 10)]));
  return { y: p.year, m: p.month, d: p.day, iso: `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}` };
};
const HIJRI_M = ['Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jamadilawal', 'Jamadilakhir', 'Rejab', 'Syaaban', 'Ramadan', 'Syawal', 'Zulkaedah', 'Zulhijjah'];
const hStr = h => `${h.d} ${HIJRI_M[h.m - 1]} ${h.y}H`;
// Format 12 jam gaya Malaysia seperti js/solat.js: 5:53 pg / 1:06 ptg / 7:20 mlm
const jam = mins => { const h = Math.floor(mins / 60) % 24, m = mins % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'pg' : h < 19 ? 'ptg' : 'mlm'}`; };
const minitKL = ts => Math.floor(((ts + 8 * 3600) % 86400) / 60);
const keMinit = s => { const m = String(s).trim().match(/^(\d+):(\d\d) (pg|ptg|mlm)$/); if (!m) throw new Error(`Masa tidak sah: "${s}"`); return (+m[1] % 12 + (m[3] === 'pg' ? 0 : 12)) * 60 + +m[2]; };
const kiraDetik = s => [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(v => String(v).padStart(2, '0')).join(':');

/* ---------- Data contoh api.waktusolat.app (bentuk v2: { zone, year, month, month_number, prayers }) ----------
   Waktu asas (minit selepas tengah malam) + ofset zon + hanyutan 30 saat sehari, seperti perubahan waktu sebenar. */
const MINIT = { imsak: 340, fajr: 350, syuruk: 425, dhuha: 450, dhuhr: 785, asr: 970, maghrib: 1145, isha: 1220 };
const OFF = { WLY01: 0, SGR01: 1, JHR02: -8 };
const BULAN_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const tsSolat = (zon, y, m, day, k) => Date.UTC(y, m - 1, day) / 1000 - 8 * 3600 + (MINIT[k] + (OFF[zon] || 0)) * 60 + (day - 1) * 30;
function bulanSolat(zon, y, m) {
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { zone: zon, year: y, month: BULAN_EN[m - 1], month_number: m, last_updated: null,
    prayers: Array.from({ length: n }, (_, i) => ({ day: i + 1, hijri: hijriOf(y, m, i + 1).iso, ...Object.fromEntries(Object.keys(MINIT).map(k => [k, tsSolat(zon, y, m, i + 1, k)])) })) };
}
const waktu = (k, zon, day) => jam(minitKL(tsSolat(zon, 2026, 10, day, k)));
const SENARAI = [['imsak', 'Imsak'], ['fajr', 'Subuh'], ['syuruk', 'Syuruk'], ['dhuha', 'Dhuha'], ['dhuhr', 'Zohor'], ['asr', 'Asar'], ['maghrib', 'Maghrib'], ['isha', 'Isyak']];

/* ---------- Aladhan (bandar luar negara): London, BST (+01:00) hingga 24 Oktober, GMT selepasnya ---------- */
function bulanAladhan(y, m) {
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate(), T = { Imsak: '05:30', Fajr: '05:40', Sunrise: '07:15', Dhuhr: '12:53', Asr: '15:40', Sunset: '18:24', Maghrib: '18:25', Isha: '19:55' };
  return { code: 200, status: 'OK', data: Array.from({ length: n }, (_, i) => {
    const day = String(i + 1).padStart(2, '0'), bst = m > 3 && m < 10 || (m === 10 && i + 1 < 25), z = bst ? '+01:00 (BST)' : '+00:00 (GMT)', h = hijriOf(y, m, i + 1);
    return { timings: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, `${y}-${String(m).padStart(2, '0')}-${day}T${v}:00${z}`])),
      date: { gregorian: { day, month: { number: m }, year: String(y) }, hijri: { day: String(h.d), month: { number: h.m }, year: String(h.y) } },
      meta: { latitude: 51.50853, longitude: -0.12574, timezone: 'Europe/London', method: { id: 3 } } };
  }) };
}

/* ---------- Al-Quran: api.alquran.cloud dan api.quran.com (sandaran) ---------- */
const AYAT = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];
const NAMA = readFileSync(join(ROOT, 'js', 'quran-src.js'), 'utf8').match(/const NAMA = "([^"]+)"/)[1].split('|');
const MADANI = new Set([2, 3, 4, 5, 8, 9, 22, 24, 33, 47, 48, 49, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 76, 98, 99, 110]);
const AR_NAMA = { 1: 'سُورَةُ ٱلْفَاتِحَةِ', 2: 'سُورَةُ ٱلْبَقَرَةِ', 36: 'سُورَةُ يسٓ', 111: 'سُورَةُ ٱلْمَسَدِ', 112: 'سُورَةُ ٱلْإِخْلَاصِ', 113: 'سُورَةُ ٱلْفَلَقِ' };
const EN_TR = { 1: 'The Opening', 2: 'The Cow', 36: 'Yaseen', 112: 'Sincerity' };
const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const TEKS = {
  1: [[BASMALAH, 'Dengan nama Allah, Yang Maha Pemurah, lagi Maha Mengasihani.'], ['ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', 'Segala puji tertentu bagi Allah, Tuhan yang memelihara dan mentadbirkan sekalian alam.'],
    ['ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', 'Yang Maha Pemurah, lagi Maha Mengasihani.'], ['مَٰلِكِ يَوْمِ ٱلدِّينِ', 'Yang Menguasai pemerintahan hari Pembalasan (hari Akhirat).'],
    ['إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', 'Engkaulah sahaja (Ya Allah) Yang Kami sembah, dan kepada Engkaulah sahaja kami memohon pertolongan.'], ['ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ', 'Tunjukilah kami jalan yang lurus.'],
    ['صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ', 'Iaitu jalan orang-orang yang Engkau telah kurniakan nikmat kepada mereka, bukan (jalan) orang-orang yang Engkau telah murkai, dan bukan pula (jalan) orang-orang yang sesat.']],
  // alquran.cloud menulis Bismillah dalam ayat 1 setiap surah (kecuali Al-Fatihah dan At-Taubah); app perlu memisahkannya
  112: [[`${BASMALAH} قُلْ هُوَ ٱللَّهُ أَحَدٌ`, 'Katakanlah (wahai Muhammad): "(Tuhanku) ialah Allah Yang Maha Esa;'], ['ٱللَّهُ ٱلصَّمَدُ', '"Allah Yang menjadi tumpuan sekalian makhluk untuk memohon sebarang hajat;'],
    ['لَمْ يَلِدْ وَلَمْ يُولَدْ', '"Ia tiada beranak, dan Ia pula tidak diperanakkan;'], ['وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ', '"Dan tidak ada sesiapapun yang serupa denganNya".']]
};
const MULA = AYAT.reduce((a, n, i) => (a.push(a[i] + n), a), [0]);   // nombor global ayat pertama setiap surah - 1
const ayatSurah = n => (TEKS[n] || Array.from({ length: AYAT[n - 1] }, (_, i) => [`آية ${i + 1}`, `Terjemahan ayat ${i + 1} surah ${n}.`]));
const metaSurah = n => ({ number: n, name: AR_NAMA[n] || `سُورَةُ ${n}`, englishName: NAMA[n - 1], englishNameTranslation: EN_TR[n] || 'Surah', numberOfAyahs: AYAT[n - 1], revelationType: MADANI.has(n) ? 'Medinan' : 'Meccan' });
const AYAT_RUJUK = { '2:275': ['ٱلَّذِينَ يَأْكُلُونَ ٱلرِّبَوٰا۟ لَا يَقُومُونَ إِلَّا كَمَا يَقُومُ ٱلَّذِى يَتَخَبَّطُهُ ٱلشَّيْطَٰنُ مِنَ ٱلْمَسِّ', 'Orang-orang yang memakan (mengambil) riba itu tidak dapat berdiri betul melainkan seperti berdirinya orang yang dirasuk Syaitan dengan terhuyung-hayang kerana sentuhan (Syaitan) itu.'] };
const CARIAN = {
  riba: [[2, 275, 'Orang-orang yang memakan (mengambil) riba itu tidak dapat berdiri betul melainkan seperti berdirinya orang yang dirasuk Syaitan.'], [2, 276, 'Allah susutkan (kebaikan harta yang dijalankan dengan mengambil) riba dan Ia pula mengembangkan (berkat harta yang dikeluarkan) sedekah-sedekah.'], [3, 130, 'Wahai orang-orang yang beriman, janganlah kamu makan atau mengambil riba dengan berlipat-lipat ganda.']],
  judi: [[2, 219, 'Mereka bertanya kepadamu (Wahai Muhammad) mengenai arak dan judi.'], [5, 90, 'Wahai orang-orang yang beriman! Bahawa sesungguhnya arak, dan judi, dan pemujaan berhala, dan mengundi nasib dengan batang-batang anak panah, adalah (semuanya) kotor (keji) dari perbuatan Syaitan.']]
};
const aq = data => ({ code: 200, status: 'OK', data });
const tiada404 = () => new Response(JSON.stringify({ code: 404, status: 'Not Found', data: 'Tiada padanan' }), { status: 404, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });

/* ---------- Hadis: hadith-api (data sunnah.com) di jsDelivr ---------- */
const HADIS = { 'ara-4093': 'حَدَّثَنَا مُحَمَّدُ بْنُ الصَّبَّاحِ، وَزُهَيْرُ بْنُ حَرْبٍ، عَنْ جَابِرٍ، قَالَ لَعَنَ رَسُولُ اللَّهِ صلى الله عليه وسلم آكِلَ الرِّبَا وَمُؤْكِلَهُ وَكَاتِبَهُ وَشَاهِدَيْهِ وَقَالَ هُمْ سَوَاءٌ',
  'eng-4093': "Jabir said that Allah's Messenger (ﷺ) cursed the accepter of interest and its payer, and one who records it, and the two witnesses, and he said: They are all equal." };

/* ---------- Gambar PNG kecil untuk ujian muat naik (Sihat) ---------- */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGNQTX6NFTEMLQkADGRcwcht3uAAAAAASUVORK5CYII=', 'base64');

/* ---------- Data contoh API luar untuk kumpulan ini ---------- */
/* Pelayan azan (Web Push): setiap permintaan direkod dalam globalThis.__azan; menjawab CORS (termasuk pra-penerbangan) */
globalThis.__azan = [];
const azanApi = (u, req) => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json' };
  if (req.method() === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const path = new URL(u).pathname;
  let b = null; try { b = JSON.parse(req.postData() || 'null'); } catch {}
  globalThis.__azan.push({ path, kaedah: req.method(), badan: b });
  if (path === '/kunci') return new Response(JSON.stringify({ awam: 'B'.repeat(87) }), { status: 200, headers: h });
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: h });
};
/* ---------- Bank soalan Jabatan Mufti: dibina oleh kod pelayan sebenar daripada artikel contoh ---------- */
const NAS_KITAB = 'السَّخْلَةُ الْمُرَبَّاةُ بِلَبَنِ الْكَلْبَةِ لَهَا حُكْمُ الْجَلَّالَةِ الْمُعْتَبَرَةِ فَفِيهَا وَجْهَانِ أَصَحُّهُمَا يَحِلُّ أَكْلُهَا';
const SOAL_WP = n => [`https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/${6000 + n}-irsyad-hukum-siri-ke-${n}-hukum-solat-jamak-di-pejabat-bahagian-${n}`, `IRSYAD HUKUM SIRI KE-${n}: HUKUM SOLAT JAMAK DI PEJABAT BAHAGIAN ${n}`, '2025-05-23',
  `Umum\nJumlah paparan: 4299\nSoalan\nAssalamualaikum. Bolehkah saya menjamak solat di pejabat apabila hendak bermusafir pada waktu petang?\nRingkasan Jawapan\nHukum menjamak solat sebelum memulakan perjalanan adalah tidak dibenarkan dalam mazhab Syafie.\nHuraian Jawapan\nPerjalanan mesti telah bermula dengan keluar daripada kawasan mukim dan tidak memadai dengan niat untuk bermusafir.\nالطُّهُورُ شَطْرُ الإيمانِ\nMaksudnya: "Kebersihan ialah separuh daripada keimanan."\nRiwayat Muslim (223)\nImam al-Nawawi menyebut dalam al-Majmu':\n${NAS_KITAB}\nMaksudnya: anak kambing itu halal dimakan menurut pandangan yang asah.\n(Rujuk: Al-Majmu' Syarh al-Muhazzab, 3/413)\nPerkara ini turut disentuh dalam al-Quran.\n(Surah al-Baqarah: 275)`];
const SOAL_SEL = ['https://emusykil.muftiselangor.gov.my/index.php/site/jawapan?id=77', 'x', '', `Soalan:\nSaya memandu e-hailing dan pelanggan membawa <b>kucing</b> peliharaan. Adakah saya perlu menyucikan tempat duduk itu?\nJawapan:\n${'Tempat duduk itu tidak perlu dibasuh jika tiada kesan najis yang jelas dan yakin. '.repeat(70)}`];
export const env = { RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1), f = BANK.files.get(p); return f ? new Response(f) : new Response('', { status: 404 }); } } };
// Dua soalan yang hampir sama tetapi berbeza hukumnya: terlupa dan sengaja
const SOAL_PUASA = (n, tajuk) => [`https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/${n}-irsyad-hukum-siri-ke-${n}-x`, `IRSYAD HUKUM SIRI KE-${n}: ${tajuk}`, '2025-05-23',
  `Soalan\nApakah hukumnya?\nJawapan\n${'Penjelasan ini adalah contoh untuk ujian sahaja dan tidak mengandungi hukum yang sebenar. '.repeat(5)}`];
const BANK = bankSoalan({ wp: [...Array.from({ length: 25 }, (_, i) => SOAL_WP(i + 1)), SOAL_PUASA(7001, 'HUKUM MAKAN KETIKA PUASA KERANA TERLUPA'), SOAL_PUASA(7002, 'HUKUM MAKAN KETIKA PUASA DENGAN SENGAJA')], selangor: [SOAL_SEL] }, { majmu: ['', `فرع ${NAS_KITAB} والله أعلم`], manhaji: [...Array(39).fill(''), 'كيفية التطير من النجاسات:\nالنجاسة إما مغلظة'] });
BANK.files.set('rujukan/cetakan.json', JSON.stringify({ majmu: { penerbit: 'Dar al-Fikr', edisi: '', fail: ['https://archive.org/download/x/x.pdf'], peta: { 2: [0, 31] }, paparan: [{ gambar: 'https://archive.org/download/x/page/n{n}_w800.jpg', lihat: 'https://archive.org/details/x/page/n{n}', off: -1 }] } }));

export const fixture = [
  [/^https:\/\/azan\.siswacap\.my\//, azanApi],
  [/^https:\/\/api\.waktusolat\.app\/v2\/solat\/([A-Z]{3}\d{2})\?year=(\d{4})&month=(\d{1,2})/, u => { const [, z, y, m] = u.match(/solat\/(\w+)\?year=(\d+)&month=(\d+)/); return bulanSolat(z, +y, +m); }],
  // Lokasi -> zon JAKIM: di Malaysia sahaja; di luar Malaysia pelayan memulangkan 404
  [/^https:\/\/api\.waktusolat\.app\/zones\/-?[\d.]+\/-?[\d.]+/, u => { const [lat, lon] = u.split('/zones/')[1].split('/').map(Number);
    return lat > 0.8 && lat < 7.5 && lon > 99 && lon < 119.5 ? { zone: lat < 2 ? 'JHR02' : 'WLY01', state: lat < 2 ? 'JHR' : 'WLY', district: lat < 2 ? 'Johor Bahru' : 'Kuala Lumpur' }
      : new Response(JSON.stringify({ error: 'Lokasi di luar Malaysia' }), { status: 404, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }); }],
  [/^https:\/\/api\.aladhan\.com\/v1\/calendar\/\d{4}\/\d{1,2}\?/, u => { const [, y, m] = u.match(/calendar\/(\d+)\/(\d+)/); return bulanAladhan(+y, +m); }],
  [/^https:\/\/geocoding-api\.open-meteo\.com\/v1\/search\?/, u => {
    const q = new URL(u).searchParams.get('name').toLowerCase();
    if (q === 'london') return { results: [{ id: 2643743, name: 'London', latitude: 51.50853, longitude: -0.12574, country_code: 'GB', country: 'United Kingdom', admin1: 'England', timezone: 'Europe/London' }] };
    if (q === 'shah alam') return { results: [{ id: 1732903, name: 'Shah Alam', latitude: 3.0851, longitude: 101.5328, country_code: 'MY', country: 'Malaysia', admin1: 'Selangor', timezone: 'Asia/Kuala_Lumpur' }] };
    return { generationtime_ms: 0.4 };
  }],
  [/^https:\/\/api\.bigdatacloud\.net\/data\/reverse-geocode-client\?/, () => ({ city: 'London', locality: 'London', countryName: 'United Kingdom' })],
  [/^https:\/\/api\.alquran\.cloud\/v1\/surah$/, () => aq(Array.from({ length: 114 }, (_, i) => metaSurah(i + 1)))],
  [/^https:\/\/api\.alquran\.cloud\/v1\/surah\/\d+\/editions\/quran-uthmani,ms\.basmeih$/, u => {
    const n = +u.match(/surah\/(\d+)/)[1], A = ayatSurah(n), ed = j => ({ ...metaSurah(n), ayahs: A.map((x, i) => ({ number: MULA[n - 1] + i + 1, text: x[j], numberInSurah: i + 1, juz: 1, page: 1 })) });
    return aq([ed(0), ed(1)]);
  }],
  [/^https:\/\/api\.alquran\.cloud\/v1\/ayah\/\d+:\d+\/editions\//, u => {
    const ref = u.match(/ayah\/(\d+:\d+)/)[1], [s, a] = ref.split(':').map(Number), [ar, ms] = AYAT_RUJUK[ref] || [`آية ${a}`, `Terjemahan ayat ${ref}.`];
    const surah = { number: s, name: AR_NAMA[s] || '', englishName: NAMA[s - 1] };
    return aq([{ number: MULA[s - 1] + a, text: ar, surah, numberInSurah: a }, { number: MULA[s - 1] + a, text: ms, surah, numberInSurah: a }]);
  }],
  [/^https:\/\/api\.alquran\.cloud\/v1\/search\/[^/]+\/all\/ms\.basmeih$/, u => {
    const w = decodeURIComponent(u.match(/search\/([^/]+)\//)[1]).toLowerCase(), m = CARIAN[w];
    return m ? aq({ count: m.length, matches: m.map(([s, a, text]) => ({ number: MULA[s - 1] + a, text, surah: { number: s, englishName: NAMA[s - 1] }, numberInSurah: a })) }) : tiada404();
  }],
  [/^https:\/\/api\.quran\.com\/api\/v4\/chapters\?/, () => ({ chapters: Array.from({ length: 114 }, (_, i) => ({ id: i + 1, revelation_place: MADANI.has(i + 1) ? 'madinah' : 'makkah', name_simple: NAMA[i].replace(/'/g, ''), name_arabic: (AR_NAMA[i + 1] || '').replace(/^سُورَةُ\s*/, ''), verses_count: AYAT[i], translated_name: { language_name: 'malay', name: EN_TR[i + 1] || 'Surah' } })) })],
  [/^https:\/\/api\.quran\.com\/api\/v4\/verses\/by_chapter\/\d+\?/, u => {
    const n = +u.match(/by_chapter\/(\d+)/)[1], A = ayatSurah(n);
    // Quran.com: teks tanpa Bismillah dalam ayat 1, terjemahan dengan nota kaki <sup>
    return { verses: A.map((x, i) => ({ id: MULA[n - 1] + i + 1, verse_number: i + 1, verse_key: `${n}:${i + 1}`, text_uthmani: x[0].replace(n === 1 ? /^$/ : BASMALAH + ' ', ''), translations: [{ resource_id: 39, text: `${x[1]}<sup foot_note=${i + 1}>${i + 1}</sup>` }] })),
      pagination: { per_page: 50, current_page: 1, next_page: null, total_pages: 1, total_records: A.length } };
  }],
  [/^https:\/\/cdn\.jsdelivr\.net\/gh\/fawazahmed0\/hadith-api@1\/editions\/(ara|eng)-\w+\/\d+\.json$/, u => {
    const [, b, i] = u.match(/editions\/(ara|eng)-\w+\/(\d+)\.json/);
    return { metadata: { name: 'Sahih Muslim' }, hadiths: [{ hadithnumber: +i, text: HADIS[`${b}-${i}`] || (b === 'ara' ? 'حَدَّثَنَا' : 'Narrated.'), grades: [], reference: { book: 22, hadith: 133 } }] };
  }]
];

/* ---------- Pembantu langkah ---------- */
// Navigasi dalam halaman yang sudah dibuka: tukar hash seperti pautan biasa
const lompat = (page, hash) => page.evaluate(h => { location.hash = h; }, hash);
const masa = (page, iso = SEKARANG) => page.clock.setFixedTime(new Date(iso));
// Audio azan/bacaan tidak dibunyikan: setiap main() dibisukan dahulu
/* Pelayar palsu dengan Web Push: service worker disekat dalam ujian, jadi pushManager dipalsukan. Panggilan direkod dalam window.__panggil. */
const pushPalsu = (page, { iPhone = false } = {}) => page.addInitScript(iph => {
  window.__panggil = []; window.__sub = null;
  const buat = () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/ujian-endpoint-1234567890abcdef', options: { applicationServerKey: null },
    toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'p256dh-ujian-palsu', auth: 'auth-ujian-palsu' }   /* nilai rekaan berentropi rendah supaya Gitleaks tidak menandanya */ }; },
    unsubscribe: async () => { window.__panggil.push('unsubscribe'); window.__sub = null; return true; }
  });
  const reg = { pushManager: { getSubscription: async () => window.__sub, subscribe: async o => { window.__panggil.push(['subscribe', o.userVisibleOnly]); return (window.__sub = buat()); } }, showNotification: async () => {} };
  Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve(reg), register: async () => reg, controller: null, addEventListener() {} }, configurable: true });
  if (iph) Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', configurable: true });
}, iPhone);
const tungguAzan = async (page, syarat, apa) => { for (let i = 0; i < 60; i++) { if (syarat(globalThis.__azan)) return; await page.waitForTimeout(100); } throw new Error(`Azan: ${apa}; direkod ${JSON.stringify(globalThis.__azan.map(x => [x.path, x.badan && x.badan.zon, x.badan && x.badan.solat]))}`); };
const senyap = page => page.addInitScript(() => { const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.muted = true; return p.call(this); }; });
async function tiadaLimpahan(page) {
  const [w, v] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  if (w > v + 1) throw new Error(`Limpahan mendatar: lebar kandungan ${w}px melebihi skrin ${v}px`);
}
const sama = (sebenar, jangka, apa) => { if (JSON.stringify(sebenar) !== JSON.stringify(jangka)) throw new Error(`${apa}: dijangka ${JSON.stringify(jangka)}, dapat ${JSON.stringify(sebenar)}`); };
const pastikan = (syarat, mesej) => { if (!syarat) throw new Error(mesej); };
const papan = page => page.evaluate(() => navigator.clipboard.readText());
// Klik butang salin dan pulangkan teks yang disalin (papan klip dikosongkan dahulu supaya teks lama tidak dibaca)
async function salin(page, sel) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.click(sel, { timeout: 8000 });
  for (let i = 0; i < 40; i++) { const s = await papan(page); if (s) return s; await page.waitForTimeout(50); }
  throw new Error(`Tiada teks disalin oleh ${sel}`);
}
const storan = (page, k) => page.evaluate(k => { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); }, k);
const terima = page => page.on('dialog', d => d.accept());
/* Salinan tetap data JAKIM Oktober 2026: data/solat/ hanya menyimpan bulan ini dan bulan depan (fetch-solat.mjs),
   jadi ujian yang masanya ditetapkan pada Oktober tidak boleh bergantung pada fail itu. */
const OKT = join(ROOT, 'scripts', 'uji-alat', 'data', 'WLY01-2026-10.json');
const terbinaOkt = page => page.route(/\/data\/solat\/WLY01-2026-10\.json$/, r => r.fulfill({ status: 200, contentType: 'application/json', body: readFileSync(OKT, 'utf8') }));
const blok = (page, re, status = 503) => page.route(re, r => r.fulfill({ status, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: 'luar talian (ujian)' }));
const baris = page => page.$$eval('#todayGrid li', ls => ls.map(l => ({ n: l.querySelector('.pr-name').firstChild.textContent, t: l.querySelector('.pr-time').textContent, c: l.className.replace(/\s+/g, ' ').trim() })));
const muatTurun = async (page, sel) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click(sel)]); return d; };

/* ---------- Jawapan Tanya AI yang bersumber, disahkan oleh verify() pelayan sebenar ----------
   Model AI palsu harness tidak dapat memilih sumber, jadi jawapan ini dibina daripada id korpus, muka surat dokumen
   rasmi, kitab dan artikel Mufti yang sama bentuknya dengan hasil carian rujukan, lalu disemak dengan verify(). */
const TEKS_JAKIM = 'Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan Bagi Hal Ehwal Ugama Islam Malaysia Kali Ke-98 yang bersidang pada 13 hingga 15 Februari 2012 telah membincangkan Hukum Forex Oleh Individu Secara Lani Melalui Platform Elektronik. Muzakarah memutuskan bahawa perdagangan pertukaran mata wang asing oleh individu secara lani melalui platform elektronik adalah haram kerana bercanggah dengan prinsip syarak.';
const TEKS_MINHAJ = 'كتاب البيع. وإنما يصح بيع الربوي بجنسه بشرط المماثلة والحلول والتقابض قبل التفرق. [الجزء: 1 ¦ الصفحة: 142]';
const TEKS_FATH = 'فصل في الربا. والربا حرام وإنما يكون في الذهب والفضة والمطعومات ولا يجوز بيع الذهب بالذهب إلا متماثلا نقدا.';
const TEKS_MUFTI = 'Jabatan Mufti Negeri Selangor menjelaskan bahawa urus niaga forex secara individu melalui platform dalam talian tidak dibenarkan kerana mengandungi unsur riba dan gharar yang jelas.';
const CETAK = { minhaj: { penerbit: 'Dar al-Minhaj', edisi: '1', fail: ['https://archive.org/download/minhaj-talibin/minhaj.pdf'], peta: { 113: [0, 120] },
  paparan: [{ gambar: 'https://archive.org/download/minhaj-talibin/page/n{n}.jpg', lihat: 'https://archive.org/details/minhaj-talibin/page/n{n}', off: 0 }] } };
function jawapanBersumber() {
  const docs = [
    { id: 'pdf:jakim:57', k: 'jakim', n: 57, skor: 9.1, teks: TEKS_JAKIM, gambar: '/halaman/jakim/57.jpg' },
    { id: 'mufti:selangor:12', k: 'selangor', n: 12, skor: 7.4, teks: TEKS_MUFTI, url: 'https://www.muftiselangor.gov.my/fatwa/hukum-forex-individu', tajuk: 'Hukum Forex Secara Individu', tarikh: '2023-05-10' },
    { id: 'kitab:minhaj:113', k: 'minhaj', n: 113, skor: 5.2, teks: TEKS_MINHAJ, cetak: { penerbit: 'Dar al-Minhaj', edisi: '1' } },
    { id: 'kitab:fathqarib:150', k: 'fathqarib', n: 150, skor: 4.8, teks: TEKS_FATH, cetak: null }
  ];
  const ans = { status: 'jawab', ringkasan: 'Trading forex secara individu melalui platform elektronik adalah haram menurut Muzakarah Fatwa Kebangsaan.',
    huraian: ['Muzakarah Jawatankuasa Fatwa Kebangsaan memutuskan perdagangan mata wang asing oleh individu secara lani adalah haram.', 'Jabatan Mufti Negeri Selangor menyatakan unsur riba dan gharar dalam urus niaga ini.'],
    khilaf: 'Sebahagian ulama kontemporari membenarkan pertukaran mata wang yang diserah terima serta-merta tanpa leverage.', nasihat: 'Rujuk Jabatan Mufti negeri anda untuk kes khusus.',
    sumber: [
      { id: 'quran:2:275', untuk: 'Pengharaman riba' },
      { id: 'hadis:m1598', petikan: 'Rasulullah SAW melaknat pemakan riba, pemberinya, penulisnya dan dua saksinya.' },
      { id: 'fatwa:mkiForex', petikan: 'riba melalui pengenaan rollover interest' },
      { id: 'pdf:jakim:57', petikan: 'perdagangan pertukaran mata wang asing oleh individu secara lani melalui platform elektronik adalah haram' },
      { id: 'kitab:minhaj:113', petikan: 'يصح بيع الربوي بجنسه بشرط المماثلة', maksud: 'Jual beli barang ribawi dengan jenisnya sah dengan syarat sama banyak.' },
      { id: 'kitab:fathqarib:150', petikan: 'والربا حرام وإنما يكون في الذهب والفضة والمطعومات', maksud: 'Riba itu haram, dan ia berlaku pada emas, perak dan makanan.' },
      { id: 'mufti:selangor:12', petikan: 'mengandungi unsur riba dan gharar yang jelas' },
      { id: 'masalah:muamalat/riba' },
      { id: 'quran:2:999' },                                            // ayat tidak wujud: mesti dibuang
      { url: 'https://contoh.com/fatwa-palsu', petikan: 'teks palsu' }  // domain tidak dibenarkan: mesti dibuang
    ] };
  return verify(ans, new Map(), docs, CETAK);
}
/* Perbandingan mazhab: kitab Hanafi dan Maliki contoh (metadata dan teks rekaan untuk ujian), disahkan oleh verify() sebenar.
   Pandangan Hanbali daripada "model" tidak memetik apa-apa muka surat, jadi pelayan mesti membuangnya. */
export function jawapanMazhab() {
  const B = { ujihanafi: ['hanafi', 'Kitab Contoh Hanafi', 990001, 'باب نواقض الوضوء. ومس المرأة لا ينقض الوضوء عندنا مطلقا سواء كان بشهوة أو بغيرها.'], ujimaliki: ['maliki', 'Kitab Contoh Maliki', 990002, 'باب نواقض الوضوء. ولمس المرأة ينقض الوضوء إن قصد اللذة أو وجدها.'] };
  for (const [k, [mazhab, name, id]] of Object.entries(B)) DOC[k] = { k, jenis: 'kitab', mazhab, name, ar: 'كتاب', by: 'Pengarang Contoh', id, url: `https://shamela.ws/book/${id}` };
  const FQ = 'فصل في نواقض الوضوء. ولمس الرجل المرأة الأجنبية ينقض الوضوء من غير حائل. [الجزء: ١ ¦ الصفحة: ٤٠]';
  const gambar = n => ({ penerbit: 'Penerbit Contoh', edisi: '', pdf: n, pdf_url: `https://archive.org/download/contoh/x.pdf#page=${n}`, gambar_url: `https://archive.org/download/contoh/page/n${n}.jpg`, lihat_url: `https://archive.org/details/contoh/page/n${n}` });
  const docs = [{ id: 'kitab:fathqarib:21', k: 'fathqarib', n: 21, teks: FQ, cetak: gambar(25) }, { id: 'kitab:ujihanafi:9', k: 'ujihanafi', n: 9, teks: B.ujihanafi[3], cetak: gambar(12) }, { id: 'kitab:ujimaliki:5', k: 'ujimaliki', n: 5, teks: B.ujimaliki[3], cetak: null }];
  const d = verify({ status: 'jawab', ringkasan: 'Menurut mazhab Syafie, bersentuh kulit lelaki dan perempuan ajnabi tanpa lapik membatalkan wuduk.', huraian: ['Fath al-Qarib menyenaraikan sentuhan ini antara perkara yang membatalkan wuduk.'], sumber: [
    { id: 'kitab:ujimaliki:5', petikan: 'ولمس المرأة ينقض الوضوء إن قصد اللذة أو وجدها', maksud: 'Menyentuh wanita membatalkan wuduk jika bertujuan kelazatan atau merasainya.' },
    { id: 'kitab:fathqarib:21', petikan: 'ولمس الرجل المرأة الأجنبية ينقض الوضوء من غير حائل', maksud: 'Sentuhan lelaki terhadap perempuan ajnabi tanpa lapik membatalkan wuduk.' },
    { id: 'kitab:ujihanafi:9', petikan: 'ومس المرأة لا ينقض الوضوء عندنا مطلقا', maksud: 'Menyentuh wanita tidak membatalkan wuduk di sisi kami secara mutlak.' }, { id: 'quran:4:43' }],
  mazhab: [{ mazhab: 'maliki', pandangan: 'Batal jika bertujuan kelazatan atau merasainya.', sumber: ['kitab:ujimaliki:5'] }, { mazhab: 'syafii', pandangan: 'Batal jika tanpa lapik.', sumber: ['kitab:fathqarib:21'] },
    { mazhab: 'hanafi', pandangan: 'Tidak batal, dengan syahwat atau tidak.', sumber: ['kitab:ujihanafi:9'] }, { mazhab: 'hanbali', pandangan: 'Pandangan rekaan tanpa muka surat.', sumber: ['kitab:tiada:1'] }] }, new Map(), docs);
  for (const k of Object.keys(B)) delete DOC[k];
  return d;
}
// Jawapan /tanya digantikan pada halaman ini sahaja; OPTIONS (preflight) diteruskan ke pelayan dalam proses
const tanyaPalsu = (page, fn) => page.route('https://fiqh.siswacap.my/tanya', r => r.request().method() === 'POST' ? fn(r) : r.fallback());
const json = (r, status, data) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(data) });

// Log masuk dengan token yang diterima oleh pelayan Tanya AI dalam proses; kiraan soalan akaun bermula semula
const masukTanya = async page => {
  TANYA.kosongkan(); await logMasuk(page, TANYA.token);
  await page.route('**/akaun/sesi', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type' }, body: '{"ok":true,"trialUsed":true,"plan":null,"exp":null,"switchesLeft":3,"licence":null}' }));
};

const KES = [
  /* ====================== Waktu Solat ====================== */
  { kumpulan: K, nama: 'Waktu Solat: jadual WLY01 daripada API, Asar seterusnya dan kiraan detik', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    const minta = []; page.on('request', r => { if (/api\.waktusolat\.app\/v2\//.test(r.url())) minta.push(r.url()); });
    await t.buka('#solat');
    const asar = waktu('asr', 'WLY01', 10);
    await t.ada('#nextName', new RegExp(`^Asar pada ${asar} · lagi$`));
    await t.ada('#countdown', new RegExp(`^${kiraDetik(tsSolat('WLY01', 2026, 10, 10, 'asr') - Date.parse(SEKARANG) / 1000)}$`));
    await t.ada('#zoneName', /^Kuala Lumpur, Putrajaya, Wilayah Persekutuan$/);
    await t.ada('#solatDate', new RegExp(`^Sabtu, 10 Oktober 2026 · ${hStr(hijriOf(2026, 10, 10))}$`));
    // Lapan waktu: waktu lepas, Asar "seterusnya", Maghrib dan Isyak belum
    const r = await baris(page);
    sama(r.map(x => x.n), SENARAI.map(x => x[1]), 'Nama waktu');
    sama(r.map(x => x.t), SENARAI.map(([k]) => waktu(k, 'WLY01', 10)), 'Masa setiap waktu');
    sama(r.map(x => /\bnext\b/.test(x.c) ? 'next' : /\bpast\b/.test(x.c) ? 'past' : ''), ['past', 'past', 'past', 'past', 'past', 'next', '', ''], 'Keadaan setiap waktu');
    // Jadual bulanan dan jalur 7 hari (bulan depan dimuat lebih awal untuk hujung bulan)
    await t.ada('#monthTitle', /^Jadual Oktober 2026$/);
    sama(await page.$$eval('#monthTable tbody tr', rs => [rs.length, rs.findIndex(x => x.classList.contains('today'))]), [31, 9], 'Baris jadual bulanan dan hari ini');
    sama(await page.$$eval('#dayStrip button', bs => bs.map(b => b.disabled)), Array(7).fill(false), 'Jalur 7 hari');
    await t.rehat(300);
    pastikan(minta.some(u => /WLY01\?year=2026&month=10$/.test(u)) && minta.some(u => /WLY01\?year=2026&month=11$/.test(u)), `Permintaan API: ${minta.join(', ')}`);
    pastikan((await storan(page, 'bl_solat_WLY01_2026_10'))?.prayers?.length === 31, 'Jadual bulan tidak disimpan untuk luar talian');
    // Kiblat untuk Kuala Lumpur
    await t.ada('#qiblaDeg', /^293° dari utara$/);
    await tiadaLimpahan(page);
    // Kad halaman utama dan Takwim Siswa
    await lompat(page, '#utama');
    await t.ada('#homeNextName', /^Asar$/); await t.ada('#homeNextTime', new RegExp(`^${asar}$`));
    await t.ada('#homeZone', /^Kuala Lumpur$/); await t.ada('#homeCount', /^01:14:30$/);
    await t.ada('#tkSolat', new RegExp(`^Asar ${asar}$`));
    await t.ada('#tkHari', /^10$/); await t.ada('#tkBulan', /^Sabtu$/); await t.ada('#tkEdisi', /^Edisi 283 · 2026$/);
    pastikan(!(await page.$('.tk-date.jumaat')), 'Sabtu ditanda sebagai Jumaat');
  } },

  { kumpulan: K, nama: 'Waktu Solat: tukar zon ke SGR01, pilih hari esok dan cache luar talian selepas muat semula', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await t.buka('#solat');
    await t.ada('#nextName', /^Asar pada/);
    await t.pilih('#zoneSel', 'SGR01');
    await t.ada('#nextName', new RegExp(`^Asar pada ${waktu('asr', 'SGR01', 10)} · lagi$`));
    await t.ada('#zoneName', /^Gombak, Petaling, Sepang, Hulu Langat, Hulu Selangor, Shah Alam, Selangor$/);
    await t.ada('#zoneShort', /^Gombak$/);
    sama(await storan(page, 'bl_zone'), 'SGR01', 'Zon disimpan');
    // Hari esok pada jalur hari: tarikh dan waktu esok, tanpa keadaan "seterusnya"
    await t.klik('#dayStrip [data-o="1"]');
    await t.ada('#solatDate', new RegExp(`^Ahad, 11 Oktober 2026 · ${hStr(hijriOf(2026, 10, 11))}$`));
    const r = await baris(page);
    sama(r.map(x => x.t), SENARAI.map(([k]) => waktu(k, 'SGR01', 11)), 'Waktu esok');
    pastikan(r.every(x => !/\b(next|past)\b/.test(x.c)), 'Hari lain tidak sepatutnya ada keadaan lepas/seterusnya');
    // Muat semula: zon kekal dan jadual dibaca daripada storan peranti tanpa memanggil API untuk bulan ini
    const minta = []; page.on('request', q => { if (/waktusolat\.app\/v2\/solat\/SGR01\?year=2026&month=10/.test(q.url())) minta.push(q.url()); });
    await page.reload();
    await t.ada('#nextName', new RegExp(`^Asar pada ${waktu('asr', 'SGR01', 10)}`));
    sama(minta.length, 0, 'Permintaan API selepas muat semula (sepatutnya daripada cache)');
  } },

  { kumpulan: K, nama: 'Waktu Solat: selepas Isyak memaparkan Subuh esok; rekod lima waktu dan rantaian hari', lebar: 1280,
    storan: { bl_rekod: { '2026-10-08': ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], '2026-10-09': ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] } },
    langkah: async (t, page) => {
      await masa(page, '2026-10-10T21:00:00+08:00'); await senyap(page);
      await t.buka('#solat');
      const subuh = waktu('fajr', 'WLY01', 11);
      await t.ada('#nextName', new RegExp(`^Subuh pada ${subuh} esok · lagi$`));
      await t.ada('#countdown', new RegExp(`^${kiraDetik(tsSolat('WLY01', 2026, 10, 11, 'fajr') - Date.parse('2026-10-10T21:00:00+08:00') / 1000)}$`));
      const r = await baris(page);
      sama(r.map(x => x.t), SENARAI.map(([k]) => waktu(k, 'WLY01', 11)), 'Senarai memaparkan waktu esok');
      pastikan(/\bnext\b/.test(r[1].c), 'Subuh esok sepatutnya ditanda seterusnya');
      // Rekod: dua hari lepas lengkap, tandakan lima waktu hari ini
      await t.ada('#streak .num', /^2$/);
      for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) await t.klik(`.track-btn[data-k="${k}"]`);
      await t.ada('#trackerSub', /^Alhamdulillah, lima waktu lengkap hari ini\.$/);
      await t.ada('#streak .num', /^3$/);
      // Batal satu tanda
      await t.klik('.track-btn[data-k="isha"]');
      await t.ada('#trackerSub', /^4 daripada 5 waktu ditanda/);
      await t.ada('#streak .num', /^2$/);
      sama((await storan(page, 'bl_rekod'))['2026-10-10'], ['fajr', 'dhuhr', 'asr', 'maghrib'], 'Rekod hari ini disimpan');
      await lompat(page, '#utama');
      await t.ada('#homeNextTime', new RegExp(`^${subuh}, esok$`));
    } },

  { kumpulan: K, nama: 'Waktu Solat: API 503 menggunakan data rasmi terbina dalam laman', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await blok(page, /api\.waktusolat\.app/);
    await terbinaOkt(page);
    await t.buka('#solat');
    await t.ada('#nextName', /^Asar pada/);
    const d = JSON.parse(readFileSync(OKT, 'utf8')).prayers[9];
    sama((await baris(page)).map(x => x.t), SENARAI.map(([k]) => jam(minitKL(d[k]))), 'Waktu daripada data terbina');
    await t.ada('#zoneName', /^Kuala Lumpur, Putrajaya, Wilayah Persekutuan$/);
  } },

  { kumpulan: K, nama: 'Waktu Solat: tiada API dan tiada data terbina, waktu anggaran adhan-js (beza 3 minit atau kurang)', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await blok(page, /api\.waktusolat\.app/);
    await blok(page, /\/data\/solat\/WLY01-2026-1\d\.json$/, 404);
    await t.buka('#solat');
    await t.ada('#zoneName', /semak e-Solat$/);
    await t.ada('#nextName', /^Asar pada .* · lagi$/);
    const rasmi = JSON.parse(readFileSync(OKT, 'utf8')).prayers[9];
    const r = await baris(page), beza = SENARAI.map(([k], i) => [k, keMinit(r[i].t) - minitKL(rasmi[k])]);
    pastikan(beza.every(([, b]) => Math.abs(b) <= 3), `Anggaran berbeza lebih 3 minit daripada JAKIM: ${JSON.stringify(beza)}`);
    // Anggaran tidak disimpan supaya data rasmi menggantikannya kemudian
    sama(await storan(page, 'bl_solat_WLY01_2026_10'), null, 'Anggaran disimpan dalam storan');
    sama(await page.$$eval('#monthTable tbody tr', x => x.length), 31, 'Jadual bulanan anggaran');
  } },

  { kumpulan: K, nama: 'Waktu Solat: bandar luar negara tanpa sambungan memaparkan mesej, bukan ralat',
    storan: { bl_zone: '"GL"', bl_solatCity: { name: 'London', country: 'United Kingdom', lat: 51.50853, lon: -0.12574, tz: 'Europe/London' } },
    langkah: async (t, page) => {
      await masa(page); await senyap(page);
      await blok(page, /api\.aladhan\.com/);
      await t.buka('#solat');
      await t.ada('#nextName', /^Waktu solat tidak dapat dimuatkan$/);
      await t.ada('#countdown', /^--:--:--$/);
      await t.ada('#homeNextName', /^Tiada sambungan$/);
    } },

  { kumpulan: K, nama: 'Waktu Solat: cari bandar London (Open-Meteo + Aladhan) dalam zon waktu Eropah', lebar: 1280, langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await t.buka('#solat');
    await t.ada('#nextName', /^Asar pada/);
    // Bandar Malaysia ditolak dan dirujuk kepada zon rasmi
    await t.pilih('#zoneSel', '__dunia');
    await t.tunggu('.city-dlg[open]');
    await t.isi('#cityQ', 'Shah Alam'); await t.klik('#cityForm button[type=submit]');
    await t.klik('#cityList [data-i="0"]');
    await t.ada('.toast', /^Untuk Malaysia, pilih zon rasmi/);
    sama(await page.$eval('#zoneSel', s => s.value), 'WLY01', 'Zon kekal selepas bandar Malaysia ditolak');
    // Carian tanpa hasil
    await t.pilih('#zoneSel', '__dunia');
    await t.isi('#cityQ', 'Xyzzyq'); await t.klik('#cityForm button[type=submit]');
    await t.ada('#cityList', /Tiada bandar dijumpai/);
    // London
    await t.isi('#cityQ', 'London'); await t.klik('#cityForm button[type=submit]');
    await t.ada('#cityList', /London.*England, United Kingdom/);
    await t.klik('#cityList [data-i="0"]');
    await t.ada('.toast', /^Waktu solat untuk London$/);
    await t.ada('#zoneName', /^London, United Kingdom$/);
    // 3:00 ptg di Malaysia = 8:00 pagi di London (BST); Zohor 12:53 tengah hari
    await t.ada('#nextName', /^Zohor pada 12:53 ptg · lagi$/);
    await t.ada('#countdown', /^04:53:00$/);
    sama((await baris(page)).map(x => x.t), ['5:30 pg', '5:40 pg', '7:15 pg', '7:40 pg', '12:53 ptg', '3:40 ptg', '6:25 ptg', '7:55 mlm'], 'Waktu London');
    sama(await page.$eval('#zoneSel', s => s.value), 'GL', 'Zon GL dipilih');
    await t.ada('#solatDate', /^Sabtu, 10 Oktober 2026/);
  } },

  { kumpulan: K, nama: 'Waktu Solat: Lokasi saya menetapkan zon JHR02 dan kiblat ikut lokasi', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: 1.4927, longitude: 103.7414 });
    await t.buka('#solat');
    await t.ada('#nextName', /^Asar pada/);
    await t.klik('#gpsBtn');
    await t.ada('.toast', /^Zon ditetapkan: Johor Bahru$/);
    await t.ada('#zoneName', /^Johor Bahru, Kota Tinggi, Mersing, Kulai, Johor$/);
    await t.ada('#nextName', new RegExp(`^Asar pada ${waktu('asr', 'JHR02', 10)} · lagi$`));
    await t.klik('#qiblaBtn');
    await t.ada('#qiblaSub', /^Kaabah 7,255 km dari lokasi anda\./);
    await t.ada('#qiblaDeg', /^293° dari utara$/);
  } },

  { kumpulan: K, nama: 'Waktu Solat: Lokasi saya di luar Malaysia (London) dengan zon waktu daripada Aladhan', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: 51.50853, longitude: -0.12574 });
    await t.buka('#solat');
    await t.ada('#nextName', /^Asar pada/);
    await t.klik('#gpsBtn');
    await t.ada('#zoneName', /^London, United Kingdom$/);
    await t.ada('.toast', /^Waktu solat untuk London$/);
    await t.ada('#nextName', /^Zohor pada 12:53 ptg · lagi$/);
    // Zon waktu peranti (Asia/Kuala_Lumpur) dibetulkan kepada zon waktu bandar daripada Aladhan
    sama((await storan(page, 'bl_solatCity')).tz, 'Europe/London', 'Zon waktu bandar');
  } },

  { kumpulan: K, nama: 'Waktu Solat: ketik notifikasi azan memainkan suara azan dan param ?azan dibuang', langkah: async (t, page) => {
    await senyap(page);
    await t.buka('?azan=maghrib#solat');
    await t.ada('#azanBarText', /^Azan Maghrib$/);
    sama(await page.evaluate(() => location.search), '', 'Param ?azan dibuang daripada URL');
    // Param tidak sah diabaikan; bunyi azan dimatikan pengguna dihormati
    await t.buka('?azan=<b>#solat');
    pastikan(await page.$eval('#azanBar', e => e.classList.contains('hidden')), 'Param tidak sah tidak boleh memainkan azan');
    await page.evaluate(() => localStorage.setItem('bl_azanSound', 'false'));
    await t.buka('?azan=fajr#solat');
    pastikan(await page.$eval('#azanBar', e => e.classList.contains('hidden')), 'Azan dimainkan walaupun bunyi dimatikan');
  } },

  { kumpulan: K, nama: 'Waktu Solat: pelayar menyekat bunyi azan, butang Main memainkannya selepas ditekan', langkah: async (t, page) => {
    await page.addInitScript(() => {
      const p = HTMLMediaElement.prototype.play; let ditekan = false;
      document.addEventListener('click', () => { ditekan = true; }, true);
      HTMLMediaElement.prototype.play = function () { this.muted = true; return ditekan ? p.call(this) : Promise.reject(new DOMException('disekat', 'NotAllowedError')); };
    });
    await t.buka('?azan=maghrib#solat');
    await t.ada('#azanBarText', /^Azan Maghrib\. Tekan Main untuk mendengar\.$/);
    await t.klik('#azanStop');
    await t.ada('#azanBarText', /^Azan Maghrib$/);
    await t.ada('#azanStop', /^Hentikan$/);
  } },

  { kumpulan: K, nama: 'Waktu Solat: azan apabila masuk Asar, loceng setiap waktu, suis azan dan peringatan', langkah: async (t, page) => {
    // 20 saat selepas masuk waktu Asar
    await masa(page, new Date((tsSolat('WLY01', 2026, 10, 10, 'asr') + 20) * 1000).toISOString()); await senyap(page);
    await page.context().grantPermissions(['notifications']);
    await t.buka('#solat');
    await t.ada('#azanBarText', /^Azan Asar · Kuala Lumpur/);
    pastikan(await page.$eval('#azanBar', e => !e.classList.contains('hidden')), 'Bar azan tidak dipaparkan');
    pastikan(Object.keys(await storan(page, 'bl_notified')).includes(`WLY01_${tsSolat('WLY01', 2026, 10, 10, 'asr')}`), 'Azan tidak direkod sebagai sudah dimainkan');
    await t.ada('#azanStop', /^Hentikan$/);
    await t.klik('#azanStop');
    await page.waitForFunction(() => document.querySelector('#azanBar').classList.contains('hidden'));
    // Loceng Maghrib dimatikan
    await t.klik('.pr-bell[data-k="maghrib"]');
    await t.ada('.toast', /^Azan Maghrib dimatikan$/);
    sama(await page.$eval('.pr-bell[data-k="maghrib"]', b => b.getAttribute('aria-pressed')), 'false', 'Loceng Maghrib');
    sama(await storan(page, 'bl_azanOff'), ['maghrib'], 'Senarai azan dimatikan');
    // Suis bunyi azan
    await t.klik('#azanBtn');
    await t.ada('.toast', /^Bunyi azan dimatikan$/);
    await t.ada('#azanSub', /^Azan tidak dimainkan$/);
    sama(await page.$$eval('.pr-bell', bs => bs.map(b => b.getAttribute('aria-pressed'))), Array(5).fill('false'), 'Semua loceng mati');
    // Dengar contoh azan dan hentikan (audio dibisukan)
    await t.klik('#azanUji');
    await t.ada('#azanUji', /^Hentikan azan$/);
    await t.ada('#azanBarText', /^Contoh azan$/);
    sama(await page.$eval('#azanUji', b => b.getAttribute('aria-pressed')), 'true', 'Butang dengar azan ditekan');
    await t.klik('#azanUji');
    await t.ada('#azanUji', /^Dengar azan$/);
    pastikan(await page.$eval('#azanBar', e => e.classList.contains('hidden')), 'Bar azan tidak disembunyikan selepas dihentikan');
    // Peringatan waktu solat (kebenaran notifikasi diberi)
    await t.klik('#notifBtn');
    await t.ada('#notifSub', /^Aktif untuk zon WLY01\./);
    sama(await page.$eval('#notifBtn', b => b.getAttribute('aria-checked')), 'true', 'Suis peringatan');
    sama(await page.$$eval('.pr-bell', bs => bs.map(b => b.getAttribute('aria-pressed'))), ['true', 'true', 'true', 'false', 'true'], 'Loceng ikut peringatan (Maghrib kekal mati)');
  } },

  { kumpulan: K, nama: 'App Android 14: azan dijadualkan tanpa membuka tetapan; tetapan hanya selepas pengguna menekan butang', langkah: async (t, page) => {
    await masa(page); await senyap(page); await appAsli(page, { tepat: false, izin: 'prompt' });
    await t.buka('#solat');
    pastikan(await page.$eval('#azanTepat', b => b.classList.contains('hidden')), 'Butang azan tepat sebelum peringatan dihidupkan');
    await t.klik('#notifBtn');
    await t.ada('#notifSub', /^Aktif untuk zon WLY01, tetapi azan mungkin lewat beberapa minit\. .*hidupkan "Penggera & peringatan" \(Alarms & reminders\) untuk Ar-Rushd\.$/);
    await t.ada('#azanTepat', /^Benarkan azan tepat waktu$/);
    const siap = () => page.waitForFunction(() => Object.keys(window.__app.jadual).length === 60);
    await siap();
    let A = await jejak(page);
    sama([A.tetapan, A.mintaIzin, A.jadual.some(n => n.tepat)], [0, 1, false], 'Dijadualkan secara anggaran, tetapan tidak dibuka');
    sama(A.jadual.map(n => n.at).sort()[0], tsSolat('WLY01', 2026, 10, 10, 'asr') * 1000, 'Azan pertama');
    // Buka semula app dan tukar loceng: masih tiada tetapan
    await page.reload(); await t.ada('#azanTepat', /Benarkan/); await siap();
    await t.klik('.pr-bell[data-k="maghrib"]');
    await page.waitForFunction(() => Object.values(window.__app.jadual).length === 60 && !Object.values(window.__app.jadual).some(n => n.title === 'Waktu Maghrib'));
    sama((await jejak(page)).tetapan, 0, 'Tetapan dibuka tanpa diminta');
    // Pengguna menekan butang tetapi tidak membenarkan
    await t.klik('#azanTepat');
    await t.ada('.toast', /^Belum dibenarkan\. Azan tetap berbunyi, mungkin lewat beberapa minit\.$/);
    pastikan(await page.isVisible('#azanTepat'), 'Butang kekal selepas ditolak');
    // Kemudian membenarkan: dijadualkan semula tepat pada waktunya dan butang hilang
    await page.evaluate(() => { window.__app.pengguna = 'benarkan'; });
    await t.klik('#azanTepat');
    await t.ada('.toast', /^Azan akan berbunyi tepat pada waktunya$/);
    A = await jejak(page);
    sama([A.tetapan, A.jadual.length, A.jadual.every(n => n.tepat)], [2, 60, true], 'Penggera tepat');
    pastikan(await page.$eval('#azanTepat', b => b.classList.contains('hidden')), 'Butang hilang selepas dibenarkan');
    await t.ada('#notifSub', /^Aktif untuk zon WLY01\. Tekan loceng/);
    // Kebenaran ditukar terus dalam tetapan telefon: dikesan apabila app dibuka kembali
    await page.evaluate(() => { window.__app.tepat = false; document.dispatchEvent(new Event('visibilitychange')); });
    await t.ada('#notifSub', /mungkin lewat beberapa minit/);
    await page.waitForFunction(() => { const j = Object.values(window.__app.jadual); return j.length === 60 && !j.some(n => n.tepat); });
    // Kebenaran notifikasi ditarik balik: tiada permintaan berulang
    const minta = (await jejak(page)).mintaIzin;
    await page.evaluate(() => { window.__app.izin = 'denied'; window.__app.simpan(); }); await page.reload();
    await t.ada('#notifSub', /^Notifikasi disekat dalam tetapan telefon\./);
    await t.rehat(300);
    A = await jejak(page);
    sama([A.mintaIzin, A.tetapan], [minta, 2], 'Tiada gangguan selepas ditolak');
    // Matikan: semua azan dibatalkan
    await t.klik('#notifBtn'); await t.ada('#notifSub', /^Notifikasi apabila masuk waktu$/);
    await page.waitForFunction(() => !Object.keys(window.__app.jadual).length);
  } },
  { kumpulan: K, nama: 'App Android: penggera tepat dibenarkan, dan peringatan haul tidak dibatalkan oleh azan atau membuka tetapan', storan: { bl_azanNotif: true, bl_pfSyariahCfg: { haul: '2026-01-01', ingatHaul: true, ingatSC: false } }, langkah: async (t, page) => {
    await masa(page); await senyap(page); await appAsli(page);
    await t.buka('#solat');
    await page.waitForFunction(() => Object.keys(window.__app.jadual).length === 61);
    let A = await jejak(page);
    sama([A.tetapan, A.jadual.filter(n => n.tepat).length, A.jadual.filter(n => n.id === 7300001).map(n => n.tepat)], [0, 60, [false]], 'Azan tepat, haul anggaran');
    pastikan(await page.$eval('#azanTepat', b => b.classList.contains('hidden')), 'Butang tidak perlu');
    // Tanpa kebenaran: haul, azan dan notifikasi serta-merta tidak membuka tetapan
    await page.evaluate(() => { window.__app.tepat = false; window.__app.simpan(); }); await page.reload();
    await t.ada('#azanTepat', /Benarkan/);
    await page.evaluate(() => Notify.show('Amaran harga', 'BTC'));
    await t.rehat(300);
    A = await jejak(page);
    sama([A.tetapan, A.jadual.some(n => n.id === 7300001)], [0, true], 'Tetapan tidak dibuka dan haul kekal');
  } },
  { kumpulan: K, nama: 'App iPhone: azan dijadualkan tanpa butang penggera tepat', langkah: async (t, page) => {
    await masa(page); await senyap(page); await appAsli(page, { platform: 'ios' });
    await t.buka('#solat'); await t.klik('#notifBtn');
    await page.waitForFunction(() => Object.keys(window.__app.jadual).length === 60);
    await t.ada('#notifSub', /^Aktif untuk zon WLY01\. Tekan loceng/);
    sama(await page.$$eval('#azanTepat', x => x.length), 0, 'Butang Android pada iPhone');
  } },

  { kumpulan: K, nama: 'Waktu Solat: notifikasi latar belakang (Web Push) didaftar, mengikut zon dan loceng, diuji dan dibatalkan', langkah: async (t, page) => {
    await masa(page); await senyap(page); await pushPalsu(page);
    await page.context().grantPermissions(['notifications']);
    globalThis.__azan = [];
    await t.buka('#solat');
    pastikan(await page.evaluate(() => !!(window.AzanPush && AzanPush.sokong())), 'Web Push sepatutnya disokong');
    // Hidupkan peringatan: langganan didaftar dengan zon dan kelima-lima waktu
    await t.klik('#notifBtn');
    await t.ada('#notifSub', /^Aktif untuk zon anda, termasuk apabila Ar-Rushd ditutup\.$/);
    let langgan = globalThis.__azan.filter(x => x.path === '/langgan');
    sama(langgan.length, 1, 'Satu pendaftaran');
    sama([langgan[0].badan.zon, langgan[0].badan.solat, langgan[0].badan.endpoint.startsWith('https://fcm.googleapis.com/'), Object.keys(langgan[0].badan.keys).sort()], ['WLY01', 31, true, ['auth', 'p256dh']], 'Badan /langgan');
    sama(await page.evaluate(() => window.__panggil), [['subscribe', true]], 'userVisibleOnly diminta');
    pastikan(globalThis.__azan.some(x => x.path === '/kunci'), 'Kunci VAPID tidak diambil');
    // Butang uji
    await t.ada('#notifUji', /Hantar notifikasi ujian/);
    await t.klik('#notifUji');
    await t.ada('.toast', /^Notifikasi ujian dihantar/);
    pastikan(globalThis.__azan.some(x => x.path === '/uji' && x.badan.endpoint.includes('ujian-endpoint')), 'Ujian tidak dihantar');
    // Loceng Subuh dimatikan: daftar semula dengan 30 (tanpa bit Subuh)
    await t.klik('.pr-bell[data-k="fajr"]');
    await tungguAzan(page, a => a.filter(x => x.path === '/langgan').length === 2, 'daftar semula selepas loceng');
    sama(globalThis.__azan.filter(x => x.path === '/langgan')[1].badan.solat, 30, 'Subuh dimatikan = 30');
    // Tukar zon
    await page.selectOption('#zoneSel', 'JHR02');
    await tungguAzan(page, a => a.filter(x => x.path === '/langgan').length === 3, 'daftar semula selepas tukar zon');
    sama(globalThis.__azan.filter(x => x.path === '/langgan')[2].badan.zon, 'JHR02', 'Zon baharu');
    sama(await page.evaluate(() => window.__panggil.filter(x => x === 'unsubscribe').length), 0, 'Langganan yang sama digunakan semula, bukan dilanggan semula');
    // Matikan peringatan: langganan dibatalkan di pelayan dan pelayar
    await t.klik('#notifBtn');
    await t.ada('#notifSub', /^Notifikasi apabila masuk waktu$/);
    await tungguAzan(page, a => a.some(x => x.path === '/batal'), 'batal');
    sama(globalThis.__azan.find(x => x.path === '/batal').badan.endpoint.startsWith('https://fcm.googleapis.com/'), true, 'Badan /batal');
    // Pelayar dinyahlanggan selepas pelayan menjawab /batal, jadi ia boleh tiba sesaat kemudian
    await page.waitForFunction(() => window.__panggil.includes('unsubscribe'), null, { timeout: 8000, polling: 50 }).catch(() => { throw new Error('Pelayar tidak dinyahlanggan selepas /batal'); });
    pastikan(await page.$eval('#notifUji', e => e.classList.contains('hidden')), 'Butang uji sepatutnya tersembunyi');
  } },

  { kumpulan: K, nama: 'Waktu Solat: bandar luar negara tidak mendaftar Web Push dan diberi penjelasan', langkah: async (t, page) => {
    await masa(page); await senyap(page); await pushPalsu(page);
    await page.context().grantPermissions(['notifications']);
    globalThis.__azan = [];
    await t.buka('#solat');
    // Zon luar Malaysia (GL): notifikasi latar belakang tidak disokong, dengan penjelasan
    await page.evaluate(() => { localStorage.setItem('bl_zone', '"GL"'); localStorage.setItem('bl_solatCity', JSON.stringify({ name: 'London', country: 'United Kingdom', lat: 51.50853, lon: -0.12574, tz: 'Europe/London' })); localStorage.setItem('bl_azanNotif', 'true'); });
    await page.reload(); await page.waitForSelector('#notifBtn');
    await t.ada('#notifSub', /^Notifikasi hanya semasa laman dibuka\. Notifikasi latar belakang hanya untuk zon Malaysia\.$/);
    sama(globalThis.__azan.filter(x => x.path === '/langgan').length, 0, 'Tiada pendaftaran untuk zon luar negara');
  } },

  { kumpulan: K, nama: 'Waktu Solat: iPhone yang belum dipasang ke Skrin Utama diberi panduan', langkah: async (t, page) => {
    await masa(page); await senyap(page); await pushPalsu(page, { iPhone: true });
    await page.context().grantPermissions(['notifications']);
    globalThis.__azan = [];
    await t.buka('#solat');
    await t.klik('#notifBtn');
    await t.ada('#notifSub', /^Di iPhone, pasang Ar-Rushd ke Skrin Utama dahulu/);
    await page.waitForTimeout(800);
    sama(globalThis.__azan.filter(x => x.path === '/langgan').length, 0, 'Tiada pendaftaran sebelum dipasang');
  } },

  { kumpulan: K, nama: 'Takwim Siswa: hari Jumaat dicetak merah', langkah: async (t, page) => {
    await masa(page, '2026-10-09T09:00:00+08:00');
    await t.buka('#utama');
    await t.ada('#tkBulan', /^Jumaat$/); await t.ada('#tkHari', /^9$/); await t.ada('#tkEdisi', /^Edisi 282 · 2026$/);
    pastikan(await page.$('.tk-date.jumaat'), 'Jumaat tidak ditanda');
  } },

  { kumpulan: K, nama: 'Solat: ayat hari ini dimuat penuh daripada sumber, dan hanya rujukan jika sumber gagal', langkah: async (t, page) => {
    await masa(page);
    await t.buka('#solat');
    await t.ada('#inspire .in-ayat .ref', /^Surah .+, ayat \d+ · Tafsir Pimpinan Ar-Rahman$/);
    await t.ada('#inspire .in-ayat .ar', /\S/); await t.ada('#inspire .in-ayat .tr', /\S/);
    pastikan(/^#ibadah\/quran\/\d+\/\d+$/.test(await page.$eval('#inspire a', a => a.getAttribute('href'))), 'Pautan ayat');
    await page.evaluate(() => Object.keys(localStorage).filter(k => /ayat2?-/.test(k)).forEach(k => localStorage.removeItem(k)));
    await blok(page, /api\.alquran\.cloud|api\.quran\.com|cdn\.jsdelivr\.net/);
    await page.reload();
    await t.ada('#inspire .in-ayat', /^Surah .+, ayat \d+\s*Teks ayat memerlukan internet/);
    sama(await page.$$eval('#inspire .ar, #inspire .tr', l => l.length), 0, 'Tiada maksud ditulis sendiri');
  } },

  { kumpulan: K, nama: 'Utama: pelaburan haram, 11 jenis dengan dalil yang dimuat apabila dibuka dan pautan Fiqh', langkah: async (t, page) => {
    await masa(page);
    await t.buka('#utama');
    // Bahagian ini terletak tepat sebelum surat pengasas "Daripada pelajar, untuk semua bangsa"
    pastikan(await page.$eval('.hr-blok', s => s.nextElementSibling && s.nextElementSibling.matches('.founders')), 'Bahagian haram tidak terletak sebelum pengasas');
    sama(await page.$$eval('.hr-item', x => x.length), 11, 'Bilangan jenis haram');
    sama(await page.$$eval('#hrAsas li b', x => x.map(b => b.textContent)), ['Riba', 'Maisir', 'Gharar', 'Batil'], 'Empat punca');
    // Teks ayat dan hadis belum dimuat sebelum dibuka
    sama(await page.$eval('.hr-item[data-hr="riba"] .hr-live', b => b.innerHTML), '', 'Ayat dimuat terlalu awal');
    await page.locator('.hr-item[data-hr="riba"] > summary').scrollIntoViewIfNeeded();
    await t.klik('.hr-item[data-hr="riba"] > summary');
    await t.ada('.hr-item[data-hr="riba"] [data-hr-ayah="2:275"] .hr-tr', /dirasuk Syaitan/);
    await t.ada('.hr-item[data-hr="riba"] [data-hr-ayah="2:275"] .hr-src-top b', /^Surah Al-Baqarah \(2:275\)$/);
    await t.ada('.hr-item[data-hr="riba"] [data-hr-hadis="m1598"] .hr-tr', /cursed the accepter of interest/);
    sama(await page.$eval('.hr-item[data-hr="riba"] [data-hr-hadis="m1598"] .link-btn', a => a.href), 'https://sunnah.com/muslim:1598', 'Pautan hadis');
    sama(await page.$eval('.hr-item[data-hr="riba"] .hr-lanjut', a => a.getAttribute('href')), '#ibadah/fiqh/muamalat/riba', 'Pautan Fiqh');
    // Fatwa forex dipaparkan dengan pautan sumber asal
    await t.klik('.hr-item[data-hr="forex"] > summary');
    await t.ada('.hr-item[data-hr="forex"] .hr-col:last-child', /kali ke-98/);
    // Setiap pautan Fiqh menuju masalah yang wujud
    const masalah = await page.evaluate(() => FiqhData.MASALAH.filter(m => m.bab === 'muamalat').map(m => m.k));
    const pautan = await page.$$eval('.hr-lanjut', x => x.map(a => a.getAttribute('href').split('/').pop()));
    pautan.forEach(k => pastikan(masalah.includes(k), `Pautan Fiqh tidak wujud: ${k}`));
    await tiadaLimpahan(page);
  } },

  /* ====================== Ibadah ====================== */
  { kumpulan: K, nama: 'Ibadah: hab 16 jubin dengan tarikh Hijri, jubin Kiblat dan laluan tidak sah', lebar: 1280, langkah: async (t, page) => {
    await masa(page);
    await t.buka('#ibadah');
    const h = hijriOf(2026, 10, 10);
    await t.ada('#ibHub .eyebrow', new RegExp(`^Sabtu, 10 Oktober 2026 · ${hStr(h)}$`));
    sama(await page.$$eval('.ib-tile', x => x.length), 16, 'Bilangan jubin');
    await t.ada('.ib-tile[href="#ibadah/kalendar"] .cal', new RegExp(`^${h.d}RAk$`));
    await t.klik('.ib-tile[href="#ibadah/kiblat"]');
    await page.waitForFunction(() => location.hash === '#solat');
    await lompat(page, '#ibadah/tiada-panel');
    await page.waitForFunction(() => location.hash === '#ibadah');
    // Paparan dikemas kini selepas peralihan halaman (View Transition) selesai, bukan serta-merta apabila hash berubah
    await page.waitForFunction(() => document.querySelector('#ibPanel').classList.contains('hidden'), null, { timeout: 5000 })
      .catch(() => pastikan(false, 'Panel tidak disembunyikan'));
    await tiadaLimpahan(page);
  } },

  { kumpulan: K, nama: 'Al-Quran: 114 surah, carian, juz, bacaan Al-Ikhlas, penanda dan salin ayat', langkah: async (t, page) => {
    await masa(page); await senyap(page);
    await t.buka('#ibadah/quran');
    await page.waitForFunction(() => document.querySelectorAll('#qListBox .q-row').length === 114);
    await t.ada('#qListBox .q-row:first-child', /^\s*1Al-FatihahMakkiyah · 7 ayatٱلْفَاتِحَةِ\s*$/);
    for (const [q, n] of [['yasin', ['Yasin']], ['36', ['Yasin']], ['taubat', ['At-Taubah']], ['ikhlas', ['Al-Ikhlas']]]) {
      await t.isi('#qFind', q);
      sama(await page.$$eval('#qListBox .q-row b', x => x.map(b => b.textContent)), n, `Carian "${q}"`);
    }
    await t.isi('#qFind', 'zzzz');
    await t.ada('#qListBox', /^Tiada surah sepadan\.$/);
    // Juz: 30 baris, Juz 30 bermula An-Naba' ayat 1
    await t.klik('[data-qtab="juz"]');
    sama(await page.$$eval('#qListBox .q-row', x => x.length), 30, 'Bilangan juz');
    await t.ada('#qListBox .q-row:last-child', /Juz 30Bermula An-Naba' ayat 1/);
    // Bacaan Al-Ikhlas: Bismillah sebagai kepala surah, bukan dalam ayat 1
    await lompat(page, '#ibadah/quran/112');
    await t.ada('#qReader .q-hero h2', /^Al-Ikhlas$/);
    await t.ada('#qReader .q-hero p:not(.q-ar-big)', /^Sincerity · Makkiyah · 4 ayat$/);
    sama(await page.$$eval('.ayah', x => x.length), 4, 'Bilangan ayat');
    pastikan(await page.$('.q-basm'), 'Bismillah kepala surah tiada');
    await t.ada('#ay-1 .ay-ar', /^قُلْ هُوَ/);
    await t.ada('#ay-1 .ay-ms', /^Katakanlah \(wahai Muhammad\)/);
    await t.ada('.q-nav', /Al-Masad.*Al-Falaq/);
    // Audio bacaan tidak dapat dimuat (cdn.islamic.network 503): cuba 64 kbps, kemudian mesej dan pemain ditutup
    const audio = []; page.on('request', r => { if (/cdn\.islamic\.network/.test(r.url())) audio.push(r.url().split('/audio/')[1]); });
    await t.klik('#qReader [data-play="112"]');
    await t.ada('.toast', /^Audio tidak dapat dimainkan\.$/);
    sama(audio, ['128/ar.alafasy/6222.mp3', '64/ar.alafasy/6222.mp3'], 'Audio ayat 1 (nombor global 6222)');
    pastikan(await page.$eval('#qMini', m => m.classList.contains('hidden')), 'Pemain mini tidak ditutup');
    // Penanda dan salin
    await t.klik('[data-bm="2"]');
    await t.ada('.toast', /^Penanda disimpan$/);
    sama((await storan(page, 'bl_qBm')).map(b => [b.s, b.a]), [[112, 2]], 'Penanda disimpan');
    const s = await salin(page, '[data-copy="1"]');
    await t.ada('.toast', /^Disalin$/);
    pastikan(s.includes('قُلْ هُوَ') && s.includes('Katakanlah') && s.endsWith('(Al-Ikhlas 112:1)'), `Teks disalin: ${s}`);
    // Al-Fatihah: Bismillah ialah ayat 1, tiada kepala surah
    await lompat(page, '#ibadah/quran/1');
    await t.ada('#qReader .q-hero h2', /^Al-Fatihah$/);
    sama(await page.$$eval('.ayah', x => x.length), 7, 'Ayat Al-Fatihah');
    pastikan(!(await page.$('.q-basm')), 'Al-Fatihah tidak sepatutnya ada kepala Bismillah');
    await t.ada('#ay-1 .ay-ar', /^بِسْمِ/);
    // Senarai penanda
    await lompat(page, '#ibadah/quran');
    await t.klik('[data-qtab="bm"]');
    await t.ada('#qListBox', /^Al-IkhlasAyat 2$/);
    await t.klik('[data-qtab="surah"]');
    await tiadaLimpahan(page);
  } },

  { kumpulan: K, nama: 'Al-Quran: luar talian, Cuba lagi melalui sandaran Quran.com, dan surah tersimpan tanpa internet', langkah: async (t, page) => {
    await masa(page);
    await blok(page, /api\.alquran\.cloud/);
    await blok(page, /api\.quran\.com/);
    await t.buka('#ibadah/quran');
    await t.ada('#qListBox', /Senarai surah perlukan sambungan internet kali pertama\./);
    await lompat(page, '#ibadah/quran/112');
    await t.ada('#qReader', /Surah ini belum disimpan dalam peranti\./);
    // Quran.com kembali: Cuba lagi memuatkan surah melalui sumber sandaran
    await page.unroute(/api\.quran\.com/);
    await t.klik('[data-retry]');
    await t.ada('#qReader .q-hero h2', /^Al-Ikhlas$/);
    sama(await page.$$eval('.ayah', x => x.length), 4, 'Ayat daripada Quran.com');
    await t.ada('#ay-1 .ay-ms', /^Katakanlah \(wahai Muhammad\): "\(Tuhanku\) ialah Allah Yang Maha Esa;$/);   // nota kaki <sup> dibuang
    await lompat(page, '#ibadah/quran');
    await page.waitForFunction(() => document.querySelectorAll('#qListBox .q-row').length === 114);
    // Semua sumber terputus semula: surah yang pernah dibuka masih boleh dibaca daripada storan peranti
    await blok(page, /api\.quran\.com/);
    await page.reload();
    await lompat(page, '#ibadah/quran/112');
    sama(await page.$$eval('.ayah', x => x.length), 4, 'Surah tersimpan dibaca tanpa internet');
  } },

  { kumpulan: K, nama: 'Tasbih: kira hingga 33, sasaran, tukar zikir, set semula dan simpanan', langkah: async (t, page) => {
    await masa(page);
    await t.buka('#ibadah/tasbih');
    await t.ada('#tsOf', /^daripada 33$/);
    // 33 ketukan pantas berturut-turut
    await page.click('#tsBtn', { clickCount: 33, delay: 5 });
    await t.ada('#tsCount', /^33$/);
    await t.ada('.toast', /^33 kali\. Alhamdulillah\.$/);
    await t.ada('#tsToday', /^33$/); await t.ada('#tsTotal', /^33$/);
    await t.klik('[data-t="99"]'); await t.ada('#tsOf', /^daripada 99$/);
    await t.klik('[data-t="0"]'); await t.ada('#tsOf', /^tekan untuk mengira$/);
    await t.klik('[data-z="1"]');
    await t.ada('#tsAr', /^الْحَمْدُ لِلَّهِ$/); await t.ada('#tsCount', /^0$/); await t.ada('#tsTotal', /^33$/);
    await t.klik('#tsBtn'); await t.klik('#tsBtn');
    await t.ada('#tsCount', /^2$/);
    await t.klik('#tsReset'); await t.ada('#tsCount', /^0$/);
    await page.reload();
    await t.ada('#tsTotal', /^35$/); await t.ada('#tsToday', /^35$/); await t.ada('#tsAr', /^الْحَمْدُ لِلَّهِ$/);
  } },

  { kumpulan: K, nama: 'Kalendar Islam, tarikh penting dan Tukar Tarikh (termasuk tarikh Hijri tidak wujud)', langkah: async (t, page) => {
    await masa(page);
    await t.buka('#ibadah/kalendar');
    await t.ada('.cal-hero h2', new RegExp(`^${hStr(hijriOf(2026, 10, 10))}$`));
    const h1 = hijriOf(2026, 10, 1), h2 = hijriOf(2026, 10, 31);
    await t.ada('#calTitle', new RegExp(`^Oktober 2026${HIJRI_M[h1.m - 1]} – ${HIJRI_M[h2.m - 1]} ${h2.y}H$`));
    sama(await page.$$eval('#calGrid .cal-d', x => [x.length, x.findIndex(d => d.classList.contains('today')) + 1, x.filter(d => d.classList.contains('fri')).map(d => +d.querySelector('b').textContent)]), [31, 10, [2, 9, 16, 23, 30]], 'Grid Oktober');
    await t.klik('[data-cal="1"]');
    await t.ada('#calTitle', /^November 2026/);
    // Tarikh penting seterusnya: mengikut takwim JAKIM
    const ev = [[7, 27, 'Israk dan Mikraj'], [8, 15, 'Nisfu Syaaban'], [9, 1, 'Awal Ramadan']], jangka = [];
    for (let i = 0; jangka.length < 3; i++) { const d = new Date(Date.UTC(2026, 9, 10 + i)), h = hijriOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), e = ev.find(([m, dd]) => m === h.m && dd === h.d); if (e) jangka.push(`${e[2]}|${i} hari lagi`); }
    sama(await page.$$eval('#calEvents .ev-row', rs => [rs.length, ...rs.slice(0, 3).map(r => `${r.querySelector('.q-main b').textContent}|${r.querySelector('.ev-left').textContent}`)]), [10, ...jangka], 'Tarikh penting');
    // Tukar tarikh
    await lompat(page, '#ibadah/tukar');
    await t.isi('#tkG', '2026-03-21');
    await t.ada('#tkGOut b', /^1 Syawal 1447H$/);
    await t.isi('#tkHd', '1'); await t.pilih('#tkHm', '9'); await t.isi('#tkHy', '1447');
    await t.ada('#tkHOut b', /^Khamis, 19 Februari 2026$/);
    // 30 Syawal 1447 tiada (Syawal 1447 hanya 29 hari dalam takwim JAKIM)
    await t.isi('#tkHd', '30'); await t.pilih('#tkHm', '10');
    await t.ada('#tkHOut', /^Tarikh ini tiada dalam bulan tersebut\.$/);
    // Tarikh sebelum takwim JAKIM yang tersedia: Umm al-Qura
    await t.isi('#tkG', '2020-05-24');
    await t.ada('#tkGOut b', /^1 Syawal 1441H$/);
    // Pelarasan +1 hari dalam Tetapan
    await lompat(page, '#ibadah/tetapan');
    await t.klik('[data-adj="1"]');
    await t.ada('.toast', /^Tarikh Hijri dilaraskan$/);
    await lompat(page, '#ibadah');
    await t.ada('#ibHub .eyebrow', new RegExp(`· ${hStr(hijriOf(2026, 10, 11))}$`));
  } },

  { kumpulan: K, nama: 'Kalkulator Zakat: fitrah, nisab simpanan dan saham, haul, input negatif dan simpanan', lebar: 1280, langkah: async (t, page) => {
    await masa(page);
    await t.buka('#ibadah/zakat');
    await t.isi('#zfN', '4'); await t.isi('#zfR', '7');
    await t.ada('#zfOut', /^RM28\.00$/);
    await t.isi('#zsS', '20000');
    await t.ada('#zsNote', /^Masukkan harga emas untuk mengira nisab \(85 gram\)\.$/);
    // Nisab = 85 g x RM400 = RM34,000
    await t.isi('#zsG', '400');
    await t.ada('#zsOut', /^RM0\.00$/);
    await t.ada('#zsNote', /^Belum cukup nisab RM34,000\.00\. Tiada zakat simpanan\.$/);
    await t.ada('#zvNote', /^Masukkan nilai saham untuk mengira\.$/);
    // Simpanan + saham + dividen = RM35,500 melebihi nisab
    await t.isi('#zsV', '15000'); await t.isi('#zsD', '500');
    await t.ada('#zsOut', /^RM500\.00$/);
    await t.ada('#zvOut', /^RM387\.50$/);
    await t.ada('#zsNote', /^Simpanan sahaja belum cukup nisab, tetapi bersama saham jumlahnya melebihi nisab RM34,000\.00\./);
    await t.ada('#zvNote', /^Jumlah simpanan dan saham RM35,500\.00 melebihi nisab RM34,000\.00\./);
    // Haul: mula 10 Okt 2025 (18 Rabiulakhir 1447) cukup haul 18 Rabiulakhir 1448
    await t.isi('#zhS', '2025-10-10');
    await t.ada('#zhOut', /Mula10 Okt 2025 · 18 Rabiulakhir 1447H/);
    await t.ada('#zhOut', /Cukup haul30 Sep 2026 · 18 Rabiulakhir 1448H/);
    await t.ada('#zhOut', /Sudah cukup haul 10 hari lalu\. Kira dan bayar zakat/);
    await t.isi('#zhS', '2026-01-15');
    await t.ada('#zhOut', /\d+ hari lagi$/);
    // Nombor negatif tidak menghasilkan jumlah negatif
    await t.isi('#zfN', '-2');
    await t.ada('#zfOut', /^RM0\.00$/);
    await t.isi('#zfN', '4');
    await page.reload();
    await lompat(page, '#ibadah/zakat');
    sama(await page.$eval('#zsG', e => e.value), '400', 'Harga emas disimpan');
    await t.ada('#zfOut', /^RM28\.00$/); await t.ada('#zvOut', /^RM387\.50$/);
  } },

  { kumpulan: K, nama: 'Doa & Zikir, Asmaul Husna, Galeri kad, Panduan Haji/Umrah dan Bantuan', langkah: async (t, page) => {
    await masa(page);
    await t.buka('#ibadah/doa');
    sama(await page.$$eval('.doa-cat', x => x.length), 12, 'Kategori doa');
    await t.isi('#doaFind', 'makan');
    sama(await page.$$eval('.doa-cat:not(.hidden)', x => x.map(c => [c.dataset.cat, c.open])), [['makan', true]], 'Carian "makan"');
    await t.isi('#doaFind', 'zzzz');
    sama(await page.$$eval('.doa-cat:not(.hidden)', x => x.length), 0, 'Carian tanpa hasil');
    await t.isi('#doaFind', '');
    sama(await page.$eval('.doa a.link-btn', a => a.getAttribute('href')), '#ibadah/quran/2/255', 'Pautan Ayat Kursi');
    await page.$eval('.doa-cat[data-cat="tidur"]', d => { d.open = true; });
    pastikan((await salin(page, '.doa-cat[data-cat="tidur"] [data-copytext]')).split('\n').length >= 3, 'Doa disalin tanpa rumi/maksud');
    await t.ada('.toast', /^Disalin$/);
    await lompat(page, '#ibadah/asma');
    sama(await page.$$eval('.asma', x => x.length), 99, 'Bilangan Asmaul Husna');
    await t.isi('#asmaFind', 'razzaq');
    sama(await page.$$eval('.asma:not(.hidden) b', x => x.map(b => b.textContent)), ['Ar-Razzaq'], 'Carian Ar-Razzaq');
    await lompat(page, '#ibadah/haji'); sama(await page.$$eval('.steps li', x => x.length), 7, 'Langkah haji');
    await lompat(page, '#ibadah/umrah'); sama(await page.$$eval('.steps li', x => x.length), 6, 'Langkah umrah');
    await lompat(page, '#ibadah/bantuan'); sama(await page.$$eval('.faq details', x => x.length), 6, 'Soalan lazim');
    await lompat(page, '#ibadah/galeri');
    await page.waitForFunction(() => { const i = [...document.querySelectorAll('#galGrid img')]; return i.length > 10 && i.every(x => x.src.startsWith('data:image/jpeg')); });
    const d = await muatTurun(page, '[data-gal="0"]');
    sama(d.suggestedFilename(), 'ar-rushd-1.png', 'Nama fail kad');
    await t.ada('.toast', /^Kad dimuat turun$/);
  } },

  { kumpulan: K, nama: 'App Android: kad galeri disimpan sebagai PNG penuh', langkah: async (t, page) => {
    await appAsli(page); await t.buka('#ibadah/galeri');
    await page.waitForSelector('[data-gal="0"]'); await t.klik('[data-gal="0"]');
    await t.ada('.toast', /^Disimpan dalam telefon: Documents\/Ar-Rushd\/ar-rushd-1-\d{8}-\d{6}\.png\.$/);
    const { data } = await isiFail(page, /^DOCUMENTS.*\.png$/);
    sama([data.toString('latin1', 1, 4), data.readUInt32BE(16), data.readUInt32BE(20), data.toString('latin1', data.length - 8, data.length - 4)], ['PNG', 1080, 1350, 'IEND'], 'PNG lengkap');
    sama((await jejak(page)).turun, 0, 'Muat turun pelayar');
  } },

  { kumpulan: K, nama: 'Panduan Haid: mod uzur menjeda rekod solat; Profil dan Tetapan (tema, padam data)',
    storan: { bl_rekod: { '2026-10-09': ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] }, bl_tasbih: { z: 0, c: 3, target: 33, total: 120, day: '2026-10-10', today: 3 } },
    langkah: async (t, page) => {
      await masa(page); await senyap(page); terima(page);
      await t.buka('#ibadah/haid');
      await t.klik('#uzurBtn');
      await t.ada('.toast', /^Mod uzur diaktifkan$/);
      await t.ada('.uzur .sc-sub', /^Aktif sejak 10 Okt 2026 \(hari ke-1\)\./);
      sama(await page.$eval('#uzurBtn', b => b.getAttribute('aria-checked')), 'true', 'Suis uzur');
      await lompat(page, '#solat');
      await t.ada('#trackerSub', /^Mod uzur aktif\./);
      sama(await page.$$eval('.track-btn', bs => bs.every(b => b.disabled)), true, 'Butang rekod dijeda');
      await t.ada('#streak .num', /^1$/);
      await lompat(page, '#ibadah/haid');
      await t.klik('#uzurBtn');
      await t.ada('.toast', /^Mod uzur dimatikan\. Rekod solat disambung\.$/);
      await t.ada('#ibPanel .list .ev-row', /^10 Okt 2026 hingga 10 Okt 20261 hari$/);
      // Profil
      await lompat(page, '#ibadah/profil');
      sama(await page.$$eval('#ibPanel .stat .v', x => x.map(v => v.textContent)), ['5', '1', '120', '0'], 'Statistik profil');
      await t.isi('#pfName', 'Aminah');
      sama(await storan(page, 'bl_nama'), 'Aminah', 'Nama panggilan');
      // Tetapan: tema gelap dan padam data ibadah
      await lompat(page, '#ibadah/tetapan');
      await t.klik('[data-theme-set="dark"]');
      sama(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'Tema gelap');
      await t.klik('[data-theme-set="auto"]');
      sama(await page.evaluate(() => document.documentElement.dataset.theme || ''), '', 'Tema auto');
      await t.klik('#setWipe');
      await t.ada('.toast', /^Data ibadah dipadam$/);
      sama([await storan(page, 'bl_rekod'), await storan(page, 'bl_tasbih'), await storan(page, 'bl_nama'), await storan(page, 'bl_uzur')], [null, null, null, null], 'Data dipadam');
    } },

  /* ====================== Fiqh dan Tanya AI ====================== */
  { kumpulan: K, nama: 'Fiqh: utama, carian masalah, Riba dengan ayat dan hadis dari sumber, salin rujukan dan cari dalil', langkah: async (t, page) => {
    await masa(page);
    await t.buka('#ibadah/fiqh');
    const bab = await page.evaluate(() => FiqhData.BAB.length);
    sama(await page.$$eval('.fq-bab', x => x.length), bab, 'Kad bab');
    await t.isi('#fqFind', 'riba');
    await t.ada('#fqHits', /Riba/);
    await t.isi('#fqFind', 'qqqqq');
    await t.ada('#fqHits', /^Tiada masalah sepadan/);
    await lompat(page, '#ibadah/fiqh/muamalat/riba');
    await t.ada('.fq-title h2', /^Riba$/);
    await t.ada('.fq-src[data-ayah="2:275"]', /^Surah Al-Baqarah \(2:275\).*Orang-orang yang memakan \(mengambil\) riba/);
    await t.ada('.fq-src[data-hadith="m1598"] .fq-live', /لَعَنَ رَسُولُ اللَّهِ.*cursed the accepter of interest.*Sahih Muslim: Sahih/);
    const s = await salin(page, '[data-fq-copy="riba"]');
    await t.ada('.toast', /^Rujukan disalin$/);
    for (const x of ['Riba', 'Al-Quran 2:275 (https://quran.com/2/275)', 'Sahih Muslim 1598, riwayat Jabir bin Abdullah (https://sunnah.com/muslim:1598)'])
      pastikan(s.includes(x), `Senarai rujukan disalin tiada "${x}"`);
    // Cari dalil terus dari sumber
    await lompat(page, '#ibadah/fiqh');
    await t.isi('#fqDalil', 'a'); await t.klik('[data-fq-ayat]');
    await t.ada('#fqAyat', /^Masukkan sekurang-kurangnya 2 huruf\.$/);
    await t.isi('#fqDalil', 'riba'); await page.press('#fqDalil', 'Enter');
    await t.ada('#fqAyat', /3 ayat mengandungi "riba"/);
    sama(await page.$$eval('.fq-ayat-list .fq-row', x => x.map(a => a.getAttribute('href'))), ['#ibadah/quran/2/275', '#ibadah/quran/2/276', '#ibadah/quran/3/130'], 'Ayat riba');
    await t.isi('#fqDalil', 'forex'); await t.klik('[data-fq-ayat]');
    await t.ada('#fqAyat', /Perkataan "forex" tiada dalam Al-Quran kerana ia istilah moden\. Hukumnya diambil daripada ayat tentang "riba" dan "judi":/);
    pastikan(await page.$('#fqAyat .fq-w'), 'Ayat istilah setara tidak ditanda');
    await tiadaLimpahan(page);
  } },

  { kumpulan: K, nama: 'Fiqh: luar talian, ayat dan hadis gagal dimuat tetapi pautan rujukan kekal', langkah: async (t, page) => {
    await masa(page);
    await blok(page, /api\.alquran\.cloud|api\.quran\.com|cdn\.jsdelivr\.net/);
    await t.buka('#ibadah/fiqh/muamalat/riba');
    await t.ada('.fq-src[data-ayah="2:275"]', /Teks tidak dapat dimuat tanpa internet\. Rujukan di atas tetap boleh dibuka\./);
    sama(await page.$eval('.fq-src[data-ayah="2:275"] a.link-btn', a => a.getAttribute('href')), '#ibadah/quran/2/275', 'Pautan ayat');
    await t.ada('.fq-src[data-hadith="m1598"] .fq-live', /Buka pautan sunnah\.com untuk teks penuh/);
    await lompat(page, '#ibadah/fiqh');
    await t.isi('#fqDalil', 'riba'); await t.klik('[data-fq-ayat]');
    await t.ada('#fqAyat', /Carian ayat perlukan sambungan internet\./);
  } },

  { kumpulan: K, nama: 'Tanya AI: pelayan sebenar tanpa binding RUJUKAN menjawab "Tidak pasti" tanpa huraian', langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    await t.buka('#ibadah/fiqh/tanya');
    await t.isi('#fqAsk', 'abc'); await t.klik('[data-fq-ask]');
    await t.ada('#fqAns', /^Tulis soalan sekurang-kurangnya 5 huruf\.$/);
    const n0 = panggilanAI.length;
    await t.isi('#fqAsk', 'Apakah hukum trading forex secara individu?');
    await page.press('#fqAsk', 'Enter');
    await t.ada('.fq-ai-st', /^Tidak pasti$/, 20000);
    await t.ada('.fq-ai-q', /^Apakah hukum trading forex secara individu\?$/);
    await t.ada('.fq-ai-ans .fq-sum', /^Tiada rujukan muktabar yang dapat disahkan untuk soalan ini\. Sila rujuk Jabatan Mufti negeri anda/);
    pastikan(panggilanAI.length > n0, 'Model AI tidak dipanggil oleh pelayan');
    sama(await page.$$eval('.fq-ai-src, .fq-apa-list, .fq-ai-khilaf', x => x.length), 0, 'Tiada sumber, APA atau khilaf tanpa rujukan sah');
    pastikan(!(await page.$eval('[data-fq-ask]', b => b.disabled)), 'Butang Tanya kekal dinyahaktif');
    const s = await salin(page, '[data-fq-copyai]');
    await t.ada('.toast', /^Jawapan disalin$/);
    pastikan(s.startsWith('Soalan: Apakah hukum trading forex secara individu?') && s.trim().endsWith('Dijana oleh Tanya AI Ar-Rushd. Bukan fatwa; semak sumber asal.'), `Jawapan disalin: ${s}`);
    await t.ada('#fqBaki', /^Baki 2 daripada 3 soalan percuma\./);
  } },

  { kumpulan: K, nama: 'Tanya AI: petunjuk soalan bercantum, masa menunggu dan soalan tidak hilang selepas gagal', langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    let lepas, n = 0;
    await tanyaPalsu(page, async r => {
      n++;
      if (n === 1) { await new Promise(ok => { lepas = ok; }); return json(r, 502, { error: 'Tanya AI tidak tersedia buat masa ini.' }); }
      if (n === 2) return r.abort();
      return json(r, 200, {});
    });
    await t.buka('#ibadah/fiqh/tanya');
    const q = 'Boleh saya jamak dan qasar? Bagaimana jika saya ragu tertinggal rukun?';
    await t.isi('#fqAsk', 'Apakah hukum jamak solat?'); await t.ada('#fqPecah', /^$/);
    await t.isi('#fqAsk', q); await t.ada('#fqPecah', /^Soalan ini nampak mengandungi beberapa perkara\./);
    await page.evaluate(() => { FiqhBank.tawaran = () => []; FiqhSoalan.serupa = () => []; });
    await t.klik('[data-fq-ask]');
    await t.ada('#fqStatus', /sehingga satu minit atau lebih/);
    await t.ada('#fqMasa', /^Masa berlalu: \d+ saat$/);
    sama(await page.getAttribute('#fqMasa', 'aria-hidden'), 'true', 'Kiraan saat tidak dibacakan');
    // Keluar dan kembali semasa menunggu: soalan dan masa menunggu dipaparkan semula
    await lompat(page, '#ibadah/fiqh'); await lompat(page, '#ibadah/fiqh/tanya');
    await t.ada('#fqMasa', /^Masa berlalu: \d+ saat$/);
    sama(await page.inputValue('#fqAsk'), q, 'Draf semasa menunggu');
    pastikan(await page.$eval('[data-fq-ask]', b => b.disabled), 'Butang Tanya aktif semasa menunggu');
    lepas();
    await t.ada('#fqAns', /^Tanya AI tidak tersedia buat masa ini\. Tekan Tanya untuk mencuba lagi\. Soalan anda masih ada dalam kotak di atas\.$/);
    sama(await page.inputValue('#fqAsk'), q, 'Soalan kekal selepas ralat pelayan');
    // Muat semula halaman tidak menghilangkan soalan
    await page.reload(); await t.ada('#fqJum', /\d/);
    sama(await page.inputValue('#fqAsk'), q, 'Draf selepas muat semula');
    await page.evaluate(() => { FiqhBank.tawaran = () => []; FiqhSoalan.serupa = () => []; });
    await t.klik('[data-fq-ask]');
    await t.ada('#fqAns', /^Tidak dapat menghubungi Tanya AI\. Semak sambungan internet anda\. Tekan Tanya/);
    await t.klik('[data-fq-ask]');
    await t.ada('#fqAns', /^Jawapan yang diterima tidak lengkap\. Tekan Tanya/);
    sama(await page.inputValue('#fqAsk'), q, 'Soalan kekal selepas jawapan tidak lengkap');
  } },

  { kumpulan: K, nama: 'Tanya AI: jawapan bersumber dengan kad rujukan, gambar muka surat, APA 7 dan butang salin', lebar: 1280, langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    const jaw = jawapanBersumber();
    sama(jaw.sumber.length, 8, 'verify() pelayan: bilangan sumber sah');
    await tanyaPalsu(page, r => json(r, 200, jaw));
    await t.buka('#ibadah/fiqh/tanya');
    await t.isi('#fqAsk', 'Apakah hukum trading forex secara individu?');
    await t.klik('[data-fq-ask]');
    await t.ada('.fq-ai-st', /^8 rujukan, 5 petikan disemak$/);
    await t.ada('.fq-ai-khilaf', /^Perbezaan pendapat/);
    sama(await page.$$eval('.fq-ai-src', x => x.length), 8, 'Kad sumber');
    // Ayat dan hadis dimuat terus daripada sumber
    await t.ada('.fq-ai-src [data-ayah="2:275"]', /Surah Al-Baqarah \(2:275\)/);
    await t.ada('.fq-ai-src[data-hadith="m1598"] .fq-live', /cursed the accepter of interest/);
    // Kitab dengan gambar cetakan archive.org (gagal dimuat di sini) dan kitab tanpa gambar (teks Shamela)
    const kad = async re => page.evaluateHandle(src => [...document.querySelectorAll('.fq-ai-src')].find(x => new RegExp(src).test(x.textContent)), re.source);
    const minhaj = await kad(/Minhaj al-Talibin/);
    pastikan(/Muka surat 120 dalam cetakan/.test(await minhaj.evaluate(x => x.textContent)), 'Label muka surat cetakan Minhaj');
    pastikan(/Shamela, muka surat 113 · juz 1, hlm\. 142/.test(await minhaj.evaluate(x => x.textContent)), 'Halaman Shamela dan cetakan Minhaj');
    await page.waitForFunction(() => /Gambar muka surat tidak dapat dimuat/.test(document.querySelector('#fqAns').textContent));
    const fath = await kad(/Teks digital Shamela, halaman 150/);
    pastikan(await fath.evaluate(x => !!x && /والربا حرام/.test(x.querySelector('.fq-page-teks.ar').textContent)), 'Teks halaman Shamela Fath al-Qarib');
    await t.ada('#fqAns', /Sesetengah halaman kitab di atas belum mempunyai gambar muka surat cetakan yang disahkan/);
    // Artikel Mufti Selangor dan dokumen JAKIM
    const mufti = await kad(/Fatwa · Selangor/);
    pastikan(await mufti.evaluate(x => !!x && /Buka laman Mufti/.test(x.textContent) && /Petikan sepadan dengan teks sumber/.test(x.textContent)), 'Kad artikel Mufti');
    sama(await page.$$eval('.fq-ai-src .link-btn[href*="/halaman/jakim/57.jpg"]', x => x.length), 1, 'Pautan gambar muka surat JAKIM');
    // APA 7: satu blok setiap kad dan senarai rujukan mengikut abjad
    sama(await page.$$eval('.fq-ai-src .fq-apa', x => x.length), 8, 'Blok APA setiap sumber');
    await t.ada('#fqApaH', /^Senarai rujukan \(APA 7\)$/);
    const senarai = await page.$$eval('.fq-apa-list .fq-apa-ref', x => x.map(p => p.textContent));
    sama(senarai.map(s => s.split(/[.(]/)[0].trim()), ['Al-Ghazzi, M', 'Jabatan Kemajuan Islam Malaysia', 'Jabatan Mufti Negeri Selangor', 'Jabatan Mufti Negeri Selangor', 'Muslim ibn al-Hajjaj', 'Al-Nawawi, Y', 'Al-Quran al-Karim', 'Ar-Rushd'], 'Susunan senarai rujukan');
    pastikan(senarai.includes('Al-Nawawi, Y. S. (n.d.). Minhaj al-talibin. Al-Maktabah al-Shamilah. https://shamela.ws/book/12096'), `Rujukan Minhaj: ${senarai.join(' | ')}`);
    pastikan(senarai.includes('Jabatan Mufti Negeri Selangor. (2023, May 10). Hukum forex secara individu. https://www.muftiselangor.gov.my/fatwa/hukum-forex-individu'), 'Rujukan laman Mufti');
    pastikan(await page.$$eval('.fq-apa-list i', x => x.length) === 8, 'Tajuk karya tidak dicondongkan');
    // Salin rujukan dan petikan dalam teks (Minhaj ialah sumber ke-5)
    sama(await salin(page, '[data-fq-apa="4"]'), 'Al-Nawawi, Y. S. (n.d.). Minhaj al-talibin. Al-Maktabah al-Shamilah. https://shamela.ws/book/12096', 'Rujukan disalin');
    await t.ada('.toast', /^Rujukan APA 7 disalin$/);
    sama(await salin(page, '[data-fq-apa-teks="4"]'), '(Al-Nawawi, n.d., Vol. 1, p. 142)', 'Petikan dalam teks');
    await t.ada('.toast', /^Petikan dalam teks disalin$/);
    sama(await salin(page, '[data-fq-apa-teks="2"]'), '(Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan, 2012, as cited in Jabatan Mufti Negeri Selangor, n.d.)', 'Petikan sumber kedua');
    sama((await salin(page, '[data-fq-apa-semua]')).split('\n'), senarai, 'Senarai penuh disalin');
    await t.ada('.toast', /^Senarai rujukan APA 7 disalin$/);
    const s = await salin(page, '[data-fq-copyai]');
    pastikan(s.includes('Rujukan:') && s.includes('Senarai rujukan (APA 7):') && s.includes('"perdagangan pertukaran mata wang asing'), 'Jawapan penuh disalin');
    await tiadaLimpahan(page);
  } },

  ...[390, 1280].map(lebar => ({ kumpulan: K, nama: `Tanya AI: perbandingan empat mazhab dengan muka surat kitab (${lebar} px)`, lebar, langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    await page.route('https://archive.org/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    const jaw = jawapanMazhab(); await tanyaPalsu(page, r => json(r, 200, jaw));
    await t.buka('#ibadah/fiqh/tanya');
    await t.isi('#fqAsk', 'Adakah batal wuduk jika menyentuh isteri selepas mandi?'); await page.evaluate(() => { FiqhBank.cari = () => []; }); await t.klik('[data-fq-ask]');
    await t.ada('#fqBandingH', /^Perbandingan mazhab$/);
    // Susunan tetap, label teks, kitab, muka surat dan gambar di bawah mazhab yang betul
    sama(await page.$$eval('.fq-banding-b h4', x => x.map(e => e.textContent.trim())), ["Mazhab Syafi'i", 'Mazhab Hanafi', 'Mazhab Maliki', 'Mazhab Hanbali'], 'Susunan mazhab');
    await t.ada('#fqMz-syafii', /Batal jika tanpa lapik\..*Fath al-Qarib.*juz 1, hlm\. 40.*Muka surat 25 dalam cetakan/s);
    await t.ada('#fqMz-hanafi', /Tidak batal, dengan syahwat atau tidak\..*Kitab Contoh Hanafi.*Muka surat 12 dalam cetakan/s);
    await t.ada('#fqMz-maliki', /Kitab Contoh Maliki.*Teks digital Shamela, halaman 5/s);
    sama(await page.$eval('#fqMz-hanafi img', i => [i.getAttribute('src'), i.alt]), ['https://archive.org/download/contoh/page/n12.jpg', 'Muka surat 12 dalam cetakan, Kitab Contoh Hanafi, Mazhab Hanafi'], 'Gambar kitab Hanafi');
    // Tiada muka surat: dinyatakan dengan jelas, dan pandangan rekaan tidak sampai ke pelayar
    await t.ada('#fqMz-hanbali', /Belum ada muka surat kitab mazhab Hanbali yang dijumpai dan disahkan untuk soalan ini\./);
    pastikan(!(await t.teks('#fqAns')).includes('rekaan'), 'Pandangan tanpa petikan dipaparkan');
    await t.ada('.fq-banding .note', /bukan untuk memilih pendapat yang paling mudah.*rujuk Jabatan Mufti negeri anda/);
    // Senarai rujukan: utama dahulu, kemudian mazhab lain; setiap kad kitab berlabel, gambar tidak diulang dalam keadaan terbuka
    sama(await page.$$eval('.fq-ai-ans h3.fq-sec', x => x.map(e => e.textContent)), ['Perbandingan mazhab', 'Rujukan', 'Rujukan mazhab lain', 'Senarai rujukan (APA 7)'], 'Tajuk bahagian');
    sama(await page.$$eval('.fq-ai-src .fq-ai-kepala .fq-mz', x => x.map(e => e.textContent)), ["Mazhab Syafi'i", 'Mazhab Hanafi', 'Mazhab Maliki'], 'Label kad rujukan');
    sama(await page.$$eval('.fq-ai-src details[open]', x => x.length), 0, 'Muka surat berulang');
    const kotak = () => page.$$eval('.fq-banding-b', x => x.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.right)]; }));
    const k0 = await kotak();
    pastikan(k0.every(k => k[1] === k0[0][1]) && k0[1][0] >= k0[0][2], `Kad tidak sebaris: ${JSON.stringify(k0)}`);
    if (lebar === 390) {
      // Telefon: kad seterusnya kelihatan di tepi, dan butang mazhab membawa ke kadnya
      pastikan(k0[1][0] < 390, 'Kad kedua tidak kelihatan');
      await page.focus('[data-fq-mz="maliki"]'); await page.keyboard.press('Enter');
      await page.waitForFunction(() => { const r = document.querySelector('#fqMz-maliki').getBoundingClientRect(); return r.left >= 0 && r.left < 60; });
    } else pastikan(k0[3][2] <= 1280 && !(await page.isVisible('.fq-banding-nav')), 'Empat lajur di desktop');
    const s = await salin(page, '[data-fq-copyai]');
    for (const x of ["- Mazhab Syafi'i: Batal jika tanpa lapik. (Fath al-Qarib al-Mujib, juz 1, hlm. 40 · Shamela 21)", '- Mazhab Hanbali: belum ada muka surat kitab yang disahkan']) pastikan(s.includes(x), `Salinan tiada "${x}": ${s}`);
    await tiadaLimpahan(page);
  } })),

  { kumpulan: K, nama: 'Tanya AI: jawapan lama tanpa medan mazhab, dan perpustakaan kitab mengikut mazhab', langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    const jaw = jawapanBersumber(); delete jaw.mazhab; for (const s of jaw.sumber) delete s.mazhab;
    await tanyaPalsu(page, r => json(r, 200, jaw));
    await t.buka('#ibadah/fiqh/tanya');
    await t.isi('#fqAsk', 'Apakah hukum trading forex secara individu?'); await t.klik('[data-fq-ask]');
    await t.ada('.fq-ai-st', /^8 rujukan, 5 petikan disemak$/);
    sama(await page.$$eval('.fq-banding', x => x.length), 0, 'Tiada bahagian perbandingan bagi jawapan lama');
    sama(await page.$$eval('.fq-ai-src .fq-mz', x => x.map(e => e.textContent)), ["Mazhab Syafi'i", "Mazhab Syafi'i"], 'Mazhab daripada ID kitab Shamela');
    await lompat(page, '#ibadah/fiqh'); await t.ada('.fq-pustaka h3', /^Mazhab Syafi'i\d+ kitab$/);
    // Setiap kitab dipaparkan sekali, di bawah mazhab dalam metadatanya
    const [papar, sah] = await page.evaluate(() => [[...document.querySelectorAll('.fq-pustaka')].flatMap(s => [...s.querySelectorAll('.fq-kitab b')].map(b => `${s.querySelector('.fq-mz').className.split('fq-mz-')[1]}|${b.textContent}`)).sort(),
      Object.values(FiqhData.KITAB).map(b => `${b.lvl === 'Hadis hukum' ? 'hadis' : b.mazhab || (b.banding ? 'banding' : 'syafii')}|${b.name}`).sort()]);
    sama(papar, sah, 'Kitab mengikut mazhab');
    await tiadaLimpahan(page);
  } },

  { kumpulan: K, nama: 'Tanya AI: ralat pelayan, tiada sambungan dan butang aktif semula', langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    let mod = 'ralat';
    await tanyaPalsu(page, r => mod === 'ralat' ? json(r, 502, { error: 'Tanya AI tidak tersedia buat masa ini.' }) : r.abort('internetdisconnected'));
    await t.buka('#ibadah/fiqh/tanya');
    await t.isi('#fqAsk', 'Bolehkah solat jamak dan qasar jika pulang hari?');
    await t.klik('[data-fq-ask]');
    await t.ada('#fqAns .note', /^Tanya AI tidak tersedia buat masa ini\. Tekan Tanya untuk mencuba lagi\. Soalan anda masih ada dalam kotak di atas\.$/);
    pastikan(!(await page.$eval('[data-fq-ask]', b => b.disabled)), 'Butang Tanya tidak aktif semula');
    mod = 'putus';
    await t.klik('[data-fq-ask]');
    await t.ada('#fqAns .note', /^Tidak dapat menghubungi Tanya AI\. Semak sambungan internet anda\. Tekan Tanya untuk mencuba lagi\. Soalan anda masih ada dalam kotak di atas\.$/);
  } },

  { kumpulan: K, nama: 'Tanya AI: tetamu mesti log masuk, dan soalan sedia ada dijawab dengan dalil tanpa AI', premium: false, langkah: async (t, page) => {
    await masa(page);
    const minta = []; page.on('request', r => { if (r.url().includes('/tanya')) minta.push(r.url()); });
    await t.buka('#ibadah/fiqh/tanya');
    await t.ada('#fqBaki', /^Log masuk untuk bertanya\. Setiap akaun mendapat 3 soalan percuma\. Log masuk$/);
    await t.ada('[data-fq-ask]', /^Log masuk untuk bertanya$/);
    await t.isi('#fqAsk', 'Adakah boleh pakai jam emas untuk lelaki?'); await t.klik('[data-fq-ask]');
    await t.tunggu('#akaunDlg[open]'); await t.klik('#akaunDlg .ak-x');
    sama(await page.inputValue('#fqAsk'), 'Adakah boleh pakai jam emas untuk lelaki?', 'Soalan kekal selepas tetingkap log masuk');
    // Cadangan semasa menaip, dengan ejaan lain; jawapan dan dalil dipaparkan
    await t.isi('#fqAsk', 'forex islamic account swap free halal ke');
    await t.ada('#fqSerupa .fq-soal:first-child', /^Adakah forex halal jika menggunakan akaun Islamik tanpa swap\?$/);
    await t.klik('#fqSerupa .fq-soal:first-child');
    await t.ada('.fq-ai-st', /^Jawapan sedia ada$/);
    await t.ada('.fq-ai-ans .fq-sum', /^Akaun tanpa swap hanya menghilangkan satu sebab/);
    await t.ada('.fq-ai-ans .fq-refs', /Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan kali ke-98/);
    // Soalan yang sama tepat dijawab terus melalui butang Tanya
    await t.isi('#fqAsk', 'bolehkah membeli emas secara ansuran'); await t.klik('[data-fq-ask]');
    await t.ada('.fq-ai-ans .fq-sum', /^Tidak boleh\. Parameter Pelaburan Emas/);
    sama(await page.$$eval('#fqSerupa .fq-soal', x => x.length) >= 1, true, 'Cadangan');
    // Bab dan senarai soalan
    sama(await page.$$eval('#fqSenarai .fq-soal', x => x.length), 9, 'Lapan soalan dan butang tunjuk lagi');
    await t.klik('[data-fq-lagi]');
    pastikan(await page.$$eval('#fqSenarai [data-fq-soal]', x => x.length) > 20 && !(await page.$('[data-fq-lagi]')), 'Semua soalan dipaparkan');
    await t.klik('[data-fq-bab="solat"]');
    await t.ada('#fqSenarai .fq-soal:first-child', /^Siapakah yang wajib menunaikan solat lima waktu\?$/);
    await t.klik('#fqSenarai .fq-soal:nth-child(3)');
    await t.ada('.fq-ai-ans .fq-sum', /^Berdosa jika dilakukan tanpa uzur/);
    sama(minta, [], 'Permintaan ke pelayan Tanya AI');
    await tiadaLimpahan(page);
  } },

  { kumpulan: K, nama: 'Bank soalan: carian, bab, cadangan, jawapan dengan dalil dan salin, tanpa log masuk atau AI', premium: false, langkah: async (t, page) => {
    await masa(page);
    await page.route('https://archive.org/download/x/page/**', r => r.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }));
    const ai = []; page.on('request', r => { if (r.url().includes('siswacap.my/tanya')) ai.push(r.url()); });
    await t.buka('#ibadah/fiqh/tanya');
    // Cadangan semasa menaip di Tanya AI
    await t.isi('#fqAsk', 'pelanggan bawa kucing dalam e-hailing');
    await t.ada('#fqSerupa .fq-bank-baris', /^Adakah saya perlu menyucikan tempat duduk itu\?Saya memandu e-hailing dan pelanggan membawa <b>kucing<\/b>/);
    // Butang Tanya: soalan serupa ditawarkan dahulu tanpa AI; soalan lain, atau "Tetap tanya AI", meneruskan ke log masuk
    // Padanan sebahagian sahaja kekal sebagai cadangan: butang Tanya terus ke Tanya AI (log masuk)
    await t.isi('#fqAsk', 'pelanggan membawa kucing dalam e-hailing');
    await t.klik('[data-fq-ask]'); await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape');
    sama(await page.$$eval('.fq-tawar', x => x.length), 0, 'Padanan sebahagian tidak ditawarkan');
    await t.isi('#fqAsk', 'pelanggan e-hailing bwk kucing peliharaan, kena sucikan tempat duduk ke');
    await t.klik('[data-fq-ask]');
    await t.ada('.fq-tawar', /Soalan serupa sudah dijawab oleh jabatan mufti[\s\S]*kucing[\s\S]*Tetap tanya AI/);
    sama(await page.$$eval('.fq-tawar .fq-bank-baris', x => [x.length, x[0].getAttribute('href').startsWith('#ibadah/fiqh/soalan/')]), [1, true], 'Tawaran memaut ke jawapan');
    sama(await page.$$eval('.fq-tawar .fq-bank-konteks b', x => x.length), 0, 'HTML dilepaskan dalam tawaran');
    await tiadaLimpahan(page);
    await t.klik('.fq-tawar [data-fq-lanjut]'); await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape');
    // Singkatan difahami, dan hanya soalan dengan keadaan yang sama ditawarkan (terlupa, bukan sengaja)
    await t.isi('#fqAsk', 'mkn masa posa sbb terlupa blh ke'); await t.klik('[data-fq-ask]');
    await t.ada('.fq-tawar .fq-bank-baris', /^Hukum makan ketika puasa kerana terlupa/);
    sama(await page.$$eval('.fq-tawar .fq-bank-baris', x => x.length), 1, 'Hanya soalan yang sama keadaannya ditawarkan');
    // Soalan yang sudah ada jawapannya dalam app ditawarkan bersama, dan dibuka terus tanpa AI
    await t.isi('#fqAsk', 'mcm mana cara mandi wajib'); await t.klik('[data-fq-ask]');
    await t.ada('.fq-tawar', /Soalan serupa sudah ada jawapannya[\s\S]*Bagaimana cara mandi wajib\?/);
    await t.klik('.fq-tawar [data-fq-soal]'); await t.ada('#fqAns .fq-ai-q', /^Bagaimana cara mandi wajib\?$/);
    // Keadaan tidak dinyatakan: tiada tawaran, terus ke Tanya AI (log masuk)
    await t.isi('#fqAsk', 'apa hukum makan ketika puasa di sekolah'); await t.klik('[data-fq-ask]');
    await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape');
    sama(await page.$$eval('.fq-tawar', x => x.length), 0, 'Tiada tawaran apabila keadaan berbeza');
    await t.klik('.fq-bank-cta');
    await t.ada('#fbJumlah', /^28 soal jawab dan fatwa yang ditulis oleh jabatan mufti\./);
    // Bab solat dahulu, 20 baris dan butang tunjuk lagi
    sama(await page.$$eval('#fbSenarai .fq-bank-baris', x => x.length), 20, 'Baris pertama');
    await t.klik('[data-fb-lagi]');
    sama(await page.$$eval('#fbSenarai .fq-bank-baris', x => x.length), 25, 'Semua baris bab');
    await t.klik('[data-fb-bab="haji"]'); await t.ada('#fbSenarai', /^Tiada soalan dalam bab ini\.$/);
    await t.isi('#fbCari', 'zzz tiada'); await t.ada('#fbSenarai', /^Tiada soalan yang sepadan dengan "zzz tiada"/);
    await t.isi('#fbCari', 'smbhyg jamak kat ofis bhgn'); await t.ada('#fbSenarai .fq-bank-baris', /^Hukum solat jamak di pejabat bahagian/);
    await t.isi('#fbCari', 'kucing e-hailing'); await t.ada('#fbSenarai', /^1 soalan sepadan/);
    await tiadaLimpahan(page);
    // Teks luar dilepaskan (tiada HTML), dan jawapan panjang memaut ke laman asal
    await t.klik('#fbSenarai .fq-bank-baris');
    await t.ada('.fq-bank-tanya', /membawa <b>kucing<\/b> peliharaan/);
    sama(await page.$$eval('.fq-bank-tanya b', x => x.length), 0, 'HTML dilepaskan');
    await t.ada('.fq-bank .btn', /^Baca jawapan penuh/);
    sama(await page.$eval('.fq-bank .btn', a => a.href), SOAL_SEL[0], 'Laman asal');
    // Jawapan tanpa petikan kitab: bab berkaitan, dengan penjelasan bahawa ia bukan sumber jawapan
    await t.ada('.fq-bank', /Bab berkaitan dalam kitab: Najis dan cara menyucikannya[\s\S]*Ia bukan sumber jawapan mufti\.[\s\S]*Al-Fiqh al-Manhaji/);
    sama(await page.$$eval('.fq-bank-kitab', x => x.length), 1, 'Hanya halaman yang tajuknya disahkan');
    // Kembali: carian kekal
    await page.goBack(); await t.ada('#fbSenarai', /^1 soalan sepadan/);
    sama(await page.inputValue('#fbCari'), 'kucing e-hailing', 'Carian kekal');
    await t.klik('[data-fb-bab="solat"]'); await t.klik('#fbSenarai .fq-bank-baris');
    await t.ada('.fq-bank h2', /^Hukum solat jamak di pejabat bahagian \d+$/);
    await t.ada('.fq-bank', /Pejabat Mufti Wilayah Persekutuan, 23 Mei 2025/);
    await t.ada('.fq-bank-isi', /^Hukum menjamak solat sebelum memulakan perjalanan/);
    await t.ada('.fq-bank .fq-ar', /الطُّهُورُ/);
    await t.ada('.fq-bank-ayat', /Al-Baqarah, ayat 275/);
    await t.ada('.fq-bank', /Riwayat Muslim \(223\)[\s\S]*Al-Majmu' Syarh al-Muhazzab, 3\/413/);
    // Muka surat kitab yang dipetik: gambar cetakan dari archive.org
    await t.ada('.fq-bank-kitab', /^Al-Majmu' Syarh al-Muhazzab[\s\S]*Kitab ini disebut dalam jawapan\. Cetakan: Dar al-Fikr\./);
    sama(await page.$eval('.fq-bank-kitab .fq-page-img', i => i.getAttribute('src')), 'https://archive.org/download/x/page/n30_w800.jpg', 'Gambar muka surat kitab');
    await t.klik('[data-fb-salin]'); await t.ada('.toast', /Jawapan disalin/);
    pastikan((await page.evaluate(() => navigator.clipboard.readText())).includes('Sumber: Pejabat Mufti Wilayah Persekutuan (2025-05-23), https://www.muftiwp.gov.my/ms/'), 'Sumber disalin');
    await tiadaLimpahan(page);
    await lompat(page, '#ibadah/fiqh/soalan/tiada'); await t.ada('#view-ibadah .note', /^Soalan tidak dijumpai\.$/);
    sama(ai, [], 'Permintaan AI');
  } },

  { kumpulan: K, nama: 'Bank soalan: pelayan gagal dan cuba semula', langkah: async (t, page) => {
    let gagal = true;
    await page.route('https://fiqh.siswacap.my/soalan', r => gagal ? r.abort('internetdisconnected') : r.fallback());
    await t.buka('#ibadah/fiqh/soalan');
    await t.ada('#fbSenarai .note', /^Tidak dapat menghubungi pelayan\. Semak sambungan internet anda\.$/);
    gagal = false; await t.klik('[data-fb-semula]');
    await t.ada('#fbJumlah', /^28 soal jawab/);
  } },

  { kumpulan: K, nama: 'Soalan sedia ada: setiap soalan berpaut pada masalah dan fatwa yang wujud, tiada pendua, dan carian menemuinya', langkah: async (t, page) => {
    await t.buka('#ibadah/fiqh/tanya');
    const r = await page.evaluate(async () => {
      await FiqhSoalan.muat();
      const D = FiqhData, S = FiqhSoalan.S, k = new Set(D.MASALAH.map(m => m.k)), n = q => q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      return { jum: S.length, rosak: S.filter(s => !(s.b ? FiqhBank.BAB[s.bab] && s.b.length && s.b.every(([id, t]) => /^[a-z]{2,12}-[a-z0-9]{14}$/.test(id) && t) : k.has(s.m)) || s.f.some(f => !D.F[f]) || !s.q.endsWith('?') || !/\.$/.test(s.j)).map(s => s.q),
        pendua: S.length - new Set(S.map(s => n(s.q))).size, tiada: [...k].filter(x => !S.some(s => s.m === x)),
        carian: S.filter(s => !FiqhSoalan.cari(s.q).includes(s)).map(s => s.q),
        luar: ['lelaki wajib mandi lepas haid ke', 'air kencing bayi perempuan', 'isteri boleh pukul suami', 'constructor', 'boleh ke'].filter(q => FiqhSoalan.cari(q).length) };
    });
    pastikan(r.jum >= 1400, `Bilangan soalan: ${r.jum}`);
    sama([r.rosak, r.pendua, r.tiada, r.carian], [[], 0, [], []], 'Semakan soalan sedia ada');
    sama(r.luar, [], 'Soalan luar tidak dipadankan');
  } },

  { kumpulan: K, nama: 'Tanya AI: 3 soalan bagi setiap akaun dikira oleh pelayan, kemudian Premium ditawarkan', premium: false, langkah: async (t, page) => {
    await masa(page); await masukTanya(page);
    await t.buka('#ibadah/fiqh/tanya');
    await t.ada('#fqBaki', /^Baki 3 daripada 3 soalan percuma\. 20 sehari, RM15 sebulan$/);
    for (let i = 1; i <= 3; i++) {
      await t.isi('#fqAsk', `Soalan ujian akaun nombor ${i}?`); await t.klik('[data-fq-ask]');
      await t.ada('.fq-ai-q', new RegExp(`nombor ${i}\\?$`), 20000);
      await t.ada('#fqBaki', i < 3 ? new RegExp(`^Baki ${3 - i} daripada 3`) : /^Kesemua 3 soalan percuma telah digunakan\./);
    }
    const n = panggilanAI.length;
    await t.isi('#fqAsk', 'Soalan ujian akaun nombor empat?'); await t.klik('[data-fq-ask]');
    await t.ada('#fqAns .note', /^Anda telah menggunakan kesemua 3 soalan percuma.*Langgan Premium/);
    // Memadam data pelayar tidak memulangkan soalan
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await t.ada('#fqBaki', /^Kesemua 3 soalan percuma telah digunakan\./);
    sama(panggilanAI.length, n, 'Panggilan AI selepas had');
  } },

];

/* Klik dan pilih dengan had masa pendek dan nama pemilih dalam mesej ralat, supaya kegagalan cepat dikesan */
const sedia = (t, page) => ({ ...t,
  // Elemen dibawa ke tengah skrin dahulu: bar tab bawah boleh menutup butang di hujung skrin dan melambatkan klik
  klik: async sel => {
    // Locator (bukan pemegang elemen) mencari semula butang jika panel dilukis semula semasa halaman bertukar
    try { const el = page.locator(sel).first(); await el.waitFor({ timeout: 8000 }); await el.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }), null, { timeout: 8000 }); await el.click({ timeout: 8000 }); }
    catch (e) { throw new Error(`klik ${sel}: ${e.message.split('\n')[0]}`); }
  },
  pilih: (sel, v) => page.selectOption(sel, v, { timeout: 8000 }).catch(e => { throw new Error(`pilih ${sel}: ${e.message.split('\n')[0]}`); }) });
// UJI_UKUR=1: cetak langkah yang mengambil masa lebih 250 ms (untuk mencari kes yang perlahan)
const ukur = (t, page) => { if (!process.env.UJI_UKUR) return sedia(t, page); const x = sedia(t, page), t0 = Date.now(); let l = t0;
  return Object.fromEntries(Object.entries(x).map(([n, f]) => [n, async (...a) => { const r = await f(...a); const now = Date.now(); if (now - l > 250) console.log(`   ${now - l}ms ${n} ${String(a[0]).slice(0, 60)}`); l = now; return r; }])); };
export default KES.map(k => ({ ...k, langkah: (t, page) => k.langkah(ukur(t, page), page) }));
