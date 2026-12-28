/*
 * Carian teks penuh setiap muka surat: dokumen rasmi moden (PDF, FiqhData.MODEN), kitab muktabar
 * empat mazhab dan perbandingan mazhab di Shamela (FiqhData.KITAB) dan artikel fatwa daripada laman web Jabatan Mufti (FiqhData.MUFTI). Nombor muka surat kitab ialah nombor halaman Shamela,
 * jadi pautan https://shamela.ws/book/ID/N membuka muka surat yang sama.
 *
 * Teks dan indeks dibina semasa pemasangan (scripts/muat-rujukan.mjs) ke dalam folder aset worker:
 *   rujukan/meta.json          { docs: { k: bilangan muka surat }, N: jumlah muka surat, avgdl }
 *   rujukan/i/<baldi>.json     (BUCKETS fail) { istilah: [[k, n, berat], ...] }  berat = bahagian BM25 bagi kekerapan dan panjang muka surat
 *   rujukan/p/<k>/<c>.json     teks muka surat c*PAGES+1 .. (c+1)*PAGES (PDF: n bermula dari 1, sama seperti #page=n;
 *                              kitab: halaman Shamela). Muka surat dikumpul supaya puluhan ribu halaman kitab kekal di bawah
 *                              had bilangan fail aset Cloudflare.
 *   rujukan/m/<k>/<c>.json     laman Mufti sahaja: [url, tajuk, tarikh] artikel bagi setiap muka surat dalam rujukan/p/<k>/<c>.json
 * Aset ini tidak dihidangkan terus kepada umum (run_worker_first); pelayan hanya memetik muka surat yang relevan.
 */
import '../../js/fiqh-data.js';

const D = globalThis.FiqhData;
export const MODEN = D.MODEN;
/*
 * Mazhab sesebuah kitab ditentukan oleh metadata kitab (FiqhData.KITAB[k].mazhab) sahaja, tidak sekali-kali oleh model.
 * Kitab tanpa medan mazhab: 'banding' jika banding: true, jika tidak 'syafii' (senarai kitab asal). Nilai yang tidak dikenali
 * memulangkan '' supaya kitab itu tidak dilabel dengan mazhab yang salah. Himpunan hadis (Bulugh al-Maram) dilabel 'hadis':
 * pengarangnya bermazhab Syafi'i, tetapi halamannya memuatkan hadis, jadi ia bukan bukti pandangan mana-mana mazhab.
 */
export const MAZHAB = ['syafii', 'hanafi', 'maliki', 'hanbali'];
export const NAMA_MAZHAB = { syafii: "Syafi'i", hanafi: 'Hanafi', maliki: 'Maliki', hanbali: 'Hanbali' };
export const mazhabKitab = b => !b || b.jenis !== 'kitab' ? '' : b.lvl === 'Hadis hukum' ? 'hadis' : b.mazhab ? (MAZHAB.includes(b.mazhab) || b.mazhab === 'banding' ? b.mazhab : '') : b.banding ? 'banding' : 'syafii';
export const KITAB = Object.entries(D.KITAB).map(([k, b]) => ({ ...b, k, jenis: 'kitab', url: D.shamela(b.id) }));
// Laman web rasmi Jabatan Mufti negeri dan portal fatwa kebangsaan (FiqhData.MUFTI); setiap laman ialah satu "dokumen"
// yang muka suratnya ialah bahagian artikel fatwa, irsyad atau soal jawab (scripts/muat-mufti.mjs)
export const MUFTI = (D.MUFTI || []).map(m => ({ ...m, jenis: 'mufti', name: m.by, url: m.laman[0] }));
export const DOC = Object.fromEntries([...MODEN.map(d => [d.k, { ...d, jenis: 'dokumen' }]), ...KITAB.map(d => [d.k, d]), ...MUFTI.map(d => [d.k, d])]);
// Lebih banyak baldi = fail indeks yang lebih kecil, jadi setiap carian membaca lebih sedikit data (indeks membesar dengan artikel Mufti)
export const BUCKETS = 2048;
export const PAGES = 50;
export const chunkPath = (k, n) => `rujukan/p/${k}/${Math.floor((n - 1) / PAGES)}.json`;
// Maklumat artikel bagi setiap muka surat laman Mufti: [[url, tajuk, tarikh], ...] sejajar dengan rujukan/p/<k>/<c>.json
export const muftiPath = (k, n) => `rujukan/m/${k}/${Math.floor((n - 1) / PAGES)}.json`;
const K1 = 1.2, B = 0.75;

const STOP = new Set(('dan yang untuk dengan dalam ini itu atau pada oleh dari daripada kepada ialah adalah tidak boleh akan juga bagi telah serta jika maka secara tersebut sebagai iaitu lebih kerana hendaklah ' +
  'the and for with that this are was were from which shall such any not have has been its their there other may also into upon its than then them they '
  ).split(/\s+/).filter(Boolean));

