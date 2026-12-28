/*
 * Padankan setiap halaman Shamela kitab (FiqhData.KITAB) dengan muka surat PDF bergambar edisi cetakan di archive.org.
 *
 * Halaman Shamela tidak sama satu-satu dengan muka surat cetakan (sesetengah halaman dipecah atau digabung, jadi beza
 * berubah sepanjang kitab). Oleh itu setiap muka surat PDF dibaca (lapisan teks PDF, atau OCR tesseract bahasa Arab)
 * dan dipadankan dengan teks semua halaman Shamela (.cache/shamela/<id>.json, dibina oleh muat-rujukan.mjs):
 *   1. Sampel: beberapa muka surat dibaca dahulu. Fail diterima jika kebanyakan sampel sepadan dan tertib halamannya menaik
 *      (bermakna PDF itu kitab yang sama, bukan syarah atau kitab lain).
 *   2. Penuh: semua muka surat fail yang diterima dibaca (hasil disimpan dalam .cache/cetakan.json supaya larian
 *      seterusnya menyambung), dan setiap halaman Shamela dipetakan ke muka surat PDF yang mengandungi teksnya (peta.mjs).
 * Halaman yang tidak dapat dipadankan dibiarkan tanpa muka surat PDF; Tanya AI kemudian memaparkan nota bahawa muka surat
 * PDF belum disahkan.
 *
 * PDF dimuat turun lebih awal di latar belakang (beberapa serentak) dan disimpan sehingga selesai dibaca, supaya imbasan tidak menunggu rangkaian.
 *
 * Hasil: aset/rujukan/cetakan.json (lihat cetakPdf dalam src/rujukan.js).
 * Memerlukan poppler-utils (pdfinfo, pdftotext, pdftoppm) dan tesseract-ocr-ara.
 */
