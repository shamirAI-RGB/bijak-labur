/* Bina halaman waktu solat mengikut negeri (waktu-solat/<negeri>.html dan waktu-solat/index.html) daripada data/solat,
   supaya waktu sebulan berada dalam HTML sendiri dan boleh ditemui melalui enjin carian.
   node scripts/bina-solat-negeri.mjs                       # bulan semasa (waktu Malaysia)
   node scripts/bina-solat-negeri.mjs --tarikh 2026-12-25   # seolah-olah dijalankan pada tarikh itu
   Dijalankan oleh .github/workflows/solat-data.yml selepas scripts/fetch-solat.mjs.

   Mulai 25 hari bulan, bulan depan turut dimasukkan bagi negeri yang datanya lengkap, supaya halaman tidak lapuk pada 1 hari bulan
   sementara aliran kerja (yang boleh lewat beberapa jam) belum berjalan.
   Data bulan semasa yang tiada, tidak lengkap atau tidak munasabah: halaman negeri itu tidak ditulis semula (halaman lama kekal dengan
   nama bulannya) dan skrip keluar dengan kod 1. Satu nilai terpencil yang jelas silap dalam sumber (cth. Asar 2:50 antara 3:50 dan 3:50)
   digantikan dengan tanda sempang dan nota, bukan dibetulkan sendiri. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { SUMBER_JAKIM } from './solat-jakim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LAMAN = 'https://siswacap.my';
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const HARI3 = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];
const HIJRI = ['Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jamadilawal', 'Jamadilakhir', 'Rejab', 'Syaaban', 'Ramadan', 'Syawal', 'Zulkaedah', 'Zulhijjah'];
const WAKTU = [['fajr', 'Subuh'], ['syuruk', 'Syuruk'], ['dhuhr', 'Zohor'], ['asr', 'Asar'], ['maghrib', 'Maghrib'], ['isha', 'Isyak']];
/* Julat munasabah di Malaysia sepanjang tahun (minit dari tengah malam, UTC+8) */
const JULAT = { fajr: [250, 390], syuruk: [330, 465], dhuhr: [700, 825], asr: [880, 1020], maghrib: [1055, 1190], isha: [1125, 1260] };
/* Istiwa (tengah hari suria) bagi longitud tertentu, minit dari tengah malam UTC+8, tepat kepada kira-kira satu minit.
   Zohor mesti hampir dengannya; data yang tersasar zon waktu, walaupun setengah jam, ditolak. */
function istiwa(iso, lon) {
  const n = Math.round((Date.parse(iso) - Date.parse(iso.slice(0, 4) + '-01-01')) / 864e5) + 1, B = 2 * Math.PI * (n - 81) / 364;
  return 720 + 4 * (120 - lon) - (9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B));
}