// Sama seperti norm() dalam index.js: buang harakat dan tanda baca supaya carian Arab, Melayu dan Inggeris konsisten
export const normText = s => String(s || '').normalize('NFKC')
  .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Arab: buang awalan "al" (dan wa/bi/fa/ka + al, li + l) serta seragamkan ta marbutah, supaya الربا, والربا dan ربا sepadan
const AR = /[\u0600-\u06FF]/;
const stem = t => !AR.test(t) ? t : t.replace(/ة/g, 'ه').replace(/^(?:[وفبك]?ال|لل)(?=..)/, '');
export const tokens = s => normText(s).split(' ').map(stem).filter(t => (AR.test(t) ? t.length >= 2 : t.length >= 3) && t.length <= 30 && !STOP.has(t));

export function bucket(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h % BUCKETS;
}

/** docs = { k: [teks muka surat 1, teks muka surat 2, ...] } -> Map(laluan aset -> kandungan) */
export function buildIndex(docs) {
  const files = new Map(), post = Array.from({ length: BUCKETS }, () => ({})), meta = { docs: {}, N: 0, avgdl: 0 };
  const all = [];
  let total = 0;
  for (const [k, pages] of Object.entries(docs)) {
    meta.docs[k] = pages.length;
    for (let c = 0; c * PAGES < pages.length; c++) files.set(`rujukan/p/${k}/${c}.json`, JSON.stringify(pages.slice(c * PAGES, (c + 1) * PAGES).map(t => String(t || ''))));
    pages.forEach((text, i) => {
      const toks = tokens(text);
      if (!toks.length) return;
      total += toks.length; meta.N++;
      const tf = new Map();
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
      all.push([k, i + 1, toks.length, tf]);
    });
  }
  meta.avgdl = meta.N ? total / meta.N : 0;
  // Berat BM25 (tanpa idf) dikira semasa bina, supaya pelayan tidak perlu memuat panjang setiap muka surat
  for (const [k, n, len, tf] of all) {
    const norm = K1 * (1 - B + B * len / meta.avgdl);
    for (const [t, f] of tf) (post[bucket(t)][t] ||= []).push([k, n, +(f * (K1 + 1) / (f + norm)).toFixed(3)]);
  }
  files.set('rujukan/meta.json', JSON.stringify(meta));
  post.forEach((p, b) => files.set(`rujukan/i/${b}.json`, JSON.stringify(p)));
  return files;
}

/*
 * Artikel laman Mufti -> muka surat indeks. Artikel panjang dipecah kepada bahagian kira-kira SEG aksara di sempadan
 * perenggan, dan setiap bahagian bermula dengan tajuk artikel supaya carian dan model tahu konteksnya.
 * laman = { k: [[url, tajuk, tarikh, teks], ...] } -> { docs: { k: [teks muka surat] }, files: Map(rujukan/m/... -> JSON) }
 */
export const SEG = 3000;
export function potong(teks, max = SEG) {
  const out = [];
  let t = String(teks || '').trim();
  while (t.length > max) {
    let i = t.lastIndexOf('\n', max);
    if (i < max / 2) i = t.lastIndexOf('. ', max) + 1;
    if (i < max / 2) i = max;
    out.push(t.slice(0, i).trim());
    t = t.slice(i).trim();
  }
  if (t) out.push(t);
  return out;
}
/* PDF (muka surat dipisahkan dengan \f): muka surat pendek yang berturutan digabung; [teks, muka surat pertama] */
export function bahagianPdf(teks, max = SEG) {
  const out = [];
  let cur = '', mula = 0;
  const tolak = () => { if (cur) out.push([cur, mula]); cur = ''; };
  String(teks).split('\f').forEach((t, i) => {
    t = t.trim();
    if (!t) return;
    if (t.length > max) { tolak(); for (const b of potong(t, max)) out.push([b, i + 1]); return; }
    if (cur && cur.length + t.length + 1 > max) tolak();
    if (!cur) mula = i + 1;
    cur = cur ? `${cur}\n${t}` : t;
  });
  tolak();
  return out;
}
export function muftiDocs(laman) {
  const docs = {}, files = new Map();
  for (const [k, artikel] of Object.entries(laman)) {
    const pages = [], info = [], ada = new Set();
    for (const [url, tajuk, tarikh, teks] of artikel) {
      // Artikel yang sama di beberapa URL (cth. dengan dan tanpa parameter) diindeks sekali sahaja
      const cap = normText(String(teks).slice(0, 600));
      if (!url || !teks || ada.has(cap)) continue;
      ada.add(cap);
      // PDF: setiap bahagian memaut ke muka suratnya sendiri
      const bahagian = String(teks).includes('\f') ? bahagianPdf(teks).map(([b, n]) => [b, `${url}#page=${n}`]) : potong(teks).map(b => [b, url]);
      for (const [b, u] of bahagian) { pages.push(b.startsWith(tajuk) ? b : `${tajuk}\n${b}`); info.push([u, tajuk, tarikh || '']); }
    }
    if (!pages.length) continue;
    docs[k] = pages;
    for (let c = 0; c * PAGES < info.length; c++) files.set(`rujukan/m/${k}/${c}.json`, JSON.stringify(info.slice(c * PAGES, (c + 1) * PAGES)));
  }
  return { docs, files };
}