import { mkdir, writeFile, readFile, rm, appendFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { KITAB, tokens, isiMuka } from '../src/rujukan.js';
import { gabung, teksDjvu } from './peta.mjs';
import { indeksHuruf, padanHuruf } from './huruf.mjs';

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache'), OUT = join(ROOT, 'aset', 'rujukan'), TMP = join(tmpdir(), 'padan-pdf');
const VERSI = 4, SAMPEL = 12, SELARI = 4, MAX_MB = 350, MAX_FAIL = 26;
const DEADLINE = Date.now() + (+process.env.PADAN_MINIT || 24) * 60000;
// Setiap kitab mendapat satu giliran masa (minit). Kitab yang belum selesai beratur semula di belakang, supaya satu kitab dengan banyak
// calon atau jilid tidak menghabiskan masa larian sebelum kitab lain sempat dicari
const GILIRAN = (+process.env.PADAN_KITAB_MINIT || 4) * 60000;
let hadGiliran = DEADLINE;
const UA = 'Mozilla/5.0 (Ar-Rushd rujukan; +https://siswacap.my)';
const summary = s => process.env.GITHUB_STEP_SUMMARY ? appendFile(process.env.GITHUB_STEP_SUMMARY, s + '\n') : null;
const masa = () => Date.now() < Math.min(DEADLINE, hadGiliran);

/*
 * Calon item archive.org yang disemak (25 dan 27 Disember 2026: tajuk item, senarai fail, dan muka depan atau teks OCR dilihat), didahulukan
 * daripada hasil carian. Item dipilih supaya gambar satu muka surat boleh dipaparkan (item yang mempunyai terbitan _jp2.zip).
 */
const CALON = {
  abisyuja: ['ghayahtaqrib', 'MatnAbiChedja3', 'citamujahid88_gmail_20160908_1509'],
  fathqarib: ['fath-al-qarib-ibn-hazm', 'Fath_alqarib_almujib_fi_sharah_alfaz_altaqrib'],
  minhaj: ['MinhajTalibinNawawi', 'mnhjtalbieen02', 'MinhajulTalibeen'],
  manhaji: ['fmhji', 'Encycloped405', '1_20240927_20240927_1217'],
  raudhah: ['03-44492', 'rwdtalibin', '20200129_20200129_1433', 'BBib-Alex-09938', 'BBib-Alex-09939', 'BBib-Alex-09940', 'BBib-Alex-09942', 'BBib-Alex-09944'],
  majmu: ['waqmagm', 'magm22_20220524'],
  bulugh: ['20231128_20231128_1528', '20200129_20200129_0824', '20220417_20220417_0631', 'AAlexandrina-129870', '20200129_20200129_0747', '20240210_20240210_1808', '20220417_20220417_0627'],
  ianah: ['037610'],
  bidayah: ['01-29328', 'Bidaya_Al_Mujtahid_Wa_Nihaya_Al_Muqtasid', 'Bedayatt'],
  fathmuin: ['FathulMuiin', '20240402_20240402_0259', 'fathulmuin_202411', '20230116_20230116_0839', 'AAlexandrina-073176', 'AAlexandrina-110983'],
  umdahsalik: ['umdahsalik', 'Umdatussaalik', 'AAlexandrina-103517', 'AAlexandrina-094920'],
  iqna: ['a946n', '01_20240430_20240430', '02_20240428_202404'],
  nihayahzain: ['20250705_20250705_1946', 'Nihaayatuzzyn', 'nihayat-al-zain'],
  muhazzab: ['AlMuhaddhab', 'BBib-Alex-08734', 'BBib-Alex-08736', 'BBib-Alex-08737', 'sarayassaf_gmail_12', 'sarayassaf_gmail_3', 'sarayassaf_gmail_4', 'sarayassaf_gmail_5', 'sarayassaf_gmail_6', '20250403_20250403_1235', '2_20250403_20250403_1238'],
  umm: ['hm5100', 'Pdf0798', 'AloumShafiee', 'Pdf0799'],
  nihayah: ['NihayatAlmuhtaj'],
  tuhfah: ['TuhfatulMuhtaj', 'hwshwabd'],
  quduri: ['ahmedmadi81_gmail_20150722', '20200222_20200222_1043', 'MUHTESARULQUDURIfiFiqhiElHanefiEbuLHusejnAhmedB.MuhammedB.DeferElQuduri'],
  nuridah: ['20170531', '20211229_20211229_2028'],
  ikhtiyar: ['hanafi_04', 'alikhtear', 'ikhtiar-talil-mukh'],
  hidayah: ['hanafi_02_201507', 'al-hidayah-al-bushra-burhan-ad-din-al-marghinani-08VolumesComplete', 'hsbmubtdi'],
  raddmuhtar: ['HashyatIbnAbidin', 'HashiyatIbnAbidin', 'BBib-Alex-08308'],
  risalah: ['Pdf4478', 'Rissalet_Abu_Zeid', 'RissalatIbnAbuZeid', '20191118_20191118_1943', 'feqhmaliki74'],
  khalil: ['20210528_20210528_0103', '20251115_20251115_1456', 'feqhmaliki76', 'AAlexandrina-145824', 'MUKHTASER.KHLEL.TAHKEQ.AZAWY'],
  qawanin: ['20220731_20220731_1719', 'Al_Qawaneen_Al_Fiqhiya'],
  fawakih: ['fawakeh_dewani', 'BBib-Alex-16849', 'BBib-Alex-16850'],
  dasuqi: ['HashiyatDassughi', 'addassou9i-1'],
  zad: ['20230117_20230117_0926', 'ZadAlMustaqni', 'a954n', 'Pdf35342', '20261114_20261114_1803'],
  uddah: ['BBib-Alex-08388', 'Pdf1626'],
  raudmurbi: ['20260208_20260208_2326', 'alrawd-ibn-algawzi'],
  kasysyaf: ['KashafAlghina', 'keame', 'Pdf4386', '04-90129', 'BBib-Alex-09222', 'BBib-Alex-09223', 'BBib-Alex-09224', 'BBib-Alex-09225', 'BBib-Alex-09226'],
  ibnqudamah: ['almoghnismk', 'mogshk'],
  kifayah: ['Pdf4398', '20200206_20200206_1541', '20200206_20200206_1540', 'BBib-Alex-08315'],
  asybah: ['Pdf0722', 'IslamicJurisprudenceMaximsKeybook', 'AAlexandrina-153370', 'BBib-Alex-03156']
};
// Kata carian archive.org bagi kitab yang tajuk pendeknya terlalu umum (cth. "الأم") atau berbeza daripada tajuk di Shamela
const CARIAN = {
  umm: 'كتاب الأم للإمام الشافعي', risalah: 'متن الرسالة القيرواني', dasuqi: 'حاشية الدسوقي على الشرح الكبير', raddmuhtar: 'رد المحتار على الدر المختار',
  ibnqudamah: 'المغني لابن قدامة', tuhfah: 'تحفة المحتاج بشرح المنهاج', muhazzab: 'المهذب الشيرازي', uddah: 'العدة شرح العمدة المقدسي'
};
// Penerbit dan edisi setiap item: hanya yang tertera pada tajuk item, metadata atau muka depan yang dilihat (atau kad buku Shamela bagi
// edisi yang sama). Item lain dipaparkan dengan penerbit dalam metadata archive.org (jika ada) dan tajuk item sebagai edisi.
const EDISI = {
  'fath-al-qarib-ibn-hazm': { penerbit: 'الجفان والجابي، دار ابن حزم، بيروت', edisi: 'الأولى، 1425 هـ - 2005 م' },
  ghayahtaqrib: { penerbit: 'دار ابن حزم', edisi: 'تحقيق ماجد الحموي' },
  fmhji: { penerbit: 'دار القلم، دمشق', edisi: 'الثالثة عشرة' },
  Encycloped405: { penerbit: 'دار القلم، دمشق', edisi: '' },
  '1_20240927_20240927_1217': { penerbit: 'دار القلم، دمشق', edisi: '' },
  // Dibaca pada muka depan atau halaman tajuk item (25 Disember 2026)
  '03-44492': { penerbit: 'المكتب الإسلامي', edisi: 'إشراف زهير الشاويش' },
  rwdtalibin: { penerbit: 'دار الفيحاء، دار المنهل ناشرون، دمشق', edisi: 'تحقيق عبده علي كوشك' },
  waqmagm: { penerbit: 'مكتبة الإرشاد، جدة', edisi: 'تحقيق محمد نجيب المطيعي' },
  '01-29328': { penerbit: 'دار الكتب العلمية، بيروت', edisi: '' },
  Bidaya_Al_Mujtahid_Wa_Nihaya_Al_Muqtasid: { penerbit: 'دار ابن حزم', edisi: 'تحقيق ماجد الحموي' },
  FathulMuiin: { penerbit: 'الجفان والجابي، دار ابن حزم', edisi: 'عناية بسام عبد الوهاب الجابي' },
  '20230116_20230116_0839': { penerbit: 'دار ابن حزم', edisi: 'عناية ماجد الحموي' },
  umdahsalik: { penerbit: 'دار ابن حزم', edisi: 'تحقيق ماجد الحموي' },
  a946n: { penerbit: 'الجفان والجابي، دار ابن حزم', edisi: 'عناية بسام عبد الوهاب الجابي' },
  AlMuhaddhab: { penerbit: 'دار الكتب العلمية، بيروت', edisi: '' },
  hm5100: { penerbit: 'دار الفكر', edisi: '1990 م' },
  AloumShafiee: { penerbit: 'دار الوفاء', edisi: 'تحقيق رفعت فوزي عبد المطلب' },
  NihayatAlmuhtaj: { penerbit: 'دار الكتب العلمية، بيروت', edisi: '' },
  ahmedmadi81_gmail_20150722: { penerbit: 'دار الكتب العلمية، بيروت', edisi: '' },
  '20200222_20200222_1043': { penerbit: 'دار البشائر الإسلامية، دار السراج', edisi: 'تحقيق سائد بكداش' },
  '20170531': { penerbit: 'المكتبة العصرية', edisi: 'تحقيق محمد أنيس مهرات' },
  hanafi_02_201507: { penerbit: 'إدارة القرآن والعلوم الإسلامية، كراتشي', edisi: 'مع شرح عبد الحي اللكنوي' },
  hsbmubtdi: { penerbit: 'دار السراج', edisi: 'تحقيق سائد بكداش' },
  HashyatIbnAbidin: { penerbit: 'دار عالم الكتب', edisi: '' },
  Pdf4478: { penerbit: 'المكتبة الثقافية، بيروت', edisi: '' },
  feqhmaliki74: { penerbit: 'دار الكتب العلمية، بيروت', edisi: '' },
  Al_Qawaneen_Al_Fiqhiya: { penerbit: 'دار ابن حزم', edisi: 'تحقيق ماجد الحموي' },
  fawakeh_dewani: { penerbit: 'دار الكتب العلمية، بيروت', edisi: '' },
  '20261114_20261114_1803': { penerbit: 'دار ابن الجوزي', edisi: '' },
  '20260208_20260208_2326': { penerbit: 'دار المؤيد، مؤسسة الرسالة', edisi: '' },
  KashafAlghina: { penerbit: 'عالم الكتب', edisi: 'تحقيق محمد أمين الضناوي' },
  almoghnismk: { penerbit: 'دار عالم الكتب، الرياض', edisi: 'تحقيق عبد الله التركي وعبد الفتاح الحلو' },
  mogshk: { penerbit: 'دار الحديث، القاهرة', edisi: 'ويليه الشرح الكبير' }
};

async function get(url, json) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.status === 404 || r.status === 403) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : await r.text();
    } catch (e) {
      if (i === 2) { console.log(`  ${url}: ${e.message}`); return null; }
      await new Promise(z => setTimeout(z, 3000 * (i + 1)));
    }
  }
}

