/*
 * Padanan mengikut rangka huruf, untuk imbasan yang tidak dapat dipadankan perkataan demi perkataan (padan dalam padan-pdf.mjs):
 *   - cetakan lama yang rapat: OCR mencantum atau memecahkan perkataan dan tersilap titik huruf;
 *   - kitab dengan halaman Shamela yang pendek (cth. satu hadis): satu muka surat cetakan mengandungi beberapa halaman Shamela.
 * Jarak antara perkataan dibuang, huruf yang hanya berbeza titik disamakan (rasm), dan jujukan GRAM huruf dibandingkan. Jujukan yang
 * terdapat pada banyak halaman kitab (lafaz lazim) tidak dikira. Halaman diterima hanya jika sebahagian besar jujukan jarangnya ada pada
 * muka surat itu dan ia jelas mengatasi semua halaman lain di luar kelompok yang bersebelahan.
 */
const RASM = {};
for (const [k, v] of Object.entries({ ا: 'أإآٱىء', ب: 'تثنيئیېپٹے', ح: 'جخچ', د: 'ذڈ', ر: 'زژڑ', س: 'ش', ص: 'ض', ط: 'ظ', ع: 'غ', ف: 'قڤ', ك: 'کگڪ', ه: 'ةہھۀە', و: 'ؤۆۇ' })) { RASM[k] = k; for (const c of v) RASM[c] = k; }
RASM['ل'] = 'ل'; RASM['م'] = 'م';
export const GRAM = 7;
const HURUF = [...new Set(Object.values(RASM))], KOD = Object.fromEntries(Object.entries(RASM).map(([c, k]) => [c, HURUF.indexOf(k)]));
const ASAS = HURUF.length, KUASA = ASAS ** GRAM, HLM = 16384;
export const rangka = s => { let o = ''; for (const c of String(s).normalize('NFKC')) if (RASM[c]) o += RASM[c]; return o; };
/** Jujukan GRAM huruf sebagai nombor (tepat, tanpa pertembungan) */
function jujukan(s) {
  const g = new Set();
  let v = 0, n = 0;
  for (const c of String(s).normalize('NFKC')) { const k = KOD[c]; if (k === undefined) continue; v = (v * ASAS + k) % KUASA; if (++n >= GRAM) g.add(v); }
  return g;
}

/** Indeks jujukan huruf semua halaman Shamela sebuah kitab: satu tatasusunan nombor tersusun (jujukan * HLM + halaman), jimat memori bagi kitab besar */
export function indeksHuruf(teks) {
  if (teks.length >= HLM) throw new Error('terlalu banyak halaman');
  const had = Math.max(4, teks.length * 0.01), semua = new Float64Array(teks.reduce((n, t) => n + t.normalize('NFKC').length, 0));
  let j = 0;
  teks.forEach((t, i) => { for (const x of jujukan(t)) semua[j++] = x * HLM + i; });
  const kunci = semua.slice(0, j).sort();
  const berat = new Uint32Array(teks.length);
  for (let a = 0, b; a < kunci.length; a = b) {
    const x = Math.floor(kunci[a] / HLM);
    for (b = a + 1; b < kunci.length && Math.floor(kunci[b] / HLM) === x;) b++;
    if (b - a <= had) for (let i = a; i < b; i++) berat[kunci[i] % HLM]++;
  }
  return { kunci, berat, had };
}
function cari({ kunci, had }, x) {
  let lo = 0, hi = kunci.length;
  while (lo < hi) { const m = (lo + hi) >>> 1; if (kunci[m] < x * HLM) lo = m + 1; else hi = m; }
  const o = [];
  for (; lo < kunci.length && kunci[lo] < (x + 1) * HLM; lo++) { if (o.length >= had) return []; o.push(kunci[lo] % HLM); }
  return o;
}

export const AMBANG = { liput: 0.12, kena: 25, beza: 2.5, kelompok: 6 };
/** Halaman Shamela pada satu muka surat cetakan: { n, s, lain: [[halaman bersebelahan yang turut ada, skor]] } atau null */
export function padanHuruf(teks, indeks, a = AMBANG) {
  const G = jujukan(teks), w = new Map();
  const { berat } = indeks;
  for (const x of G) for (const i of cari(indeks, x)) w.set(i, (w.get(i) || 0) + 1);
  const senarai = [...w].map(([i, c]) => ({ i, c, s: c / Math.max(1, Math.min(berat[i], G.size)) })).filter(x => x.c >= 8).sort((x, y) => y.c - x.c);
  const b = senarai[0];
  if (!b || b.c < a.kena || b.s < a.liput) return null;
  const luar = senarai.find(x => Math.abs(x.i - b.i) > a.kelompok);
  if (luar && b.c < luar.c * a.beza) return null;
  const lain = senarai.filter(x => x !== b && x.c >= a.kena && x.s >= Math.max(a.liput, b.s * 0.5) && Math.abs(x.i - b.i) <= a.kelompok).map(x => [x.i + 1, +x.s.toFixed(2)]).sort((x, y) => x[0] - y[0]);
  return { n: b.i + 1, s: +b.s.toFixed(2), lain };
}