const asset = async (env, path) => {
  const r = await env.RUJUKAN.fetch(new Request(`https://aset/${path}`));
  return r.ok ? r : null;
};
/*
 * Cloudflare (pelan percuma) mengehadkan setiap permintaan kepada 50 permintaan kecil (subrequest), termasuk setiap fail aset
 * RUJUKAN, panggilan model dan cache. Carian Tanya AI pernah memerlukan hampir 50 fail aset, jadi panggilan model atau
 * cache selepasnya gagal ("Too many subrequests"). Aset tidak berubah dalam satu pemasangan, jadi kandungannya disimpan
 * dalam memori isolate (paling banyak ASET_MAKS fail, yang paling lama tidak digunakan dibuang dahulu).
 */
export const ASET_MAKS = 250;   // purata fail indeks dijangka 0.28 MB dengan kitab empat mazhab; had memori Worker 128 MB
let memoAset = new WeakMap();   // env.RUJUKAN -> Map(laluan -> Promise)
/** Untuk ujian yang menukar kandungan aset dalam proses yang sama */
export const resetAset = () => { memoAset = new WeakMap(); };
function ingat(env, key, buat) {
  let m = memoAset.get(env.RUJUKAN);
  if (!m) memoAset.set(env.RUJUKAN, m = new Map());
  if (m.has(key)) { const v = m.get(key); m.delete(key); m.set(key, v); return v; }
  const v = buat().catch(e => { m.delete(key); throw e; });
  m.set(key, v);
  if (m.size > ASET_MAKS) m.delete(m.keys().next().value);
  return v;
}
const dalamMemori = (env, path) => !!memoAset.get(env.RUJUKAN)?.has(path);
// Memori menyimpan JSON, atau fungsi yang menghurainya apabila pertama kali diperlukan (assetTag)
const assetJson = async (env, path) => { const v = await ingat(env, path, async () => { const r = await asset(env, path); return r ? r.json() : null; }); return typeof v === 'function' ? v() : v; };

const META = 'rujukan/meta.json', CETAKAN = 'rujukan/cetakan.json';
/**
 * Cap kandungan (ETag) fail aset, atau '' jika tiada. Digunakan dalam kunci cache jawapan Tanya AI supaya jawapan lama
 * disegarkan apabila rujukan atau peta PDF berubah pada pemasangan baharu (cache Cloudflare tidak dikosongkan oleh pemasangan).
 */
export async function assetTag(env, path = CETAKAN) {
  if (!env.RUJUKAN) return '';
  try {
    // Kedua-dua fail ini sentiasa dibaca oleh carian selepas kunci cache dibina, jadi satu GET memberi cap dan kandungannya sekali gus
    // (HEAD kemudian GET ialah dua permintaan kecil). JSON dihurai hanya apabila diperlukan.
    return await ingat(env, 'TAG ' + path, async () => {
      const r = await asset(env, path);
      if (!r) return '';
      const teks = await r.text();
      let isi;
      ingat(env, path, async () => () => (isi === undefined ? isi = JSON.parse(teks) : isi));
      return (r.headers.get('etag') || '').replace(/[^\w-]/g, '').slice(0, 40);
    });
  } catch { return ''; }
}

/*
 * Perbandingan mazhab: selain halaman utama (Syafi'i, perbandingan, fatwa dan dokumen, tidak berubah), carian menambah paling
 * banyak satu halaman bagi setiap mazhab lain, kerana itu halaman mazhab lain tidak mengambil tempat Syafi'i atau fatwa.
 * Halaman itu diberi kepada model sebagai petikan pendek di sekitar istilah soalan (PETIK_MAKS). Ia hanya dimuat selagi jumlah
 * fail aset yang dibaca oleh satu carian tidak melebihi ASET_SOALAN (had permintaan kecil, lihat ASET_MAKS).
 */