async function carian(b) {
  // Tajuk penuh dahulu, kemudian dua kata pertama tajuk (item berjilid sering bertajuk "المجموع شرح المهذب ج3" dan seumpamanya)
  const pendek = b.ar.split(/\s+/).slice(0, 2).join(' ');
  const ids = [];
  for (const t of CARIAN[b.k] ? [`title:(${CARIAN[b.k]})`] : [`title:(${b.ar})`, `title:("${pendek}")`]) {
    const r = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`${t} AND mediatype:texts`)}&fl[]=identifier&rows=25&output=json`, true);
    ids.push(...(r?.response?.docs || []).map(d => d.identifier));
  }
  return [...new Set(ids)];
}

/* Fail PDF dalam item: utamakan fail asal (bukan terbitan archive.org) */
async function failPdf(id) {
  const m = await get(`https://archive.org/metadata/${id}`, true);
  const files = (m?.files || []).filter(f => /\.pdf$/i.test(f.name) && +f.size > 0 && +f.size < MAX_MB * 1e6);
  const asal = files.filter(f => f.source === 'original');
  const servers = [m?.d1, m?.d2].filter(Boolean).map(d => `https://${d}${m.dir}`);
  // Buku yang boleh dipaparkan satu muka surat demi satu oleh archive.org (terbitan _jp2), dinamakan mengikut fail asalnya
  const buku = (m?.files || []).map(f => f.name.match(/^(.+)_jp2\.(zip|tar)$/)).filter(Boolean).map(x => x[1]);
  // Teks OCR archive.org bagi setiap muka surat (terbitan _djvu.xml), dinamakan mengikut fail asalnya
  const xml = new Set((m?.files || []).map(f => f.name).filter(n => n.endsWith('_djvu.xml')));
  // Disusun mengikut nombor sebelum dihadkan, supaya jilid 10 hingga 24 tidak menggantikan jilid 3 hingga 9
  return { meta: m?.metadata || {}, servers, buku, xml, files: (asal.length ? asal : files).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).slice(0, MAX_FAIL) };
}

