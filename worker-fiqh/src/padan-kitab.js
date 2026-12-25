/*
 * Padankan petikan Arab dalam artikel Jabatan Mufti dengan halaman kitab muktabar di Shamela, perkataan demi perkataan dan tanpa AI.
 * Dijalankan semasa pemasangan (scripts/muat-rujukan.mjs) supaya soal jawab dalam bank soalan boleh memaparkan muka surat kitab
 * yang dipetiknya. Hanya padanan teks yang jelas diterima; nombor jilid dan halaman yang ditulis dalam artikel tidak digunakan
 * kerana ia bergantung pada edisi cetakan.
 */
import { normText, KITAB } from './rujukan.js';

// Nama kitab dalam tulisan Rumi seperti yang ditulis dalam artikel (selepas normText)
const NAMA = {
  majmu: /\bal majm(?:u|uk|oo)?\b/, mughni: /\bmughni al muhtaj\b/, raudhah: /\b(?:raudhah|raudah|raudhat|raudat|rawdah|rawdat) (?:al|at) ?t?h?(?:alibin|olibin)\b/,
  ianah: /\bi ?anah (?:al|at)? ?t?h?(?:alibin|olibin)\b/, zuhaili: /\bfiqh al islami? wa ?adillatuh/, manhaji: /\bfiqh al manhaji\b/, kifayah: /\bkifayah al akhyar\b/,
  minhaj: /\bminhaj (?:al|at) t?h?(?:alibin|olibin)\b/, asybah: /\b(?:asybah|ashbah) wa (?:al|an) ?na/, bulugh: /\bbulugh al maram\b/, bidayah: /\bbidayah al mujtahid\b/,
  fathqarib: /\bfath al qarib\b/, abisyuja: /\b(?:matan? abi syuja|ghayah wa (?:al|at) ?taqrib)/,
  // Mazhab Syafie (tambahan)
  fathmuin: /\bfath al ?mu ?in\b/, umdahsalik: /\bumdah al ?salik\b|\bumdat (?:al|as) ?salik\b/, iqna: /\bal iqna fi (?:hall|halli) alfaz\b/, nihayahzain: /\bnihaya[ht] (?:al|az) ?zain\b/,
  muhazzab: /(?<!syarh )(?<!syarah )\bal muha(?:zz|dhdh|dzdz|zdz)ab\b/, umm: /\bal umm\b/, nihayah: /\bnihaya[ht] al muhtaj\b/, tuhfah: /\btuhfa[ht] al muhtaj\b/,
  // Mazhab Hanafi
  quduri: /\bmukhtasar al (?:quduri|qaduri)\b/, nuridah: /\bnur al ?id(?:h)?ah\b/, ikhtiyar: /\bikhtiyar li ta ?lil\b/, hidayah: /\bal hidayah (?:fi )?(?:syarh|syarah|sharh)\b/, raddmuhtar: /\brad+ (?:al )?muhtar\b|\bhasyia[ht] ibn a?bidin\b/,
  // Mazhab Maliki
  risalah: /\brisalah (?:ibn )?abi zaid al qa[iy]r[ao]?wani\b/, khalil: /\bmukhtasar (?:al )?khalil\b/, qawanin: /\bqawanin al fiqhiyyah\b/, fawakih: /\bfawakih al dawani\b/, dasuqi: /\bhasyia[ht] al (?:dasuqi|dusuqi)\b/,
  // Mazhab Hanbali. "Al-Mughni" sahaja ialah Ibn Qudamah; Mughni al-Muhtaj ialah kunci mughni
  zad: /\bzad al mustaqni\b/, uddah: /\bal uddah (?:syarh|syarah|sharh)\b/, raudmurbi: /\braud(?:h|ah)? al murbi\b/, kasysyaf: /\bka(?:sy|sh|ss)+(?:y|h)?af al qina\b/, ibnqudamah: /\bal mughni\b(?! al muhtaj)/
};
// Kitab mazhab lain hanya dipadankan jika artikel itu menyebut namanya: teks yang sama dalam kitab mazhab lain bukan rujukan mufti
const MAZHAB = Object.fromEntries(KITAB.map(b => [b.k, b.mazhab]));
const perluSebut = k => ['hanafi', 'maliki', 'hanbali'].includes(MAZHAB[k]);
export const kitabDisebut = teks => { const t = normText(String(teks || '').replace(/['‘’`ʿ]/g, ' ')); return Object.keys(NAMA).filter(k => NAMA[k].test(t)); };

const N = 5;          // perkataan berturutan dalam satu kunci
const MIN = 9;        // perkataan yang sepadan sekurang-kurangnya
const MAKS = 3;       // halaman kitab bagi setiap soal jawab
export const kataArab = t => normText(String(t || '').replace(/\[[^\]]*\]/g, ' ')).split(' ').filter(w => /^[\u0600-\u06FF]+$/.test(w) && !/[٠-٩]/.test(w));

/** Petikan Arab dalam satu artikel. Ayat al-Quran tidak diambil (dipaparkan oleh QuranSrc); hadis hanya dicari dalam Bulugh al-Maram. */
export function petikanArab(teks) {
  const t = String(teks || ''), L = [...t.matchAll(/[\u0600-\u06FF][\u0600-\u06FF\s\d.,:;!?()«»"“”'‘’\-–\[\]{}﴿﴾…]{25,}/g)];
  return L.map((m, i) => {
    const hujung = m.index + m[0].length, lepas = t.slice(hujung, Math.min(L[i + 1] ? L[i + 1].index : t.length, hujung + 900)).split(/\bRujuk/i)[0];
    const surah = lepas.search(/\bSurah\b/i), riwayat = lepas.search(/\b(?:Riwayat|Hadis riwayat|HR)\b/i);
    // Pengenalan sebelum petikan: "Firman Allah SWT" bermakna ayat, "Rasulullah SAW bersabda" bermakna hadis
    const dulu = t.slice(Math.max(L[i - 1] ? L[i - 1].index + L[i - 1][0].length : 0, m.index - 160), m.index);
    // Tanda waqaf dan rasm mushaf hanya digunakan dalam teks ayat
    if (/[﴿﴾\u06D6-\u06ED\u0671]|\u0649\u0670/.test(m[0]) || /\bfirman|\bberfirman|\bayat\b/i.test(dulu) || (surah >= 0 && (riwayat < 0 || surah < riwayat))) return null;
    return { teks: m[0].replace(/\s+/g, ' ').trim(), kata: kataArab(m[0]), hadis: riwayat >= 0 || /\bsabda|\bbersabda|\bhadi[st]h?\b/i.test(dulu) };
  }).filter(p => p && p.kata.length >= MIN);
}

/**
 * entri = [{ id, teks }], kitab = { k: [teks halaman 1, ...] }
 * -> Map(id -> [{ k, n, petikan, sebut }]) dengan sebut = artikel itu menyebut nama kitab tersebut
 */
export function padanKitab(entri, kitab) {
  const P = [], kunci = new Map();
  for (const e of entri) {
    const sebut = new Set(kitabDisebut(e.teks));
    for (const p of petikanArab(e.teks)) {
      const i = P.push({ ...p, id: e.id, sebut, calon: [] }) - 1;
      for (let a = 0; a + N <= p.kata.length; a++) {
        const s = p.kata.slice(a, a + N).join(' ');
        if (!kunci.has(s)) kunci.set(s, []);
        kunci.get(s).push([i, a]);
      }
    }
  }
  // Hadis dalam artikel yang tidak menyebut kitab: kitab fiqh yang kebetulan memetik hadis yang sama bukan rujukan artikel itu
  const NABI = /صلي الله عليه وسلم/;
  for (const p of P) if (!p.hadis && NABI.test(p.kata.join(' ')) && !p.sebut.size) p.hadis = true;
  for (const [k, halaman] of Object.entries(kitab)) halaman.forEach((teks, h) => {
    const w = kataArab(teks), kena = new Map();
    for (let a = 0; a + N <= w.length; a++) for (const [i, x] of kunci.get(w.slice(a, a + N).join(' ')) || []) {
      if (!kena.has(i)) kena.set(i, new Set());
      for (let z = 0; z < N; z++) kena.get(i).add(x + z);
    }
    for (const [i, set] of kena) { const p = P[i]; if (set.size >= MIN && (!p.hadis || k === 'bulugh')) p.calon.push({ k, n: h + 1, kira: set.size, liput: set.size / p.kata.length }); }
  });
  const hasil = new Map();
  for (const p of P) {
    // Kitab yang disebut dalam artikel didahulukan; kitab lain hanya jika hampir keseluruhan petikan panjang itu ada di situ
    const c = p.calon.map(x => ({ ...x, sebut: p.sebut.has(x.k) })).filter(x => (x.sebut || !perluSebut(x.k)) && (x.sebut || p.hadis ? x.liput >= 0.4 || x.kira >= 25 : x.liput >= 0.8 && x.kira >= 12))
      .sort((a, b) => b.sebut - a.sebut || b.kira - a.kira)[0];
    if (!c) continue;
    const L = hasil.get(p.id) || []; hasil.set(p.id, L);
    if (L.length < MAKS && !L.some(x => x.k === c.k && x.n === c.n)) L.push({ k: c.k, n: c.n, petikan: p.teks.slice(0, 500), sebut: c.sebut });
  }
  return hasil;
}