export const PETIK_MAKS = 1000;
export const ASET_SOALAN = 32;
/** Potongan bersambung teks (paling banyak maks aksara) yang mengandungi paling banyak istilah soalan yang berbeza */
export function petikSekitar(teks, istilah, maks = PETIK_MAKS) {
  const t = String(teks || '');
  if (t.length <= maks) return t;
  const cari = new Set(istilah), kena = [];
  for (const m of t.matchAll(/\S+/g)) for (const w of tokens(m[0])) if (cari.has(w)) kena.push([m.index, w]);
  let mula = 0, terbaik = 0;
  for (let i = 0; i < kena.length; i++) {
    const set = new Set();
    for (let j = i; j < kena.length && kena[j][0] < kena[i][0] + maks * 0.8; j++) set.add(kena[j][1]);
    if (set.size > terbaik) { terbaik = set.size; mula = kena[i][0]; }
  }
  // Mula di awal ayat atau perenggan jika ia dekat, jika tidak di awal perkataan itu
  const awal = Math.max(0, mula - 150), sebelum = t.slice(awal, mula), s = Math.max(sebelum.lastIndexOf('\n'), sebelum.lastIndexOf('. '));
  mula = Math.min(awal === 0 && s < 0 ? 0 : s >= 0 ? awal + s + 1 : mula, t.length - maks);
  const p = t.slice(mula, mula + maks), z = mula + maks < t.length ? p.lastIndexOf(' ') : -1;
  return (z > 0 ? p.slice(0, z) : p).trim();
}

/** Teks satu muka surat, atau null */
export async function page(env, k, n) {
  if (!env.RUJUKAN || !DOC[k] || !(n >= 1)) return null;
  const list = await assetJson(env, chunkPath(k, n));
  const t = list && list[(n - 1) % PAGES];
  return typeof t === 'string' ? t : null;
}

const SOAL = new Set('apakah adakah bolehkah bagaimana bagaimanakah kenapa mengapa siapa bilakah dimanakah benarkah perlukah wajibkah haramkah'.split(' '));
/** Cari muka surat paling relevan (BM25). Memulangkan [{ id, k, n, skor, teks }]
 *  asal: soalan asal pengguna (sebelum diperluas); jika diberi, artikel Mufti mesti mengandungi sekurang-kurangnya satu
 *  daripada istilah paling jarang dalam soalan itu (cth. "najis" bagi "Adakah sah solat jika terkena najis?") */