// Pautan archive.org/download melencong ke pelayan data; jika gagal, cuba pelayan data terus (d1, d2)
// Percubaan semula dihentikan selepas 4 minit bagi satu fail
async function muatTurun(urls, file) {
  let err;
  const mula = Date.now();
  for (const url of urls) {
    for (let i = 0; i < 2; i++) {
      if (err && (Date.now() - mula > 240000 || Date.now() > DEADLINE)) throw err;
      try {
        const r = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(240000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        await pipeline(Readable.fromWeb(r.body), createWriteStream(file));
        return;
      } catch (e) { err = e; console.log(`    ${url.slice(0, 60)}...: ${e.message}${e.cause ? ' (' + (e.cause.code || e.cause.message) + ')' : ''}`); await new Promise(z => setTimeout(z, 4000)); }
    }
  }
  throw err;
}

/*
 * Muat turun awal: PDF (dan teks OCR archive.org) bagi kitab yang beratur diambil di latar belakang, beberapa serentak, sementara kitab
 * semasa dibaca. Fail kekal dalam cakera sehingga selesai dibaca, termasuk apabila giliran kitab tamat separuh jalan. Jumlahnya dihadkan.
 */
const UNDUH = 4, CAKERA = 6e9;
const stor = new Map();   // url -> { janji, file, saiz }
let guna = 0, nombor = 0, aktif = 0;
function ambil(url, servers, nama, saiz) {
  let x = stor.get(url);
  if (!x) {
    x = { file: join(TMP, `f${++nombor}.pdf`), saiz: +saiz || 0 };
    guna += x.saiz;
    x.janji = muatTurun([url, ...servers.map(s => `${s}/${nama}`)], x.file).then(() => null, e => e);
    stor.set(url, x);
  }
  return x;
}
async function buang(url) {
  const x = stor.get(url);
  if (!x) return;
  stor.delete(url);
  await x.janji;
  guna -= x.saiz;
  await rm(x.file, { force: true });
}
const ingatan = new Map();
const sekali = (kunci, fn) => { if (!ingatan.has(kunci)) ingatan.set(kunci, fn()); return ingatan.get(kunci); };
const pautan = (id, f) => { const nama = f.name.split('/').map(encodeURIComponent).join('/'); return { nama, url: `https://archive.org/download/${id}/${nama}` }; };

const arab = s => (s.match(/[ء-ي]/g) || []).length;
async function baca(file, p, ocr) {
  if (!ocr) {
    const { stdout } = await run('pdftotext', ['-f', p, '-l', p, '-enc', 'UTF-8', file, '-'], { maxBuffer: 1 << 24 }).catch(() => ({ stdout: '' }));
    return stdout;
  }
  const png = join(TMP, `p${p}`);
  await run('pdftoppm', ['-f', p, '-l', p, '-r', '200', '-gray', '-png', '-singlefile', file, png]).catch(() => {});
  // Satu bebenang bagi setiap proses tesseract: beberapa proses serentak dengan OpenMP berbilang bebenang menjadi sangat perlahan
  const { stdout } = await run('tesseract', [png + '.png', '-', '-l', 'ara', '--psm', '6'], { maxBuffer: 1 << 24, env: { ...process.env, OMP_THREAD_LIMIT: '1' } }).catch(() => ({ stdout: '' }));
  await rm(png + '.png', { force: true });
  return stdout;
}

/* Padanan set token (kosinus): halaman Shamela terbaik bagi teks satu muka surat PDF, jika jelas lebih baik daripada yang kedua */
const setOf = s => new Set(tokens(s).filter(t => t.length >= 3));
/* halaman = { set: token setiap halaman, huruf: indeks jujukan huruf }. Rekod muka surat: [halaman, skor, ...halaman lain pada muka surat itu] */
const rekod = m => m ? [m.n, m.s, ...(m.lain || [])] : 0;
const padan = (teks, halaman) => padanHuruf(teks, halaman.huruf) || padanKata(teks, halaman.set);
function padanKata(teks, halaman) {
  const A = setOf(teks);
  if (A.size < 15) return null;
  let best = { n: 0, s: 0 }, second = 0;
  halaman.forEach((S, i) => {
    if (S.size < 10) return;
    let c = 0; for (const t of A) if (S.has(t)) c++;
    const s = c / Math.sqrt(A.size * S.size);
    if (s > best.s) { second = best.s; best = { n: i + 1, s }; } else if (s > second) second = s;
  });
  return best.s >= 0.22 && best.s >= second * 1.35 ? { n: best.n, s: +best.s.toFixed(2) } : null;
}
/*
 * Teks OCR yang telah dibuat oleh archive.org bagi item itu: kira-kira sepuluh kali lebih pantas daripada OCR sendiri. Ia melalui ambang padanan
 * yang sama (padan). Hanya digunakan jika bilangan muka suratnya sama dengan PDF, supaya nombor muka surat tidak tersasar;
 * jika tiada atau tidak dapat dibaca, muka surat dibaca dengan OCR sendiri seperti biasa.
 */
const djvu = (id, nama, xml) => {
  const f = nama.replace(/\.pdf$/i, '') + '_djvu.xml';
  return xml.has(f) ? sekali(`djvu ${id}/${f}`, async () => { const t = await get(`https://archive.org/download/${id}/${f.split('/').map(encodeURIComponent).join('/')}`); return t ? teksDjvu(t) : null; }) : null;
};
async function bacaDjvu(id, nama, xml, np) {
  const t = await djvu(id, nama, xml), hlm = t || [];
  if (hlm.length !== np) { if (t) console.log(`    OCR archive.org: ${hlm.length} muka surat, PDF ${np}; tidak digunakan`); return null; }
  const ada = hlm.filter(x => arab(x) > 150).length;
  if (ada < np * 0.3) { console.log(`    OCR archive.org: hanya ${ada}/${np} muka surat berteks Arab; tidak digunakan`); return null; }
  return hlm;
}
async function padanMukaSurat(file, p, halaman, ia) {
  const siap = ia && arab(ia[p - 1]) > 150 ? padan(ia[p - 1], halaman) : null;
  if (siap) return siap;
  const t = await baca(file, p, false);
  return (arab(t) > 150 && padan(t, halaman)) || padan(await baca(file, p, true), halaman);
}

async function selari(items, fn) {
  const q = [...items];
  await Promise.all(Array.from({ length: SELARI }, async () => { while (q.length && masa()) await fn(q.shift()); }));
}

/*
 * Langkah 1: sampel. Diterima jika sekurang-kurangnya 4 sampel (35%) sepadan dan halaman Shamela menaik mengikut muka surat
 * PDF. Edisi bertahqiq mempunyai banyak muka surat mukadimah, nota kaki dan indeks yang tidak sepadan, manakala syarah
 * (yang mengandungi matan) jarang mencapai ambang padanan kerana teks matan bercampur dengan huraian.
 */
async function semakSampel(file, np, halaman, ia) {
  const ps = [...new Set(Array.from({ length: SAMPEL }, (_, i) => Math.max(1, Math.round(np * (0.05 + 0.9 * i / (SAMPEL - 1))))))];
  const hasil = [];
  await selari(ps, async p => { const m = await padanMukaSurat(file, p, halaman, ia); hasil.push({ p, n: m?.n || 0, s: m?.s || 0 }); });
  hasil.sort((a, b) => a.p - b.p);
  const ok = hasil.filter(h => h.n);
  let naik = 0;
  for (let i = 1; i < ok.length; i++) if (ok[i].n >= ok[i - 1].n) naik++;
  console.log(`    ${np} muka surat; sampel (PDF→Shamela): ${hasil.map(h => h.n ? `${h.p}→${h.n}(${h.s})` : `${h.p}:x`).join(' ')}`);
  return ok.length >= Math.max(4, hasil.length * 0.35) && naik >= (ok.length - 1) * 0.85;
}

/* Langkah 2: baca semua muka surat yang belum dibaca */
async function bacaPenuh(file, np, halaman, ocr, ia) {
  let todo = [];
  for (let p = 1; p <= np; p++) if (!(p in ocr)) todo.push(p);
  if (ia) {
    // Muka surat dengan teks archive.org yang baik diselesaikan tanpa OCR sendiri. Jika lebih daripada satu perempat daripadanya tidak
    // sepadan (kualiti OCR rendah), yang tidak sepadan dibaca semula dengan OCR sendiri; jika tidak, ia mukadimah, nota kaki atau indeks.
    const gagal = [], baki = [];
    let kena = 0;
    for (const p of todo) {
      if (arab(ia[p - 1]) <= 150) { baki.push(p); continue; }
      const m = padan(ia[p - 1], halaman);
      if (m) { ocr[p] = rekod(m); kena++; } else gagal.push(p);
    }
    if (gagal.length > (kena + gagal.length) * 0.25) baki.push(...gagal); else for (const p of gagal) ocr[p] = 0;
    console.log(`    OCR archive.org: ${kena} sepadan, ${gagal.length} tidak sepadan, ${baki.length} dibaca dengan OCR sendiri`);
    todo = baki.sort((a, b) => a - b);
  }
  let n = 0;
  await selari(todo, async p => {
    const m = await padanMukaSurat(file, p, halaman);
    ocr[p] = rekod(m);
    if (++n % 100 === 0) console.log(`    ${n}/${todo.length} muka surat dibaca`);
  });
  return Object.keys(ocr).length >= np;
}

/*
 * Paparan ringan: gambar satu muka surat daripada archive.org (puluhan hingga ratusan KB) dan halaman BookReader pada muka
 * surat itu, sebagai ganti PDF penuh (beberapa hingga puluhan MB) yang lambat dibuka, terutamanya di telefon. Indeks muka surat
 * archive.org (n0 biasanya muka surat pertama PDF) disahkan dengan OCR: gambar bagi muka surat PDF yang telah dipadankan
 * dibaca, dan mesti sepadan dengan halaman Shamela yang sama. Bentuk gambar pertama yang lulus mengikut keutamaan dipilih:
 * lebar 800 piksel (kira-kira 50 hingga 300 KB) cukup jelas untuk dibaca di skrin telefon, manakala saiz "medium"
 * lebih kecil tetapi baris Arab berharakat sukar dibaca. Fail tanpa gambar yang disahkan kekal dengan pautan PDF.
 *
 * Jilid dengan nama fail bertulisan Arab: archive.org mengekod nama itu dua kali dalam lencongan /page/, lalu gambarnya sentiasa
 * 404. Gambar yang sama dibaca terus daripada arkib _jp2.zip jilid itu ({n4} = nombor fail empat digit), dengan pengesahan yang sama.
 */
const PAPARAN = 2;
async function gambar(url, file) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(45000) });
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) return `HTTP ${r.status} ${r.headers.get('content-type') || ''}`.trim();
    const b = Buffer.from(await r.arrayBuffer());
    await writeFile(file, b);
    return b.length;
  } catch (e) { return e.message; }
}
async function paparan(c, halaman) {
  if (!c.buku) return;
  const id = c.item, awal = `https://archive.org/download/${id}/`;
  for (const x of c.fail) {
    if (x.paparan?.v === PAPARAN || !masa()) continue;
    const base = decodeURIComponent(x.url.slice(awal.length)).replace(/\.pdf$/i, '');
    const ocr = cache.ocr[x.url] || {};
    // Tiga muka surat dengan padanan terbaik: OCR gambar yang kecil mungkin gagal pada satu muka surat walaupun pautannya betul
    const contoh = Object.entries(ocr).filter(([, v]) => v).sort((a, b) => b[1][1] - a[1][1]).slice(0, 3);
    if (!c.buku.includes(base) || !contoh.length) { console.log(`  paparan ${base}: tiada gambar muka surat di archive.org`); x.paparan = { v: PAPARAN }; continue; }
    const sub = c.buku.length > 1 ? `${id}/${base.split('/').map(encodeURIComponent).join('/')}` : id;
    const iiif = `https://iiif.archive.org/iiif/3/${c.buku.length > 1 ? `${id}%2F${encodeURIComponent(base)}` : id}$`;
    const calon = [`https://archive.org/download/${sub}/page/n{n}_w800.jpg`, `https://archive.org/download/${sub}/page/n{n}_medium.jpg`,
      `${iiif}{n}/full/800,/0/default.jpg`, `https://archive.org/download/${sub}/page/n{n}.jpg`, `${iiif}{n}/full/max/0/default.jpg`];
    if (c.buku.length > 1 && /[^!-~]/.test(base)) {
      const dalam = encodeURIComponent(base.split('/').pop());
      calon.splice(0, calon.length, `${awal}${base.split('/').map(encodeURIComponent).join('/')}_jp2.zip/${dalam}_jp2%2F${dalam}_{n4}.jp2&ext=jpg`);
    }
    let pilih = null;
    for (const [p, v] of contoh) for (const off of pilih ? [] : [-1, 0]) {
      for (const t of calon) {
        if (!masa()) break;
        const url = isiMuka(t, +p + off), file = join(TMP, 'g.jpg'), saiz = await gambar(url, file);
        if (typeof saiz !== 'number') { console.log(`    ${url}: ${saiz}`); continue; }
        const { stdout } = await run('tesseract', [file, '-', '-l', 'ara', '--psm', '6'], { maxBuffer: 1 << 24, env: { ...process.env, OMP_THREAD_LIMIT: '1' } }).catch(() => ({ stdout: '' }));
        const m = padan(stdout, halaman), lulus = m?.n === v[0] || padanKata(stdout, halaman.set)?.n === v[0];
        console.log(`    ${url}: ${(saiz / 1024).toFixed(0)} KB, OCR → Shamela ${m ? m.n : '-'} (dijangka ${v[0]})${lulus ? ' lulus' : ''}`);
        if (lulus) { pilih = { t, off }; break; }
      }
      if (pilih) break;
    }
    if (!pilih && !masa()) continue;
    x.paparan = pilih ? { v: PAPARAN, gambar: pilih.t, lihat: `https://archive.org/details/${sub}/page/n{n}/mode/1up`, off: pilih.off } : { v: PAPARAN };
    console.log(`  paparan ${base}: ${pilih ? `${pilih.t} (indeks = muka surat ${pilih.off < 0 ? '- 1' : ''})` : 'tiada gambar yang disahkan; kekal dengan pautan PDF'}`);
  }
}