/* Nota setiap negeri: kawasan yang mudah tersilap zon. Setiap nama tempat mesti berada dalam daerah zon yang disebut. */
const NEGERI = {
  Johor: { slug: 'johor', mufti: 'johor', nota: ['Pulau Aur dan Pulau Pemanggil di Laut China Selatan mempunyai zon sendiri (JHR01), berasingan daripada Mersing di tanah besar (JHR02).', 'Iskandar Puteri dan Pasir Gudang terletak dalam daerah Johor Bahru, jadi kedua-duanya mengikut JHR02.'] },
  Kedah: { slug: 'kedah', mufti: 'kedah', nota: ['Alor Setar terletak dalam daerah Kota Setar (KDH01), dan Sungai Petani dalam daerah Kuala Muda (KDH02).', 'KDH07 hanya untuk puncak Gunung Jerai. Penduduk di kaki gunung mengikut zon daerah masing-masing, contohnya Yan (KDH02).'] },
  Kelantan: { slug: 'kelantan', mufti: 'kelantan', nota: ['Mukim Chiku mengikut KTN01, sedangkan bahagian lain Gua Musang (daerah Galas dan Bertam) mengikut KTN02 bersama Jeli dan Lojing.'] },
  Melaka: { slug: 'melaka', mufti: 'melaka', nota: ['Melaka ialah satu zon. Waktu di Bandaraya Melaka, Alor Gajah dan Jasin adalah sama.'] },
  'Negeri Sembilan': { slug: 'negeri-sembilan', mufti: 'nsembilan', nota: ['Seremban dan Port Dickson berkongsi zon NGS03. Nilai terletak dalam daerah Seremban, jadi ia juga mengikut NGS03.'] },
  Pahang: { slug: 'pahang', mufti: 'pahang', nota: ['Tiga kawasan di sekitar Bentong mudah tersilap: bandar Bentong dalam PHG04, Genting Sempah, Janda Baik dan Bukit Tinggi dalam PHG05, manakala Genting Highlands dalam PHG06 bersama Cameron Highlands dan Bukit Fraser.', 'Rompin mempunyai zon sendiri (PHG07), dan Pulau Tioman ialah PHG01.'] },
  Perak: { slug: 'perak', mufti: 'perak', nota: ['Ipoh, Batu Gajah dan Kampar mengikut PRK02, tetapi Seri Iskandar mengikut PRK05 bersama Lumut dan Teluk Intan.', 'PRK07 hanya untuk Bukit Larut. Bandar Taiping di kakinya mengikut PRK06.'] },
  Perlis: { slug: 'perlis', mufti: 'perlis', nota: ['Perlis ialah satu zon. Waktu di Kangar, Arau dan Padang Besar adalah sama.'] },
  'Pulau Pinang': { slug: 'pulau-pinang', mufti: 'ppinang', nota: ['Pulau Pinang ialah satu zon. Bahagian pulau dan Seberang Perai, termasuk George Town dan Butterworth, mengikut waktu yang sama.'] },
  Sabah: { slug: 'sabah', mufti: 'sabah', nota: ['Sandakan dan Tawau masing-masing dibahagikan kepada timur dan barat. Bandar Sandakan dalam SBH01, dan Bandar Tawau dalam SBH04.', 'SBH06 hanya untuk Gunung Kinabalu. Ranau dan Kota Belud di sekitarnya mengikut SBH07 bersama Kota Kinabalu.'] },
  Sarawak: { slug: 'sarawak', mufti: 'sarawak', nota: ['Kuching mengikut SWK08, tetapi Samarahan di sebelahnya mengikut SWK07 bersama Serian.', 'SWK09 ialah zon khas untuk Kampung Patarikan sahaja.'] },
  Selangor: { slug: 'selangor', mufti: 'selangor', nota: ['Petaling Jaya dan Subang Jaya terletak dalam daerah Petaling, manakala Kajang dan Bangi dalam Hulu Langat. Semuanya mengikut SGR01, sama seperti Shah Alam.', 'Klang mempunyai zon lain (SGR03) walaupun bersebelahan dengan Shah Alam.'] },
  Terengganu: { slug: 'terengganu', mufti: 'terengganu', nota: ['Kerteh dan Chukai terletak dalam daerah Kemaman, jadi kedua-duanya mengikut TRG04 bersama Dungun.'] },
  'Wilayah Persekutuan': { slug: 'wilayah-persekutuan', mufti: 'wp', paparan: 'Kuala Lumpur, Putrajaya dan Labuan', nota: ['Kuala Lumpur dan Putrajaya berkongsi satu zon (WLY01). Labuan terletak di luar pantai Sabah, jadi waktunya jauh lebih awal walaupun ketiga-tiganya Wilayah Persekutuan.'] }
};
/* Tempat yang mewakili zon dalam ayat perbandingan; mesti wujud dalam senarai daerah zon itu, jika tidak nama pertama digunakan */
const WAKIL = { JHR01: 'Pulau Aur', KTN01: 'Kota Bharu', NGS03: 'Seremban', PHG02: 'Kuantan', PHG03: 'Temerloh', PHG05: 'Janda Baik', PHG07: 'Rompin', PRK01: 'Tanjung Malim', PRK02: 'Ipoh', PRK03: 'Grik', PRK05: 'Teluk Intan', PRK06: 'Taiping',
  SBH01: 'Bandar Sandakan', SWK03: 'Bintulu', SWK06: 'Sri Aman', SWK07: 'Samarahan', SWK09: 'Kampung Patarikan', SGR01: 'Shah Alam' };

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dua = n => String(n).padStart(2, '0');
const angka = ['kosong', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'lapan', 'sembilan'];
const senarai = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' dan ' + a.at(-1);
/* Cap masa Unix -> [tarikh ISO, minit dari tengah malam] waktu Malaysia (UTC+8 sepanjang tahun, termasuk Sabah dan Sarawak) */
const my = ts => { const d = new Date((ts + 8 * 3600) * 1000); return [d.toISOString().slice(0, 10), d.getUTCHours() * 60 + d.getUTCMinutes()]; };
const jam12 = m => `${Math.floor(m / 60) % 12 || 12}:${dua(m % 60)}`;
const jamAyat = m => `${jam12(m)} ${m < 720 ? 'pagi' : m < 840 ? 'tengah hari' : m < 1140 ? 'petang' : 'malam'}`;
const namaBulan = ym => `${BULAN[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
/* Kesilapan ejaan dan huruf besar dalam senarai zon asal */
const kemas = d => d.replace(/\s+,/g, ',').replace(/Higlands/g, 'Highlands').replace(/SELURUH NEGERI (.+)/, (_, n) => 'Seluruh negeri ' + n.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()))
  .replace('Gemas Johor', 'Gemas (Johor)').replace('Sg. ', 'Sungai ').replace('Kg ', 'Kampung ').replace(' Dan ', ' dan ').replace(', (Mukim', ' (Mukim').trim();

/** Baca dan sahkan satu zon untuk satu bulan. Sebarang keraguan = ralat, kecuali paling banyak dua nilai terpencil (w[k] = null). */
export function semakZon(kod, ym, j, lon) {
  const salah = m => { throw new Error(`${kod} ${ym}: ${m}`); };
  const [y, m] = ym.split('-').map(Number), had = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (!j || j.zone !== kod) salah(`zon dalam fail ialah ${j && j.zone}`);
  if (j.year !== y || j.month_number !== m) salah(`fail ini untuk ${j.month_number}/${j.year}`);
  if (!Array.isArray(j.prayers) || j.prayers.length !== had) salah(`${j.prayers ? j.prayers.length : 0} hari, sepatutnya ${had}`);
  const minit = (i, k) => j.prayers[i] && Number.isInteger(j.prayers[i][k]) ? my(j.prayers[i][k])[1] : null;
  const terpencil = (i, k) => {
    const a = minit(i - 1, k), b = minit(i, k), c = minit(i + 1, k);
    return a != null && b != null && c != null && Math.abs(a - c) <= 4 && Math.abs(b - a) > 3 && Math.abs(b - c) > 3;
  };
  const semalam = {};
  let buang = 0;
  return j.prayers.map((p, i) => {
    if (p.day !== i + 1) salah(`hari ke-${i + 1} bertanda ${p.day}`);
    const iso = `${ym}-${dua(p.day)}`, w = {};
    let lepas = -1;
    for (const [k, nama] of WAKTU) {
      if (!Number.isInteger(p[k])) salah(`${nama} pada ${iso} tiada`);
      const [t, mnt] = my(p[k]);
      if (t !== iso) salah(`${nama} pada ${iso} jatuh pada ${t} waktu Malaysia`);
      if (terpencil(i, k)) { if (++buang > 2) salah('terlalu banyak nilai yang tidak selari'); w[k] = null; continue; }
      if (mnt < JULAT[k][0] || mnt > JULAT[k][1]) salah(`${nama} pada ${iso} ialah ${jam12(mnt)}, di luar julat munasabah`);
      if (mnt <= lepas) salah(`${nama} pada ${iso} tidak selepas waktu sebelumnya`);
      if (k in semalam && Math.abs(mnt - semalam[k]) > 3) salah(`${nama} melompat ${mnt - semalam[k]} minit pada ${iso}`);
      w[k] = lepas = semalam[k] = mnt;
    }
    const beza = w.dhuhr - istiwa(iso, lon);
    if (w.dhuhr != null && !(beza > -4 && beza < 14)) salah(`Zohor pada ${iso} ialah ${jam12(w.dhuhr)}, ${Math.round(beza)} minit dari istiwa`);
    return { d: p.day, iso, dow: new Date(iso + 'T00:00:00Z').getUTCDay(), hijri: p.hijri, imsak: Number.isInteger(p.imsak) ? (p.fajr - p.imsak) / 60 : null, w };
  });
}

/** Hijri.of daripada js/hijri.js (takwim JAKIM), dijalankan di luar pelayar */
function muatHijri(baca) {
  const c = { window: {}, store: { get: (_, d) => d, set() {} }, Intl, Date, Math, Object, parseInt };
  vm.createContext(c);
  vm.runInContext(baca('js/hijri-data.js'), c);
  vm.runInContext(baca('js/hijri.js'), c);
  return iso => c.window.Hijri.of(new Date(iso + 'T04:00:00Z'));
}
function muatMufti(baca) {
  const c = { window: {} };
  c.globalThis = c;
  vm.createContext(c);
  vm.runInContext(baca('js/fiqh-data.js') + ';this.MUFTI = FiqhData.MUFTI;', c);
  return Object.fromEntries(c.MUFTI.map(m => [m.k, { nama: m.by, url: m.laman[0] }]));
}

/* ---------- HTML ---------- */
const kepala = ({ fail, tajuk, perihal, ogTajuk, skrip, ld }) => `<!doctype html>
<html lang="ms">
<head>
  <meta charset="utf-8">
  <!-- Dijana oleh scripts/bina-solat-negeri.mjs daripada data/solat. Jangan sunting terus. -->
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src ${skrip ? "'self'" : "'none'"}; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(tajuk)}</title>
  <meta name="description" content="${esc(perihal)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="${LAMAN}/${fail}">
  <meta name="color-scheme" content="light dark">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Ar-Rushd">
  <meta property="og:title" content="${esc(ogTajuk)}">
  <meta property="og:description" content="${esc(perihal)}">
  <meta property="og:url" content="${LAMAN}/${fail}">
  <meta property="og:image" content="${LAMAN}/images/og-ar-rushd.png">
  <meta property="og:locale" content="ms_MY">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="../favicon.ico" sizes="48x48">
  <link rel="icon" href="../icons/ar-rushd-192.png" type="image/png" sizes="192x192">
  <link rel="icon" href="../icons/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../icons/icon-180.png">
  <link rel="stylesheet" href="../css/style.css">
  <link rel="stylesheet" href="../css/rupa.css">
  <link rel="stylesheet" href="../css/takwim.css">
  <link rel="stylesheet" href="../css/panduan.css">