export async function search(env, query, limit = 6, asal = '') {
  if (!env.RUJUKAN) return [];
  let dibaca = 0;
  const baca = p => { if (!dalamMemori(env, p)) dibaca++; return assetJson(env, p); };
  const meta = await baca(META);
  if (!meta || !meta.N) return [];
  const terms = [...new Set(tokens(query))].slice(0, 24);
  if (!terms.length) return [];
  // Paling banyak MAKS_BALDI fail indeks (had permintaan kecil, lihat ASET_MAKS); istilah soalan asal didahulukan dalam query
  const N = meta.N, byBucket = new Map();
  for (const t of terms) { const b = bucket(t); if (!byBucket.has(b) && byBucket.size >= MAKS_BALDI) continue; if (!byBucket.has(b)) byBucket.set(b, []); byBucket.get(b).push(t); }
  const idx = await Promise.all([...byBucket.keys()].map(b => baca(`rujukan/i/${b}.json`)));
  // Istilah paling jarang dalam soalan asal (separuh daripada istilahnya, sekurang-kurangnya satu); perkataan tanya diabaikan
  const ada = new Map();
  [...byBucket.values()].forEach((ts, i) => { for (const t of ts) if (idx[i] && idx[i][t]) ada.set(t, idx[i][t].length); });
  const istilahAsal = [...new Set(tokens(asal))].filter(t => !AR.test(t) && !SOAL.has(t) && ada.has(t)).sort((a, b) => ada.get(a) - ada.get(b));
  const jarang = istilahAsal.length ? new Set(istilahAsal.slice(0, Math.max(1, Math.floor(istilahAsal.length / 2)))) : null;
  const score = new Map();
  [...byBucket.values()].forEach((ts, i) => {
    const p = idx[i] || {};
    for (const t of ts) {
      const list = p[t];
      if (!list) continue;
      const idf = Math.log(1 + (N - list.length + 0.5) / (list.length + 0.5));
      for (const [k, n, w] of list) {
        const id = `${k}:${n}`, s = idf * w;
        const cur = score.get(id) || { k, n, skor: 0, padan: 0, jarang: false };
        cur.skor += s; cur.padan++;
        if (jarang && jarang.has(t)) cur.jarang = true;
        score.set(id, cur);
      }
    }
  });
  // Utamakan muka surat yang mengandungi lebih banyak istilah berbeza
  // Buang muka surat yang hanya berkongsi istilah umum (cth. "hukum") dengan soalan
  const ranked = [...score.values()].map(x => ({ ...x, skor: x.skor * (1 + 0.3 * (x.padan - 1)) })).sort((a, b) => b.skor - a.skor);
  // Kitab Arab dan dokumen moden disaring berasingan (skor teks Melayu lebih tinggi daripada teks Arab), supaya kedua-duanya diberi kepada model
  const moden = ranked.filter(x => jenisDoc(x.k) === 'dokumen'), muftiSemua = ranked.filter(x => jenisDoc(x.k) === 'mufti' && (!jarang || x.jarang));
  // Dokumen moden dibandingkan juga dengan artikel Mufti (kedua-duanya teks Melayu/Inggeris): muka surat PDF yang jauh lebih
  // lemah daripada artikel Mufti terbaik (cth. hanya berkongsi istilah umum) tidak diberi kepada model
  const atasModen = Math.max(moden[0] ? moden[0].skor : 0, muftiSemua[0] ? muftiSemua[0].skor * 0.6 : 0);
  const pick = (list, n) => list.filter(x => x.skor >= atasModen * 0.4).slice(0, n);
  let kitab = ranked.filter(x => DOC[x.k] && DOC[x.k].jenis === 'kitab');
  // Halaman kitab yang mempunyai gambar muka surat cetakan yang disahkan (OCR) diutamakan sedikit; halaman lain tetap diberi
  // dan dipaparkan dengan teks halaman Shamela, dengan nota bahawa gambar cetakannya belum tersedia
  const cetak = kitab.length && env.RUJUKAN ? await baca(CETAKAN).catch(() => null) : null;
  if (cetak) kitab = kitab.map(x => adaGambar(cetak, x.k, x.n) ? { ...x, skor: x.skor * 1.15 } : x).sort((a, b) => b.skor - a.skor);
  // Mazhab lain: halaman terbaik setiap mazhab, jika kaitannya setanding dengan halaman kitab terbaik
  const mz = x => mazhabKitab(DOC[x.k]), bandingan = [];
  for (const x of kitab) if (['hanafi', 'maliki', 'hanbali'].includes(mz(x)) && x.skor >= kitab[0].skor * 0.4 && !bandingan.some(y => mz(y) === mz(x))) bandingan.push(x);
  kitab = kitab.filter(x => ['syafii', 'hadis', 'banding'].includes(mz(x)));
  // Kitab: utamakan kitab yang berbeza (cth. matan, syarah dan kitab moden) sebelum halaman kedua kitab yang sama
  const pelbagai = (list, n) => {
    const ok = list.filter(x => x.skor >= kitab[0].skor * 0.4), dulu = [], kemudian = [], ada = new Set();
    for (const x of ok) (ada.has(x.k) ? kemudian : (ada.add(x.k), dulu)).push(x);
    return [...dulu, ...kemudian].slice(0, n);
  };
  // Laman Mufti: artikel berbeza dahulu, dan negeri yang berbeza sebelum artikel kedua dari negeri yang sama.
  // Skor dibandingkan dengan dokumen moden (kedua-duanya teks Melayu), supaya artikel yang lemah kaitannya tidak diberi.
  const mufti = await pilihMufti(baca, muftiSemua, moden[0] ? moden[0].skor : 0);
  const nk = kitab.length ? Math.min(mufti.length ? 3 : 4, Math.ceil(limit / 2)) : 0;
  // Satu tempat sahaja untuk kitab perbandingan selagi ada halaman Syafi'i yang berkaitan
  const banding = pelbagai(kitab.filter(x => mz(x) === 'banding'), nk);
  const syafii = pelbagai(kitab.filter(x => mz(x) !== 'banding'), nk - (banding.length ? 1 : 0));
  const top = [...(moden.length ? pick(moden, limit - Math.min(nk, kitab.length) - mufti.length) : []), ...mufti, ...syafii, ...banding.slice(0, nk - syafii.length)];
  const adaModen = top.some(x => jenisDoc(x.k) === 'dokumen');
  const chunks = new Map(top.map(x => [chunkPath(x.k, x.n), null]));
  let akan = dibaca + (adaModen && !dalamMemori(env, 'rujukan/gambar.json') ? 1 : 0) + [...chunks.keys()].filter(p => !dalamMemori(env, p)).length;
  for (const x of bandingan) {
    const p = chunkPath(x.k, x.n), baru = !chunks.has(p) && !dalamMemori(env, p);
    if (baru && akan >= ASET_SOALAN) continue;
    if (baru) akan++;
    chunks.set(p, null); top.push({ ...x, lain: true });
  }
  await Promise.all([...chunks.keys()].map(async p => chunks.set(p, await baca(p))));
  const texts = top.map(x => { const l = chunks.get(chunkPath(x.k, x.n)); const t = l && l[(x.n - 1) % PAGES]; return typeof t === 'string' ? t : null; });
  const gambar = adaModen ? await baca('rujukan/gambar.json') : null;
  return top.map((x, i) => {
    const jenis = jenisDoc(x.k), isK = jenis === 'kitab', teks = texts[i] || '';
    if (jenis === 'mufti') return { id: `mufti:${x.k}:${x.n}`, k: x.k, n: x.n, skor: +x.skor.toFixed(2), teks, url: x.url, tajuk: x.tajuk, tarikh: x.tarikh };
    // Dokumen moden: gambar satu muka surat (rujukan/g/<k>/<n>.jpg) jika telah dijana semasa pemasangan
    const g = !isK && gambar && x.n <= (gambar[x.k] || 0);
    return { id: `${isK ? 'kitab' : 'pdf'}:${x.k}:${x.n}`, k: x.k, n: x.n, skor: +x.skor.toFixed(2), teks, ...(x.lain ? { petik: petikSekitar(teks, terms) } : {}), ...(isK ? { cetak: cetakPdf(cetak && cetak[x.k], x.n) } : g ? { gambar: gambarPath(x.k, x.n) } : {}) };
  }).filter(x => x.teks);
}