/* ---------- utama ---------- */
const TOLAK_ITEM = 3;
let cache = {};
try { cache = JSON.parse(await readFile(join(CACHE, 'cetakan.json'), 'utf8')); } catch {}
if (cache.versi !== VERSI) cache = { versi: VERSI, kitab: {}, ocr: {} };
/*
 * Padanan huruf (huruf.mjs) mengenal imbasan yang dahulu ditolak: bagi kitab yang gambarnya belum lengkap, calon yang ditolak dicuba semula dan
 * muka surat yang tidak sepadan dalam jilid yang lemah dibaca semula. Sekali sahaja.
 */
const HURUF = 1;
if (cache.huruf !== HURUF) {
  for (const c of Object.values(cache.kitab)) {
    if ((c.liputanGambar || 0) >= 0.85) continue;
    c.cuba = {}; delete c.ditolak; delete c.gagal;
    for (const r of [c, ...(c.tambahan || [])]) for (const x of r.fail || []) {
      const o = cache.ocr[x.url] || {}, v = Object.values(o);
      if (!x.siap || v.filter(Boolean).length >= v.length * 0.7) continue;
      for (const p of Object.keys(o)) if (!o[p]) delete o[p];
      x.siap = false;
      if (x.paparan && !x.paparan.gambar) delete x.paparan;
    }
  }
  cache.huruf = HURUF;
}
/*
 * Dahulu pencarian berhenti pada 85% dan jilid bernama Arab dianggap tidak boleh dipaparkan. Sekali sahaja: jilid tanpa gambar disahkan
 * semula, dan bagi kitab yang belum lengkap semua calon dicuba semula. Calon yang ditolak kerana teksnya kekal ditolak, kecuali
 * bagi kitab yang belum pernah dicuba dengan padanan huruf.
 */
