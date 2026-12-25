/*
 * Ukur carian bank soalan (js/fiqh-bank.js + FiqhPadan dalam js/fiqh-soalan.js) dengan soalan pelajar berlabel dalam uji-bank.json.
 * Jangkaan ditulis berasingan daripada kod padanan. Set simpanan (kira-kira 40%, mengikut cincang soalan) tidak digunakan untuk menala.
 * Guna: node uji-bank.mjs [tala|simpanan|semua] [--butir]
 */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const baca = f => readFileSync(new URL(f, import.meta.url), 'utf8');
export const DATA = JSON.parse(baca('./uji-bank.json'));
const cincang = s => { let h = 0x811c9dc5; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return h; };
export const setBagi = q => cincang(q) % 5 < 2 ? 'simpanan' : 'tala';

/** FiqhPadan sebenar daripada fail pelayar */
export const padan = () => runInNewContext(`${baca('../js/fiqh-soalan.js').replace(/^if \(typeof module.*$/m, '')}\nFiqhPadan`, {});

/** Muat modul pelayar yang sebenar dalam konteks kosong, dengan senarai soalan daripada pelayan (bentuk GET /soalan) */
export async function muatBank(senarai) {
  const ctx = { console, setTimeout, clearTimeout, URL, window: {}, document: { addEventListener() {} }, store: { get: (k, d) => d }, FiqhData: { MUFTI: [] },
    fetch: async () => ({ ok: true, json: async () => ({ n: senarai.length, senarai }) }) };
  const bank = runInNewContext(`${baca('../js/fiqh-soalan.js').replace(/^if \(typeof module.*$/m, '')}\n${baca('../js/fiqh-bank.js')}\nFiqhBank`, ctx);
  await bank.muat();
  return bank;
}
/* Tukar satu perkataan yang mengubah hukum dalam setiap tajuk sebenar: tajuk asal tidak boleh ditawarkan lagi */
const TUKAR = `wanita:lelaki perempuan:lelaki lelaki:perempuan suami:isteri isteri:suami haid:nifas haid:istihadah istihadah:haid nifas:haid sebelum:selepas selepas:sebelum terlupa:sengaja sengaja:terlupa tanpa:dengan tidak:sentiasa
  imam:makmum makmum:imam qasar:tamam qada:sunat qadha’:sunat sunat:fardu jumaat:zohor witir:dhuha korban:akikah nazar:qada mani:mazi mazi:mani konvensional:islam emas:perak bapa:ibu anak:cucu fidyah:kaffarah kaffarah:fidyah talak:fasakh jamak:qasar qasar:jamak`.split(/\s+/).map(x => x.split(':'));
export function mutasi() {
  const out = [], P = padan();
  for (const [no, q] of DATA.tajuk) for (const [a, b] of TUKAR) {
    const re = new RegExp(`(^|[^a-z])${a}(?![a-z])`, 'i');
    // Tajuk yang sudah mempunyai kedua-dua perkataan menjadi ayat yang bercanggah sendiri, jadi tidak diuji
    if (re.test(q) && !P.huraikan(q).kata.includes(P.akar(b))) out.push([q.replace(re, `$1${b}`), no]);
  }
  return out;
}
export const barisUji = () => DATA.tajuk.map(([no, q]) => [String(no), q, 'wp', 'semasa', 'hukum', '', '', '', 0]);

export function ukur(bank, set = 'semua') {
  const ambil = L => L.filter(x => set === 'semua' || setBagi(x[0]) === set), tawar = q => (bank.tawaran ? bank.tawaran(q) : bank.cari(q, 0.7)).slice(0, 3).map(s => +s.id);
  const h = { n: 0, satu: 0, lima: 0, cadang: 0, tawarBetul: 0, tawarSalah: 0, perangkap: 0, perangkapKena: 0, perangkapTawar: 0, gagal: [], salah: [], kena: [] };
  for (const [q, betul] of ambil(DATA.soalan)) {
    const L = bank.cari(q).slice(0, 5).map(s => +s.id), t = tawar(q);
    h.n++; h.satu += betul.includes(L[0]); h.lima += L.some(x => betul.includes(x));
    h.cadang += (bank.cadangan ? bank.cadangan(q) : bank.cari(q, 0.55)).slice(0, 4).some(s => betul.includes(+s.id));
    if (t.some(x => betul.includes(x))) h.tawarBetul++; else if (t.length) { h.tawarSalah++; h.salah.push([q, t]); }
    if (!betul.includes(L[0])) h.gagal.push([q, betul, L]);
  }
  for (const [q, jangan] of ambil(DATA.perangkap)) {
    const t = tawar(q); h.perangkap++; h.perangkapTawar += t.length > 0;
    if (t.some(x => jangan.includes(x))) { h.perangkapKena++; h.kena.push([q, t]); } else if (t.length) h.salah.push(['(perangkap, artikel lain) ' + q, t]);
  }
  return h;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const set = process.argv.find(a => ['tala', 'simpanan', 'semua'].includes(a)) || 'tala', bank = await muatBank(barisUji()), h = ukur(bank, set);
  const p = (a, b) => `${a}/${b} (${(100 * a / b).toFixed(1)}%)`, tajuk = Object.fromEntries(DATA.tajuk);
  console.log(`Set ${set}, ${DATA.tajuk.length} tajuk\n  teratas betul: ${p(h.satu, h.n)}\n  dalam lima teratas: ${p(h.lima, h.n)}\n  cadangan semasa menaip betul: ${p(h.cadang, h.n)}\n  tawaran kuat betul: ${p(h.tawarBetul, h.n)}\n  tawaran kuat tanpa jawapan betul: ${p(h.tawarSalah, h.n)}\n  perangkap ditawarkan: ${p(h.perangkapKena, h.perangkap)}\n  perangkap dengan sebarang tawaran: ${p(h.perangkapTawar, h.perangkap)}`);
  if (process.argv.includes('--butir')) {
    for (const [q, b, L] of h.gagal) console.log(`GAGAL ${q}\n   betul: ${b.map(x => tajuk[x]).join(' | ')}\n   dapat: ${L.slice(0, 2).map(x => tajuk[x]).join(' | ')}`);
    for (const [q, t] of h.salah) console.log(`TAWARAN SALAH ${q}\n   ${t.map(x => tajuk[x]).join(' | ')}`);
    for (const [q, t] of h.kena) console.log(`PERANGKAP ${q}\n   ${t.map(x => tajuk[x]).join(' | ')}`);
  }
}