const jenisDoc = k => DOC[k] ? DOC[k].jenis : '';
export const MUFTI_MAKS = 3;
export const MAKS_BALDI = 14;
/* Pilih paling banyak MUFTI_MAKS bahagian artikel Mufti: satu bahagian bagi setiap artikel, negeri berbeza didahulukan */
async function pilihMufti(baca, list, skorModen) {
  if (!list.length) return [];
  const had = Math.max(list[0].skor, skorModen) * 0.4, calon = list.filter(x => x.skor >= had).slice(0, 6);
  let dulu, kemudian;
  // Maklumat empat calon pertama biasanya mencukupi; dua lagi dimuat hanya jika belum ada MUFTI_MAKS negeri yang berbeza
  for (const n of [4, 6]) {
    const L = calon.slice(0, n), info = new Map(L.map(x => [muftiPath(x.k, x.n), null]));
    await Promise.all([...info.keys()].map(async p => info.set(p, await baca(p))));
    dulu = []; kemudian = [];
    const url = new Set(), negeri = new Set();
    for (const x of L) {
      // Satu bahagian bagi setiap artikel (bahagian PDF berbeza hanya berbeza #page)
      const a = (info.get(muftiPath(x.k, x.n)) || [])[(x.n - 1) % PAGES], asal = a && a[0].split('#')[0];
      if (!a || url.has(asal)) continue;
      url.add(asal);
      const y = { ...x, url: a[0], tajuk: a[1], tarikh: a[2] };
      (negeri.has(x.k) ? kemudian : (negeri.add(x.k), dulu)).push(y);
    }
    if (dulu.length >= MUFTI_MAKS || calon.length <= n) break;
  }
  return [...dulu, ...kemudian].slice(0, MUFTI_MAKS);
}

/** Laluan pelayan bagi gambar satu muka surat dokumen moden (lihat /halaman dalam app.js) */
export const gambarPath = (k, n) => `/halaman/${k}/${n}.jpg`;
export const gambarAset = (k, n) => `rujukan/g/${k}/${n}.jpg`;

/** rujukan/cetakan.json (peta halaman Shamela -> muka surat cetakan), atau null jika tiada */
export const muatCetakan = env => env.RUJUKAN ? assetJson(env, CETAKAN).catch(() => null) : Promise.resolve(null);
/** Halaman kitab ini mempunyai gambar muka surat cetakan yang disahkan */
export const adaGambar = (cetak, k, n) => !!(cetak && cetakPdf(cetak[k], n)?.gambar_url);

/** Pautan yang membuka PDF asal pada muka surat itu */
export const pageUrl = (k, n) => DOC[k].jenis === 'kitab' ? D.shamela(DOC[k].id, n) : DOC[k].jenis === 'mufti' ? DOC[k].url : `${DOC[k].url}#page=${n}`;

/** URL muka surat daripada templat: {n} = indeks muka surat, {n4} = indeks empat digit (nama fail dalam _jp2.zip) */
export const isiMuka = (templat, n) => templat.replace('{n4}', String(n).padStart(4, '0')).replace('{n}', n);

/*
 * Edisi cetakan dan PDF bergambar bagi setiap kitab (rujukan/cetakan.json, dibina oleh scripts/padan-pdf.mjs):
 *   { k: { penerbit, edisi, sumber, fail: [url PDF], peta: { halamanShamela: [indeksFail, mukaSuratPdf] },
 *          paparan: [{ gambar, lihat, off } atau null bagi setiap fail],
 *          info: [{ penerbit, edisi, sumber } bagi setiap fail] (hanya jika kitab menggunakan lebih daripada satu naskhah) } }
 * Peta dibina dengan OCR: setiap muka surat PDF dibaca dan dipadankan dengan teks halaman Shamela. Halaman yang tiada
 * dalam peta belum disahkan pada PDF. paparan: templat URL gambar satu muka surat dan halaman BookReader archive.org
 * ({n} = muka surat PDF + off; lihat isiMuka), yang jauh lebih ringan daripada PDF penuh.
 */