const LIPUTAN = 0.99, LENGKAP = 1;
if (cache.lengkap !== LENGKAP) {
  for (const c of Object.values(cache.kitab)) {
    for (const r of [c, ...(c.tambahan || [])]) for (const x of r.fail || []) if (x.paparan && !x.paparan.gambar) delete x.paparan;
    if ((c.liputanGambar || 0) >= LIPUTAN) continue;
    c.cuba = {}; delete c.gagal;
    if (c.liputanGambar >= 0.85) delete c.ditolak;
  }
  cache.lengkap = LENGKAP;
}
// Karya lain yang memuatkan teks matan (syarah, hasyiah, jadual ringkasan) lulus padanan teks, tetapi muka suratnya bukan muka surat
// kitab ini. Bagi kitab matan, hanya cetakan kitab itu sendiri digunakan (disemak pada tajuk item).
const SYARAH = {
  bulugh: /شرح|سبل السلام|توضيح|منحة|فتح|فقه|نيل|إعلام|اعلام|إبانة|تخريج|مختصر|ملخص|الإفهام|تقريب|البدر|مسك|shar[ah]|subul/i,
  abisyuja: /شرح|شروح|حاشية|كفاية|التذهيب|تقريب متن/,
  minhaj: /شرح|اصطلاح|سراج|حاشية|مغني|تحفة|نهاية/,
  nuridah: /شرح|شروحات|حاشية|مراقي|سبيل/,
  khalil: /شرح|حاشية|مواهب|جواهر/,
  risalah: /شرح|حاشية|الفواكه|الثمر|كفاية/,
  bidayah: /الجداول/
};
const simpan = async () => { await mkdir(CACHE, { recursive: true }); await writeFile(join(CACHE, 'cetakan.json'), JSON.stringify(cache)); };
await mkdir(TMP, { recursive: true });
await summary('### PDF cetakan kitab (padanan OCR)\n\n| Kitab | Penerbit | Edisi | PDF | Halaman Shamela dipetakan | Bergambar |\n|---|---|---|---|---|---|');

/*
 * Satu calon item archive.org: setiap fail PDF disemak dengan sampel; fail yang diterima dibaca sepenuhnya (bersambung
 * merentasi larian). rec ialah rekod naskhah dalam cache ({ item, fail, buku, judul, penerbit }); rec kosong = calon baharu.
 */
async function cubaItem(c, rec, id, halaman, seen, perluPeta = true) {
  console.log(`  calon ${id}`);
  const { meta, files, servers, buku, xml } = await sekali(`item ${id}`, () => failPdf(id));
  console.log(`    "${meta.title || ''}" | ${files.length} PDF`);
  if (rec.item === id && rec.penerbit === undefined) rec.penerbit = String(meta.publisher || '');
  // Item baharu tanpa terbitan _jp2 tidak dapat memaparkan gambar; ia hanya berguna untuk pautan PDF
  if (rec.item !== id && !perluPeta && !buku.length) { console.log('    langkau: item ini tiada gambar muka surat'); return; }
  if (rec.item !== id && SYARAH[c.k]?.test(meta.title || '')) { console.log('    langkau: kitab syarah'); return; }
  const diterima = rec.item === id ? rec.fail : [];
  let tolak = 0;
  for (const f of files) {
    if (!masa()) break;
    // Item berjilid yang tiga jilid pertamanya bukan teks kitab ini ialah syarah atau kitab lain: baki jilid tidak perlu dimuat turun
    if (!diterima.length && tolak >= TOLAK_ITEM) { console.log(`    ${tolak} jilid ditolak; baki item dilangkau`); break; }
    const { nama, url } = pautan(id, f);
    const lama = diterima.find(x => x.url === url);
    if (f.md5 && seen.has(f.md5)) {
      // Salinan fail yang sama: hasil bacaannya digunakan semula (tanpa muat turun) jika salinan terdahulu tiada gambar yang boleh dipaparkan
      const asal = naskhah(c).flatMap(r => r.fail).find(x => x.url === seen.get(f.md5));
      if (lama || !asal?.siap || !asal.paparan || asal.paparan.gambar || !buku.includes(f.name.replace(/\.pdf$/i, ''))) continue;
      diterima.push({ url, np: asal.np, siap: true });
      cache.ocr[url] = cache.ocr[asal.url];
      if (!rec.item) Object.assign(rec, { item: id, fail: diterima, judul: String(meta.title || ''), penerbit: String(meta.publisher || '') });
      console.log(`   ${f.name}: salinan fail yang telah dibaca`);
      continue;
    }
    if (f.md5) seen.set(f.md5, url);
    if (lama && lama.siap) continue;
    if (!lama && c.ditolak?.includes(url)) { tolak++; continue; }
    try {
      console.log(`   ${f.name} (${(f.size / 1e6).toFixed(1)} MB)`);
      // Masa muat turun tidak ditolak daripada giliran, supaya fail besar masih sempat dibaca
      const t0 = Date.now();
      const x0 = ambil(url, servers, nama, f.size), file = x0.file, ralat = await x0.janji;
      if (ralat) { await buang(url); throw ralat; }
      const np = +((await run('pdfinfo', [file])).stdout.match(/Pages:\s+(\d+)/) || [])[1] || 0;
      const ia = np > 1 ? await bacaDjvu(id, f.name, xml, np) : null;
      hadGiliran += Date.now() - t0;
      if (!lama && !(np > 1 && await semakSampel(file, np, halaman, ia))) {
        if (!masa()) { console.log('    had masa: sampel belum lengkap'); if (Date.now() < DEADLINE) (c.gagal ||= {})[id] = (c.gagal[id] || 0) + 1; continue; }
        console.log('    ditolak: bukan teks kitab yang sama');
        (c.ditolak ||= []).push(url);
        tolak++;
        continue;
      }
      // Jilid seterusnya bagi item yang diterima diambil sementara jilid ini dibaca
      for (const g of files.slice(files.indexOf(f) + 1).filter(g => !diterima.find(x => x.siap && x.url === pautan(id, g).url)).slice(0, 3)) {
        if (guna < CAKERA) { const y = pautan(id, g); ambil(y.url, servers, y.nama, g.size); djvu(id, g.name, xml); }
      }
      const x = lama || { url, np, siap: false };
      if (!lama) diterima.push(x);
      const ocr = cache.ocr[url] ||= {};
      x.siap = await bacaPenuh(file, np, halaman, ocr, ia);
      console.log(`    ${Object.keys(ocr).length}/${np} muka surat dibaca${x.siap ? '' : ' (bersambung pada larian seterusnya)'}`);
    } catch (e) { console.log(`    gagal: ${e.message}`); (c.gagal ||= {})[id] = (c.gagal[id] || 0) + 1; }
    finally {
      // Fail yang belum habis dibaca kekal dalam cakera untuk giliran seterusnya
      if (masa() || diterima.find(x => x.url === url)?.siap || c.ditolak?.includes(url)) await buang(url);
      if (diterima.length && !rec.item) Object.assign(rec, { item: id, fail: diterima, judul: String(meta.title || ''), penerbit: String(meta.publisher || '') });
      await simpan();
    }
  }
  if (rec.item === id) rec.buku = buku;
}