${skrip ? '  <script src="../js/solat-negeri.js" defer></script>\n' : ''}  <script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': ld }, null, 1).replace(/</g, '\\u003c')}
  </script>
</head>`;
const ldLaluan = laluan => ({ '@type': 'BreadcrumbList', itemListElement: laluan.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
const ldLaman = (fail, name) => ({ '@type': 'WebPage', '@id': `${LAMAN}/${fail}#webpage`, url: `${LAMAN}/${fail}`, name, inLanguage: 'ms-MY', isPartOf: { '@id': `${LAMAN}/#website` } });
const kaki = `    <footer class="pd-kaki">
      <p>Ar-Rushd ialah projek bebas oleh pelajar dan tidak bergabung dengan JAKIM atau mana-mana jabatan mufti.</p>
      <p><a href="/">Ar-Rushd</a> · <a href="../tanya-fiqh.html">Tanya soalan fiqh</a> · <a href="../jadual-uitm.html">Jadual kelas UiTM</a> · <a href="../jadual-uiam.html">Jadual kelas UIAM</a> · <a href="../tentang.html">Tentang kami</a> · <a href="../privacy.html">Dasar privasi</a></p>
    </footer>`;

function jadualBulan(z, ym, baris, hijriOf) {
  return `<table class="ws" data-zon="${z.kod}" data-bulan="${ym}">
          <caption>${namaBulan(ym)}</caption>
          <thead><tr><th scope="col">Tarikh</th><th scope="col" class="hj">Hijri</th>${WAKTU.map(([, n]) => `<th scope="col">${n}</th>`).join('')}</tr></thead>
          <tbody>
${baris.map(r => { const h = hijriOf(r.iso); return `<tr${r.dow === 5 ? ' class="jm"' : ''}><th scope="row"><b>${r.d}</b> ${HARI3[r.dow]}</th><td class="hj">${h.d} ${HIJRI[h.m - 1]}</td>${WAKTU.map(([k]) => `<td>${r.w[k] == null ? '–' : jam12(r.w[k])}</td>`).join('')}</tr>`; }).join('\n')}
          </tbody>
        </table>${baris.flatMap(r => WAKTU.filter(([k]) => r.w[k] == null).map(([, n]) => `
        <p class="pd-kecil">${n} pada ${r.d} ${namaBulan(ym)} tidak dipaparkan kerana nilai dalam data sumber tidak selari dengan hari sebelum dan selepasnya. Rujuk <a href="https://www.e-solat.gov.my/" rel="noopener">e-Solat</a> untuk waktu itu.</p>`)).join('')}`;
}