export function cetakPdf(c, n) {
  if (!c) return null;
  const m = c.peta && c.peta[n], url = m && (c.fail || [])[m[0]];
  // Naskhah tambahan (jilid atau edisi lain) membawa penerbit dan edisinya sendiri dalam c.info[indeks fail]
  const fi = m && c.info && c.info[m[0]];
  const info = { penerbit: (fi || c).penerbit || '', edisi: (fi || c).edisi || '' };
  if (!url) return info;
  const v = (c.paparan || [])[m[0]], leaf = v && m[1] + (v.off || 0);
  const papar = v && v.gambar ? { gambar_url: isiMuka(v.gambar, leaf), lihat_url: isiMuka(v.lihat, leaf) } : {};
  return { ...info, pdf: m[1], pdf_url: `${url}#page=${m[1]}`, ...papar };
}

/* Juz dan halaman cetakan yang tertera pada halaman Shamela, cth. "[الجزء: 1 ¦ الصفحة: 142]" */
const DIGIT = s => String(s).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660);
export function cetakan(teks) {
  const m = String(teks || '').match(/الجزء\s*:\s*([٠-٩\d]+)\s*¦?\s*الصفحة\s*:\s*([٠-٩\d]+)/) || String(teks || '').match(/()الصفحة\s*:\s*([٠-٩\d]+)/);
  return m ? { jilid: m[1] ? DIGIT(m[1]) : '', halaman: DIGIT(m[2]) } : { jilid: '', halaman: '' };
}

/* Dua dokumen moden dalam Bahasa Inggeris dan kitab dalam Bahasa Arab: tambah istilah Inggeris dan Arab bagi soalan dalam Bahasa Melayu */
const GLOSARI = {
  riba: 'usury interest', faedah: 'interest riba', bunga: 'interest riba', pinjaman: 'loan qard', hutang: 'debt dayn',
  saham: 'shares stock equity securities', pelaburan: 'investment', pelabur: 'investor investment', dagang: 'trading trade', dagangan: 'trading',
  kripto: 'cryptocurrency digital currency bitcoin', bitcoin: 'cryptocurrency digital currency', mata: 'currency', wang: 'money currency', matawang: 'currency',
  forex: 'foreign exchange currency sarf', tukaran: 'exchange sarf', emas: 'gold', perak: 'silver', insurans: 'insurance takaful', takaful: 'insurance tabarru',
  jual: 'sale bay', beli: 'sale purchase', jualbeli: 'sale contract', sewa: 'lease ijarah rent', ansuran: 'instalment deferred payment', tangguh: 'deferred',
  denda: 'penalty late payment', gadai: 'pawn rahn collateral', cagaran: 'collateral rahn', syarikat: 'company partnership', perkongsian: 'partnership musharakah',
  untung: 'profit', keuntungan: 'profit', rugi: 'loss', zakat: 'zakah', wakaf: 'waqf endowment', sukuk: 'bonds sukuk', bon: 'bonds sukuk', opsyen: 'options derivatives',
  hadapan: 'futures forward', niaga: 'trade business', perjudian: 'gambling maysir', judi: 'gambling maysir', spekulasi: 'speculation gharar', gharar: 'uncertainty',
  perubatan: 'medical medicine', ubat: 'medicine drugs', organ: 'organ transplant', derma: 'donation', pemindahan: 'transplant', rawatan: 'treatment medical',
  bayi: 'baby infant', tabung: 'fund', uji: 'test', kahwin: 'marriage', nikah: 'marriage', cerai: 'divorce', talak: 'divorce', wanita: 'women', haid: 'menstruation',
  kad: 'card', kredit: 'credit card', bank: 'banking bank', perbankan: 'banking', akaun: 'account deposit', simpanan: 'deposit savings', dividen: 'dividend',
  hibah: 'gift hibah', komisen: 'commission fee', upah: 'wage fee ujrah', yuran: 'fee', mudarabah: 'profit sharing', musyarakah: 'musharakah partnership',
  murabahah: 'murabahah cost plus', tawarruq: 'tawarruq commodity', inah: 'inah', wadiah: 'wadiah safekeeping', ejen: 'agent agency wakalah', wakalah: 'agency agent',
  halal: 'permissible lawful', haram: 'prohibited unlawful', hukum: 'ruling', makanan: 'food', daging: 'meat', sembelihan: 'slaughter', alkohol: 'alcohol',
  vaksin: 'vaccine', gelatin: 'gelatin', rokok: 'smoking tobacco', vape: 'smoking', internet: 'internet', talian: 'online electronic', melabur: 'investment invest', labur: 'investment'
};
// Istilah fiqh dalam kitab Arab
const ARAB = {
  riba: 'ربا', faedah: 'ربا', bunga: 'ربا', pinjaman: 'قرض', hutang: 'دين قرض', jual: 'بيع', beli: 'بيع شراء', jualbeli: 'بيع', emas: 'ذهب', perak: 'فضة',
  tukaran: 'صرف', forex: 'صرف', mata: 'نقد', wang: 'دراهم دنانير نقد', sewa: 'إجارة', upah: 'إجارة أجرة', gadai: 'رهن', cagaran: 'رهن', syarikat: 'شركة', perkongsian: 'شركة',
  mudarabah: 'قراض مضاربة', untung: 'ربح', keuntungan: 'ربح', ansuran: 'أجل', tangguh: 'أجل', hibah: 'هبة', hadiah: 'هبة هدية', wakaf: 'وقف', wasiat: 'وصية', ejen: 'وكالة',
  wakalah: 'وكالة', judi: 'قمار ميسر', perjudian: 'قمار', gharar: 'غرر', zakat: 'زكاة', nisab: 'نصاب', fitrah: 'فطر', haul: 'حول', perniagaan: 'تجارة', niaga: 'تجارة',
  solat: 'صلاة', sembahyang: 'صلاة', jemaah: 'جماعة', jumaat: 'جمعة', musafir: 'سفر مسافر', jamak: 'جمع', qasar: 'قصر', qada: 'قضاء', azan: 'أذان', imam: 'إمام', makmum: 'مأموم',
  wuduk: 'وضوء', mandi: 'غسل', junub: 'جنابة', tayammum: 'تيمم', najis: 'نجاسة نجس', haid: 'حيض', nifas: 'نفاس', air: 'ماء', kiblat: 'قبلة', aurat: 'عورة',
  puasa: 'صوم صيام', sahur: 'سحور', fidyah: 'فدية', kafarah: 'كفارة', iktikaf: 'اعتكاف', haji: 'حج', umrah: 'عمرة', korban: 'أضحية', akikah: 'عقيقة',
  nikah: 'نكاح', kahwin: 'نكاح', wali: 'ولي', mahar: 'صداق مهر', talak: 'طلاق', cerai: 'طلاق', idah: 'عدة', rujuk: 'رجعة', nafkah: 'نفقة', susuan: 'رضاع',
  faraid: 'فرائض ميراث', pusaka: 'ميراث', waris: 'ميراث وارث', nazar: 'نذر', sumpah: 'يمين', makanan: 'أطعمة', sembelihan: 'ذبائح ذكاة', arak: 'خمر', alkohol: 'خمر مسكر',
  mayat: 'ميت جنازة', jenazah: 'جنازة', kubur: 'قبر', doa: 'دعاء', niat: 'نية', saham: 'شركة', insurans: 'غرر', denda: 'غرامة', curi: 'سرقة', zina: 'زنا'
};
export function expand(q) {
  const extra = [];
  for (const t of normText(q).split(' ')) { if (GLOSARI[t]) extra.push(GLOSARI[t]); if (ARAB[t]) extra.push(ARAB[t]); }
  return extra.length ? `${q} ${extra.join(' ')}` : q;
}