/* Semua naskhah yang diterima bagi satu kitab: naskhah utama (c) dan naskhah tambahan (cth. jilid lain, edisi lain) */
const naskhah = c => [c.item ? c : null, ...(c.tambahan || [])].filter(r => r && r.item);
const petaGabung = (c, N) => gabung(naskhah(c).map(r => ({ ocr: r.fail.map(x => cache.ocr[x.url] || {}), gambar: r.fail.map(x => !!x.paparan?.gambar) })), N);
// Naskhah tambahan dicari sehingga LIPUTAN dicapai (kitab berjilid-jilid sering dimuat naik satu jilid satu item, dan muka surat yang
// OCR-nya rosak dalam satu cetakan sering terbaca dalam cetakan lain)
const MAX_NASKHAH = 16, LIPUTAN_PDF = 0.85;

// Kitab tanpa gambar didahulukan bagi semua mazhab, bermula dengan yang paling lama tidak dicuba; kemudian kitab dengan liputan paling rendah
const lip = k => cache.kitab[k]?.liputanGambar ?? 0, akhir = k => cache.kitab[k]?.akhir || 0;
const barisan = [...KITAB].sort((x, y) => (lip(x.k) > 0) - (lip(y.k) > 0) || akhir(x.k) - akhir(y.k) || lip(x.k) - lip(y.k));
/* Perancang muat turun: mengikut turutan barisan, jilid yang belum dibaca dahulu, kemudian calon baharu (tiga jilid pertama sahaja sehingga diterima) */
async function rancang(turutan) {
  const tunggu = async () => { while ((aktif >= UNDUH || guna > CAKERA) && Date.now() < DEADLINE) await new Promise(z => setTimeout(z, 500)); };
  const mula = async (id, info, f) => {
    const { nama, url } = pautan(id, f);
    if (stor.has(url)) return;
    await tunggu();
    if (stor.has(url) || Date.now() >= DEADLINE) return;
    aktif++;
    Promise.all([ambil(url, info.servers, nama, f.size).janji, djvu(id, f.name, info.xml)]).finally(() => { aktif--; });
  };
  for (const b of turutan) {
    const c = cache.kitab[b.k] || {};
    try {
      for (const r of naskhah(c)) {
        if (SYARAH[b.k]?.test(r.judul || '') ) continue;
        const info = await sekali(`item ${r.item}`, () => failPdf(r.item));
        for (const f of info.files) { const x = r.fail.find(y => y.url === pautan(r.item, f).url); if (!x?.siap && !c.ditolak?.includes(pautan(r.item, f).url)) await mula(r.item, info, f); }
      }
      if (naskhah(c).length && (b.hakCipta || (c.liputanGambar || 0) >= LIPUTAN || naskhah(c).some(r => r.fail.some(x => !x.siap)))) continue;
      const calon = [...new Set([...(CALON[b.k] || []), ...await sekali(`cari ${b.k}`, () => carian(b))])].filter(id => !(id in (c.cuba || {})) && !naskhah(c).some(r => r.item === id));
      for (const id of calon.slice(0, 5)) {
        const info = await sekali(`item ${id}`, () => failPdf(id));
        if (SYARAH[b.k]?.test(info.meta.title || '')) continue;
        for (const f of info.files.slice(0, TOLAK_ITEM)) if (!c.ditolak?.includes(pautan(id, f).url)) await mula(id, info, f);
      }
    } catch (e) { console.log(`  muat turun awal ${b.k}: ${e.message}`); }
  }
}
rancang([...barisan]);
const baris = new Map();   // baris ringkasan setiap kitab (lawatan terakhir)
while (barisan.length && Date.now() < DEADLINE) {
  const b = barisan.shift();
  hadGiliran = Date.now() + GILIRAN;
  console.log(`\n=== ${b.k} (Shamela ${b.id})`);
  const c = cache.kitab[b.k] ||= { cuba: {} };
  c.cuba ||= {};
  c.k = b.k;
  if (SYARAH[b.k]) {
    const kekal = naskhah(c).filter(r => !SYARAH[b.k].test(r.judul || ''));
    if (kekal.length < naskhah(c).length) {
      const rekod = kekal.map(({ item, fail, buku, judul, penerbit, edisi }) => ({ item, fail, buku, judul, penerbit, edisi }));
      for (const x of ['item', 'fail', 'buku', 'judul', 'penerbit']) delete c[x];
      Object.assign(c, rekod.shift() || {}); c.tambahan = rekod;
      console.log(`  ${rekod.length + (c.item ? 1 : 0)} naskhah matan dikekalkan; naskhah syarah dibuang`);
    }
  }
  let halaman;
  try {
    const { pages, tried = [] } = JSON.parse(await readFile(join(CACHE, 'shamela', `${b.id}.json`), 'utf8'));
    // Teks yang baru separuh dimuat turun tidak dipadankan: muka surat bagi halaman yang belum ada akan direkod sebagai "tidak sepadan" selamanya
    const belum = pages.filter(t => !t).length - tried.length;
    if (belum > pages.length * 0.02) { console.log(`  teks Shamela belum lengkap (${belum} halaman lagi); padanan ditangguhkan`); continue; }
    halaman = { set: pages.map(setOf), huruf: indeksHuruf(pages.map(t => t || '')) };
  } catch { console.log('  tiada teks Shamela dalam cache; langkau'); continue; }
  const N = halaman.set.length, seen = new Map();   // md5 -> url fail
  // 1. Sambung bacaan penuh naskhah yang telah diterima
  for (const r of naskhah(c)) { if (!masa()) break; await cubaItem(c, r, r.item, halaman, seen); await paparan(r, halaman); }
  // 2. Tiada naskhah, atau liputan masih rendah: periksa calon baharu satu demi satu
  const liputan = () => Object.keys(petaGabung(c, N).peta).length / N, liputanGambar = () => petaGabung(c, N).gambar / N;
  const bergambar = () => naskhah(c).filter(r => r.fail.some(x => x.paparan?.gambar)).length;
  // Karya moden yang dilindungi hak cipta (hakCipta): naskhah sedia ada dikekalkan, tiada imbasan tambahan dicari
  if (masa() && (!naskhah(c).length || (!b.hakCipta && liputanGambar() < LIPUTAN))) {
    const ada = new Set(naskhah(c).map(r => r.item));
    const calon = [...new Set([...(CALON[b.k] || []), ...await sekali(`cari ${b.k}`, () => carian(b))])].filter(id => !ada.has(id) && !(id in c.cuba)).sort((x, y) => (c.gagal?.[x] || 0) - (c.gagal?.[y] || 0));
    console.log(`  liputan ${Math.round(liputan() * 100)}% (bergambar ${Math.round(liputanGambar() * 100)}%); ${calon.length} calon baharu`);
    for (const id of calon) {
      if (!masa() || bergambar() >= MAX_NASKHAH || naskhah(c).length >= MAX_NASKHAH * 2) break;
      const utama = !c.item, rec = utama ? c : {};
      if (!utama) (c.tambahan ||= []).push(rec);
      const sebelum = liputan(), sebelumGambar = liputanGambar(), sebelumGagal = c.gagal?.[id] || 0;
      await cubaItem(c, rec, id, halaman, seen, sebelum < LIPUTAN_PDF);
      if (!rec.item) {
        if (!utama) c.tambahan = c.tambahan.filter(r => r !== rec);
        // Muat turun yang gagal (cth. pelayan archive.org sibuk) dicuba semula pada larian seterusnya, paling banyak 3 kali
        const n = c.gagal?.[id] || 0;
        if (n >= 3 || (masa() && n === sebelumGagal)) c.cuba[id] = 0;
        continue;
      }
      await paparan(rec, halaman);
      // Naskhah tambahan yang tidak menambah liputan (cth. salinan edisi yang sama) dibuang supaya tidak diproses lagi
      if (!utama && rec.fail.every(x => x.siap && x.paparan) && liputan() <= sebelum && liputanGambar() <= sebelumGambar) { c.tambahan = c.tambahan.filter(r => r !== rec); c.cuba[id] = 0; console.log('    tiada halaman baharu; dibuang'); }
      if (liputanGambar() >= LIPUTAN) break;
    }
  }
  const g = petaGabung(c, N);
  c.peta = g.peta;
  c.liputan = Object.keys(c.peta).length / N;
  c.liputanGambar = g.gambar / N;
  c.akhir = Date.now();
  await simpan();
  const items = naskhah(c).map(r => r.item);
  const pct = Math.round(Object.keys(c.peta).length / N * 100);
  console.log(`  hasil: ${items.join(', ') || 'tiada PDF sepadan'}; ${pct}% halaman Shamela dipetakan, ${Math.round(c.liputanGambar * 100)}% bergambar`);
  const e = EDISI[c.item] || {};
  baris.set(b.k, `| ${b.name} | ${e.penerbit || '-'} | ${e.edisi || c.judul || '-'} | ${items.length ? items.map(i => 'https://archive.org/details/' + i).join('<br>') : 'tiada padanan'} | ${pct}% | ${Math.round(c.liputanGambar * 100)}% |`);
  if (!masa()) { console.log('  giliran tamat; beratur semula'); barisan.push(b); }
  // Kitab ini selesai: fail yang diambil lebih awal tetapi tidak diperlukan dibuang
  else for (const url of [...stor.keys()]) if ([...naskhah(c).map(r => r.item), ...Object.keys(c.cuba), ...(CALON[b.k] || []), ...await (ingatan.get(`cari ${b.k}`) || [])].some(id => url.startsWith(`https://archive.org/download/${id}/`))) await buang(url);
}
hadGiliran = DEADLINE;
for (const b of KITAB) if (baris.has(b.k)) await summary(baris.get(b.k));
if (barisan.length) console.log(`\nBelum selesai dalam larian ini (disambung pada larian seterusnya): ${barisan.map(b => b.k).join(', ')}`);