const arah = (a, b) => a === b ? 'tidak berubah' : `bergerak ${Math.abs(b - a)} minit ${b > a ? 'lebih lewat' : 'lebih awal'}`;
function perbandingan(zon, bulan) {
  const pada = `1 ${namaBulan(bulan)}`, ayat = [];
  if (zon.length > 1) {
    for (const [k, nama] of [['fajr', 'Subuh'], ['maghrib', 'Maghrib']]) {
      const s = zon.map(z => ({ n: z.wakil, m: z.data[bulan][0].w[k] })).sort((a, b) => a.m - b.m), a = s[0], b = s.at(-1);
      ayat.push(a.m === b.m ? `${ayat.length ? `${nama} pula` : `Pada ${pada}, ${nama}`} masuk serentak di semua zon, iaitu ${jamAyat(a.m)}.`
        : `${ayat.length ? `${nama} pula` : `Pada ${pada}, ${nama}`} paling awal ialah ${jamAyat(a.m)} di ${a.n} dan paling lewat ${jamAyat(b.m)} di ${b.n}, beza ${b.m - a.m} minit.`);
    }
  }
  const u = zon.find(z => /Johor Bahru|Kota Setar|Kota Bharu|Seremban|Kuantan|Ipoh|Kota Kinabalu|Kuching|Shah Alam|Kuala Terengganu|Kuala Lumpur/.test(z.wakil)) || zon[0], A = u.data[bulan][0], B = u.data[bulan].at(-1);
  ayat.push(`Dari 1 hingga ${B.d} ${namaBulan(bulan)}, Subuh di ${zon.length > 1 ? u.wakil : 'negeri ini'} ${arah(A.w.fajr, B.w.fajr)} (${jam12(A.w.fajr)} kepada ${jam12(B.w.fajr)}) dan Maghrib ${arah(A.w.maghrib, B.w.maghrib)} (${jam12(A.w.maghrib)} kepada ${jam12(B.w.maghrib)}).`);
  return ayat;
}