/* Blok teks untuk model: setiap muka surat dengan id pdf:k:n, kitab:k:n atau mufti:k:n */
export const PDF_MAX = 3500;
// Jumlah teks semua muka surat (dahulu 8 x PDF_MAX = 28,000). Halaman perbandingan mazhab dan arahan "mazhab" dimuatkan dalam
// saiz lama: hanya apabila jumlah ini dicapai, muka surat yang paling panjang dipendekkan sama rata.
export const TEKS_MAKS = 25300;
export function hadTeks(hits) {
  const baki = TEKS_MAKS - hits.reduce((a, h) => a + (h.petik || '').length, 0);
  const L = hits.filter(h => !h.petik).map(h => Math.min(h.teks.length, PDF_MAX)).sort((a, b) => a - b);
  let guna = 0;
  for (let i = 0; i < L.length; i++) {
    const rata = Math.floor((baki - guna) / (L.length - i));
    if (L[i] > rata) return rata;
    guna += L[i];
  }
  return PDF_MAX;
}
const LABEL_KITAB = b => { const m = mazhabKitab(b); return m === 'banding' ? 'kitab perbandingan mazhab' : m === 'hadis' ? 'kitab hadis hukum' : m ? `kitab mazhab ${NAMA_MAZHAB[m]}` : 'kitab'; };
export const pagesText = hits => { const had = hadTeks(hits); return hits.map(h => {
  const d = DOC[h.k], teks = h.petik || h.teks.slice(0, had);
  if (d.jenis === 'mufti') return `[${h.id}] (laman rasmi Jabatan Mufti, negeri: ${d.negeri}) ${d.by}: "${h.tajuk}"${h.tarikh ? `, ${h.tarikh}` : ''}. ${h.url}\n${teks}`;
  return d.jenis === 'kitab'
    ? `[${h.id}] (${LABEL_KITAB(d)}) ${d.name} (${d.ar}), ${d.by}. Halaman Shamela ${h.n}.\n${teks}`
    : `[${h.id}] (dokumen) ${d.name}, ${d.by}. Muka surat PDF ${h.n}.\n${teks}`;
}).join('\n\n'); };