await simpan();
await mkdir(OUT, { recursive: true });
const out = Object.fromEntries(Object.entries(cache.kitab).filter(([, c]) => c.item).map(([k, c]) => {
  const ed = r => EDISI[r.item] || { penerbit: r.penerbit || '', edisi: r.judul || '' };
  const rs = naskhah(c), e = ed(c), fail = rs.flatMap(r => r.fail);
  const papar = fail.map(x => x.paparan?.gambar ? { lihat: x.paparan.lihat, gambar: x.paparan.gambar, off: x.paparan.off } : null);
  // Penerbit dan edisi bagi setiap fail (naskhah tambahan mungkin edisi lain)
  const info = rs.length > 1 ? rs.flatMap(r => r.fail.map(() => ({ ...ed(r), sumber: `https://archive.org/details/${r.item}` }))) : null;
  return [k, { penerbit: e.penerbit, edisi: e.edisi, sumber: `https://archive.org/details/${c.item}`, fail: fail.map(x => x.url), peta: c.peta || {}, ...(papar.some(Boolean) ? { paparan: papar } : {}), ...(info ? { info } : {}) }];
}));
await writeFile(join(OUT, 'cetakan.json'), JSON.stringify(out));
for (const [k, c] of Object.entries(out)) console.log(`${k}: ${Object.keys(c.peta).length} halaman dipetakan; contoh ${JSON.stringify(Object.entries(c.peta).slice(0, 10))}`);
// Muat turun awal yang masih berjalan tidak ditunggu
await rm(TMP, { recursive: true, force: true });
process.exit(0);