/* Nyatakan bulan yang datanya diambil terus daripada e-Solat JAKIM kerana tiada di api.waktusolat.app (medan "sumber" dalam data/solat) */
function ayatSumber(zon, bulan) {
  const jakim = (z, b) => z.data[b].sumber === SUMBER_JAKIM, terus = bulan.filter(b => zon.some(z => jakim(z, b)));
  if (!terus.length) return 'melalui api.waktusolat.app dan';
  if (zon.every(z => bulan.every(b => jakim(z, b)))) return 'terus daripada portal e-Solat JAKIM dan';
  return `melalui api.waktusolat.app dan terus daripada portal e-Solat JAKIM (${zon.every(z => terus.every(b => jakim(z, b))) ? '' : 'sesetengah zon, '}${terus.map(namaBulan).join(' dan ')}), kemudian`;
}
function halamanNegeri(negeri, N, zon, bulan, hijriOf, mufti) {
  const nama = N.paparan || negeri, fail = `waktu-solat/${N.slug}.html`, tempoh = bulan.map(namaBulan).join(' dan ');
  const semua = zon.flatMap(z => bulan.flatMap(b => z.data[b])), imsak10 = semua.every(r => r.imsak === 10);
  const h1 = hijriOf(zon[0].data[bulan[0]][0].iso), h2 = hijriOf(zon[0].data[bulan[0]].at(-1).iso);
  const bil = zon.length === 1 ? 'satu zon' : `${angka[zon.length]} zon`, tajuk = `Waktu solat ${nama}, ${tempoh}`;
  const perihal = `Jadual waktu Subuh, Syuruk, Zohor, Asar, Maghrib dan Isyak ${nama} bagi ${tempoh}, ${zon.length > 1 ? `mengikut ${bil} JAKIM: ${senarai(zon.map(z => z.wakil))}` : 'satu zon JAKIM untuk seluruh negeri'}.`;
  return kepala({ fail, tajuk: `${tajuk} · Ar-Rushd`, ogTajuk: tajuk, perihal, skrip: true,
    ld: [ldLaman(fail, tajuk), ldLaluan([['Ar-Rushd', LAMAN + '/'], ['Waktu solat', LAMAN + '/waktu-solat/'], [nama, `${LAMAN}/${fail}`]])] }) + `
<body>
  <main class="pd lebar">
    <nav aria-label="Laluan" class="eyebrow"><a href="/">Ar-Rushd</a> / <a href="./">Waktu solat</a> / ${esc(nama)}</nav>
    <h1>Waktu solat ${esc(nama)}</h1>
    <p class="lead">${tempoh}. ${zon.length > 1 ? `JAKIM membahagikan ${negeri === nama ? esc(nama) : 'Wilayah Persekutuan'} kepada ${bil}, jadi cari daerah anda dahulu.` : 'Satu jadual untuk seluruh negeri.'}</p>
    <p class="ws-luput" id="wsLuput" hidden>Halaman ini memaparkan ${tempoh} sahaja. Untuk waktu hari ini, <a href="/#solat">buka Waktu Solat</a>.</p>

    <h2 id="wsHari">Pada 1 ${namaBulan(bulan[0])}</h2>
    <ul class="ws-zon">
${zon.map(z => `      <li data-zon="${z.kod}"><div><a class="ws-nama" href="#${z.kod.toLowerCase()}">${esc(z.daerah)}</a> <span class="ws-kod">${z.kod}</span></div><dl>${WAKTU.map(([k, n]) => `<div><dt>${n}</dt><dd>${jam12(z.data[bulan[0]][0].w[k])}</dd></div>`).join('')}</dl></li>`).join('\n')}
    </ul>
    <div class="pd-aksi"><a class="btn" href="/#solat">Buka Waktu Solat</a></div>
    <p class="pd-kecil">Di sana anda boleh memilih zon, melihat kiraan detik ke waktu seterusnya, menghidupkan notifikasi azan dan mencari arah kiblat. Percuma, tanpa akaun.</p>

    <h2>Jadual sebulan</h2>
    <p>${namaBulan(bulan[0])} bersamaan ${h1.d} ${HIJRI[h1.m - 1]}${h1.y !== h2.y ? ` ${h1.y}H` : ''} hingga ${h2.d} ${HIJRI[h2.m - 1]} ${h2.y}H mengikut takwim JAKIM. Hari Jumaat ditandakan dengan warna merah.</p>
${zon.map(z => `    <details class="ws-bulan" id="${z.kod.toLowerCase()}"${zon.length === 1 ? ' open' : ''}>
      <summary><h3>${esc(z.daerah)} <span class="ws-kod">${z.kod}</span></h3></summary>
        ${bulan.map(b => jadualBulan(z, b, z.data[b], hijriOf)).join('\n        ')}
    </details>`).join('\n')}

    <h2>${zon.length > 1 ? 'Beza antara zon' : 'Perubahan sepanjang bulan'}</h2>
    <p>${perbandingan(zon, bulan[0]).map(esc).join(' ')}</p>
    <ul class="butir">
${N.nota.map(t => `      <li>${esc(t)}</li>`).join('\n')}
      <li>${imsak10 ? 'Imsak dalam data ini ialah 10 minit sebelum Subuh.' : 'Data yang kami terima tidak memberi waktu Imsak yang berasingan untuk setiap zon di sini. Untuk Imsak, rujuk takwim rasmi.'}</li>
    </ul>

    <h2>Sumber dan semakan</h2>
    <p>Waktu di atas ialah waktu solat JAKIM mengikut zon, diambil ${ayatSumber(zon, bulan)} ditukar terus kepada waktu Malaysia. Ar-Rushd tidak mengira atau melaraskannya. Jika berbeza dengan pengumuman rasmi, ikut <a href="https://www.e-solat.gov.my/" rel="noopener">portal e-Solat JAKIM</a> atau <a href="${esc(mufti.url)}" rel="noopener">${esc(mufti.nama)}</a>.</p>

    <h2>Negeri lain</h2>
${senaraiNegeri(negeri)}
${kaki}
  </main>
</body>
</html>
`;
}
const senaraiNegeri = kini => `    <ul class="ws-negeri">
${Object.entries(NEGERI).map(([n, x]) => `      <li>${n === kini ? `<b aria-current="page">${esc(x.paparan || n)}</b>` : `<a href="${x.slug}.html">${esc(x.paparan || n)}</a>`}</li>`).join('\n')}
    </ul>`;

function halamanUtama(peta, bulan) {
  const semua = Object.values(peta).flat(), fail = 'waktu-solat/', ym = namaBulan(bulan), tajuk = `Waktu solat Malaysia mengikut negeri dan zon, ${ym}`;
  const s = semua.map(z => ({ z, m: z.data[bulan][0].w.maghrib })).sort((a, b) => a.m - b.m), a = s[0], b = s.at(-1);
  const FAQ = [
    ['Kenapa waktu solat berbeza dalam negeri yang sama?', 'Waktu solat mengikut kedudukan matahari, jadi ia berubah dari timur ke barat dan sedikit dari utara ke selatan. JAKIM mengumpulkan daerah yang berdekatan dalam satu zon supaya satu jadual boleh digunakan di seluruh zon itu.'],
    ['Zon mana yang patut saya ikut semasa bermusafir?', 'Ikut zon tempat anda berada ketika itu, bukan zon rumah anda. Dalam Waktu Solat Ar-Rushd, butang Lokasi saya mencari zon berdasarkan kedudukan peranti.'],
    ['Adakah waktu Sabah dan Sarawak ditulis dalam waktu tempatan?', 'Ya. Seluruh Malaysia menggunakan waktu yang sama (UTC+8). Waktu solat di Sabah dan Sarawak lebih awal kerana matahari terbit dan terbenam lebih awal di sana, bukan kerana jamnya berbeza.'],
    ['Bilakah halaman ini dikemas kini?', 'Setiap bulan. Nama bulan yang diliputi ditulis di bahagian atas setiap halaman negeri. Jika data bulan baharu tidak lengkap, halaman lama dikekalkan dengan nama bulannya, dan bukan diisi dengan anggaran.']
  ];
  return kepala({ fail, tajuk: `${tajuk} · Ar-Rushd`, ogTajuk: tajuk, skrip: false,
    perihal: `Jadual waktu solat ${ym} untuk ${semua.length} zon JAKIM di seluruh Malaysia. Cari negeri dan daerah anda, kemudian buka jadual sebulan.`,
    ld: [ldLaman(fail, tajuk), ldLaluan([['Ar-Rushd', LAMAN + '/'], ['Waktu solat', LAMAN + '/waktu-solat/']]),
      { '@type': 'FAQPage', '@id': `${LAMAN}/${fail}#soalan`, mainEntity: FAQ.map(([q, t]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: t } })) }] }) + `
<body>
  <main class="pd lebar">
    <nav aria-label="Laluan" class="eyebrow"><a href="/">Ar-Rushd</a> / Waktu solat</nav>
    <h1>Waktu solat Malaysia mengikut negeri</h1>
    <p class="lead">Jadual ${ym} untuk ${semua.length} zon JAKIM. Pilih negeri anda, atau cari nama daerah dalam senarai zon di bawah.</p>
${senaraiNegeri('')}
    <div class="pd-aksi"><a class="btn" href="/#solat">Buka Waktu Solat hari ini</a></div>
    <p class="pd-kecil">Kiraan detik, notifikasi azan, arah kiblat dan rekod solat. Percuma, tanpa akaun.</p>

    <h2>Cari zon anda</h2>
    <p>Pada 1 ${ym}, Maghrib paling awal di Malaysia ialah ${jamAyat(a.m)} di ${esc(a.z.wakil)}, ${esc(a.z.negeri)}, dan paling lewat ${jamAyat(b.m)} di ${esc(b.z.wakil)}, ${esc(b.z.negeri)}. Bezanya ${Math.floor((b.m - a.m) / 60)} jam ${(b.m - a.m) % 60} minit, jadi pastikan zon anda betul.</p>
${Object.entries(peta).map(([n, zon]) => `    <h3>${esc(n)}</h3>
    <div class="pd-tbl zon"><table><tbody>
${zon.map(z => `      <tr><th scope="row"><a href="${NEGERI[n].slug}.html#${z.kod.toLowerCase()}">${z.kod}</a></th><td>${esc(z.daerah)}</td></tr>`).join('\n')}
    </tbody></table></div>`).join('\n')}

    <h2 id="soalan">Soalan lazim</h2>
${FAQ.map(([q, t]) => `    <h3>${esc(q)}</h3>\n    <p>${esc(t)}</p>`).join('\n')}

    <p class="pd-kecil">Sumber: waktu solat JAKIM mengikut zon, ${ayatSumber(semua, [bulan]).replace(/,? \w+$/, '')}. Untuk semakan rasmi, rujuk <a href="https://www.e-solat.gov.my/" rel="noopener">portal e-Solat JAKIM</a>.</p>
${kaki}
  </main>
</body>
</html>
`;
}

/** Semua halaman dalam ingatan: { fail: Map(laluan -> html), ralat: [...] }. Negeri yang datanya tidak boleh dipercayai tiada dalam fail,
    dan halaman utama juga ditinggalkan kerana ia merangkumi semua zon. */
export function bina({ tarikh, baca = f => readFileSync(join(ROOT, f), 'utf8'), log = () => {} }) {
  const [y, m, hari] = tarikh.split('-').map(Number), kini = `${y}-${dua(m)}`, depan = m === 12 ? `${y + 1}-01` : `${y}-${dua(m + 1)}`;
  const zones = JSON.parse(baca('data/solat/zones.json')), hijriOf = muatHijri(baca), mufti = muatMufti(baca);
  // Setiap zon yang boleh dipilih dalam laman (js/solat.js) mesti ada, dalam negeri yang sama
  const dikenali = [...baca('js/solat.js').matchAll(/(?:^|`)([A-Z]{3}\d\d)\|([^|\n]+)\|/gm)].map(x => [x[1], x[2]]);
  if (dikenali.length < 50) throw new Error('senarai zon dalam js/solat.js tidak dapat dibaca');
  for (const [k, n] of dikenali) if (!zones.some(z => z.jakimCode === k && z.negeri === n)) throw new Error(`zon ${k} (${n}) tiada dalam zones.json`);
  // Longitud bandar utama setiap zon (ZONE_LL dalam js/solat.js), untuk menyemak Zohor dengan kedudukan matahari
  const lon = Object.fromEntries([...baca('js/solat.js').matchAll(/([A-Z]{3}\d\d): \[[\d.]+, ([\d.]+)\]/g)].map(x => [x[1], +x[2]]));
  const peta = Object.fromEntries(Object.keys(NEGERI).map(n => [n, []]));
  for (const z of zones) {
    if (!Object.hasOwn(peta, z.negeri)) throw new Error(`negeri tidak dikenali: ${z.negeri} (${z.jakimCode})`);
    const daerah = kemas(z.daerah), w = WAKIL[z.jakimCode];
    peta[z.negeri].push({ kod: z.jakimCode, negeri: z.negeri, daerah, wakil: w && daerah.includes(w) ? w : /^Seluruh/.test(daerah) ? z.negeri : daerah.split(/,| dan | \(/)[0], data: {} });
  }
  const muat = (z, ym) => {
    let j;
    try { j = JSON.parse(baca(`data/solat/${z.kod}-${ym}.json`)); } catch (e) { throw new Error(`${z.kod} ${ym}: fail tiada atau rosak (${e.code || e.message})`); }
    const baris = semakZon(z.kod, ym, j, lon[z.kod]);
    baris.sumber = j.sumber;
    // Hijri.of dan data waktu solat kedua-duanya daripada takwim JAKIM: jika tidak sepadan, salah satunya lapuk
    for (const r of baris) { const h = hijriOf(r.iso), t = `${h.y}-${dua(h.m)}-${dua(h.d)}`; if (r.hijri !== t) throw new Error(`${z.kod} ${r.iso}: tarikh Hijri ${r.hijri} tidak sepadan dengan takwim (${t})`); }
    return baris;
  };
  const out = new Map(), ralat = [];
  for (const [n, zon] of Object.entries(peta)) {
    if (!zon.length) throw new Error(`tiada zon untuk ${n}`);
    try { for (const z of zon) z.data[kini] = muat(z, kini); } catch (e) { ralat.push(`${n}: ${e.message}`); continue; }
    const bulan = [kini];
    if (hari >= 25) {
      try { const L = zon.map(z => muat(z, depan)); zon.forEach((z, i) => { z.data[depan] = L[i]; }); bulan.push(depan); }
      catch (e) { log(`${n}: ${namaBulan(depan)} belum dimasukkan (${e.message})`); }
    }
    out.set(`waktu-solat/${NEGERI[n].slug}.html`, halamanNegeri(n, NEGERI[n], zon, bulan, hijriOf, mufti[NEGERI[n].mufti]));
  }
  if (!ralat.length) out.set('waktu-solat/index.html', halamanUtama(peta, kini));
  return { fail: out, ralat };
}

const MULA = '  <!-- waktu-solat: dijana oleh scripts/bina-solat-negeri.mjs -->', TAMAT = '  <!-- /waktu-solat -->';
function jalan() {
  const i = process.argv.indexOf('--tarikh'), hariIni = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), tarikh = i > 0 ? process.argv[i + 1] : hariIni;
  if (!/^\d{4}-\d\d-\d\d$/.test(tarikh || '')) throw new Error('--tarikh mesti dalam bentuk YYYY-MM-DD');
  const { fail, ralat } = bina({ tarikh, log: m => console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}${m}`) });
  const peta = join(ROOT, 'sitemap.xml'), xml = readFileSync(peta, 'utf8'), a = xml.indexOf(MULA), b = xml.indexOf(TAMAT);
  if (a < 0 || b < a) throw new Error('penanda waktu-solat tiada dalam sitemap.xml');
  mkdirSync(join(ROOT, 'waktu-solat'), { recursive: true });
  let ubah = 0;
  const semua = ['index', ...Object.values(NEGERI).map(n => n.slug)].map(n => `waktu-solat/${n}.html`).filter(f => fail.has(f) || existsSync(join(ROOT, f)));
  const baris = semua.map(f => {
    const p = join(ROOT, f), html = fail.get(f) ?? readFileSync(p, 'utf8'), url = `${LAMAN}/${f.replace(/index\.html$/, '')}`;
    // lastmod hanya berubah apabila kandungan halaman berubah
    const lama = (xml.match(new RegExp(`<loc>${url.replace(/[.]/g, '\\.')}</loc><lastmod>([\\d-]+)</lastmod>`)) || [])[1];
    const sama = existsSync(p) && readFileSync(p, 'utf8') === html;
    if (!sama) { writeFileSync(p, html); ubah++; }
    return `  <url><loc>${url}</loc><lastmod>${sama && lama ? lama : hariIni}</lastmod></url>`;
  });
  writeFileSync(peta, xml.slice(0, a) + MULA + '\n' + baris.join('\n') + '\n' + xml.slice(b));
  console.log(`waktu-solat: ${fail.size} halaman untuk ${tarikh.slice(0, 7)}, ${ubah} berubah`);
  if (ralat.length) { ralat.forEach(m => console.error(`${process.env.GITHUB_ACTIONS ? '::error::' : ''}Halaman lama dikekalkan. ${m}`)); process.exitCode = 1; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) jalan();
