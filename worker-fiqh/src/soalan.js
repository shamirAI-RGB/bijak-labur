/*
 * Bank soalan: soal jawab hukum, irsyad dan fatwa yang ditulis oleh Jabatan Mufti sendiri (js/fiqh-data.js, MUFTI), supaya
 * pengguna mendapat jawapan rasmi bersama dalilnya tanpa AI, tanpa log masuk dan tanpa mengurangkan baki soalan.
 * Tiada jawapan yang dijana: soalan, ringkasan, huraian dan dalil ialah teks asal artikel, dengan pautan ke laman jabatan.
 *
 * Dibina semasa pemasangan oleh scripts/muat-rujukan.mjs daripada artikel yang dimuat oleh scripts/muat-mufti.mjs:
 *   rujukan/soalan.json        { n, senarai: [[id, soalan, k, bab, jenis, tarikh, kata carian, konteks, 1 jika kitab dipetik atau 2 jika hanya bab berkaitan], ...] } (yang bertajuk jelas dan berdalil dahulu)
 *   rujukan/s/<baldi>.json     { id: { q, k, bab, jenis, tarikh, url, tanya, ringkas, isi, penuh, quran, hadis, kitab } }
 * Id terbit daripada alamat artikel, jadi pautan kekal sama selepas pemasangan semula.
 */
import { padanKitab } from './padan-kitab.js';
import { babKitab, topikSoalan } from './bab-kitab.js';
import { normText, DOC, pageUrl, cetakPdf, muatCetakan, page } from './rujukan.js';

export const BALDI_SOALAN = 512;
const MAKS_ISI = 4500, MAKS_TANYA = 900, MAKS_RINGKAS = 2500;

/* ---------- Id dan baldi ---------- */
const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
export const idSoalan = (k, kunci) => `${k}-${fnv(kunci, 0x811c9dc5).toString(36).padStart(7, '0')}${fnv(kunci + '#', 0x1234567).toString(36).padStart(7, '0')}`;
export const ID_SOALAN = /^[a-z]{2,12}-[a-z0-9]{14}$/;
export const laluanSoalan = id => `rujukan/s/${fnv(id, 0x811c9dc5) % BALDI_SOALAN}.json`;

/* ---------- Bab ---------- */
const BAB = [
  ['hadis', /\b(hadis|hadith|sanad|perawi|riwayat palsu)\b/i],
  ['jenazah', /\b(jenazah|mayat|si mati|kubur|kuburan|perkuburan|talkin|tahlil|kematian|arwah|kafan|pusara)\b/i],
  ['haji', /\b(haji|umrah|korban|qurban|akikah|aqiqah|ihram|tawaf|sa['’]?ie|miqat|mina|arafah|kaabah|badal|dam)\b/i],
  ['puasa', /\b(puasa|berpuasa|ramadan|ramadhan|sahur|berbuka|berbuka|iktikaf|fidyah|tarawih|terawih|lailatul|syawal|imsak)\b/i],
  ['zakat', /\b(zakat|fitrah|asnaf|nisab|haul|muallaf|sedekah|bersedekah|wakaf|infaq|infak)\b/i],
  ['munakahat', /\b(nikah|bernikah|kahwin|berkahwin|perkahwinan|pernikahan|talak|cerai|bercerai|perceraian|iddah|ruju['’k]?|rujuk|isteri|suami|wali|mahar|mas kahwin|hantaran|nafkah|poligami|fasakh|nusyuz|khuluk|tunang|bertunang|pertunangan|susuan|zina|nasab|jimak|persetubuhan|walimah|anak angkat|tak sah taraf)\b/i],
  ['solat', /\b(solat|bersolat|sembahyang|azan|iqamah|imam|makmum|jemaah|berjemaah|jumaat|khutbah|khatib|sujud|rukuk|qunut|tahiyat|tasyahud|jamak|qasar|kiblat|masjid|surau|saf|witir|dhuha|tahajud|takbir|rakaat|al-?fatihah)\b/i],
  ['taharah', /\b(wuduk|wudhu|wudu['’]?|berwuduk|najis|bernajis|haid|nifas|istihadah|mandi wajib|mandi junub|junub|hadas|bersuci|tayammum|tayamum|istinjak|samak|sertu|kencing|air mani|mazi|wadi|khatan|berkhatan|darah)\b/i],
  ['makanan', /\b(makan|makanan|memakan|minum|minuman|meminum|halal|daging|sembelih|sembelihan|penyembelihan|arak|alkohol|babi|haiwan|binatang|ikan|ayam|restoran|gelatin|vape|rokok|merokok|shisha|dadah|ubat|vaksin)\b/i],
  ['muamalat', /\b(jual|beli|jualan|membeli|menjual|jual beli|perniagaan|berniaga|hutang|berhutang|pinjaman|riba|faedah|saham|pelaburan|melabur|labur|dividen|bank|perbankan|insurans|takaful|emas|perak|forex|kripto|bitcoin|matawang|mata wang|wang|duit|upah|gaji|sewa|gadai|hibah|pusaka|faraid|wasiat|harta|komisen|kontrak|akad|kad kredit|judi|loteri|cabutan bertuah|hadiah|pertandingan|peraduan|ansuran|asb|kwsp|kerja|pekerjaan|majikan)\b/i],
  ['akidah', /\b(akidah|aqidah|syirik|murtad|kufur|kafir|syiah|ajaran|fahaman|sesat|tuhan|allah|malaikat|jin|sihir|bomoh|tangkal|azimat|kiamat|dajjal|takdir|qadar|nabi|rasul|bidaah|tarekat|sufi|tasawuf|bertaubat|taubat|dosa|syurga|neraka|bukan islam|non[- ]muslim|toleransi)\b/i]
];
export const KOD_BAB = [...BAB.map(b => b[0]), 'semasa'];
export function babSoalan(q, tanya = '', jenis = '') {
  if (jenis === 'hadis') return 'hadis';
  // Tajuk didahulukan: bab yang istilahnya muncul paling awal dalam tajuk; jika tiada, soalan yang diajukan
  for (const t of [q, tanya]) {
    const p = BAB.map(([k, re]) => [k, t.search(re)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]);
    if (p.length) return p[0][0];
  }
  return 'semasa';
}

/* ---------- Bahasa dan tajuk ---------- */
const kira = (t, re) => (t.match(re) || []).length;
export const melayu = t => { t = String(t).slice(0, 8000); return kira(t, /\b(yang|dan|dengan|tidak|dalam|adalah|kepada|daripada|untuk|ini)\b/gi) > 1.5 * kira(t, /\b(the|of|and|is|that|for|with|this|to)\b/gi); };
// "IRSYAD HUKUM SIRI KE-900: ...", "AL-KAFI #584: ...", "#135 Taudhih Al-Hukmi : ...", "4. Sel. P.U. 4. FATWA ..."
const SIRI = /^\s*(?:#\s*\d+\s*)?(?:(?:soal\s*jawab|irsyad|al[- ]?kafi|bayan|tashih|taudh?ih|musykil|hukmi|fatwa)[^:\n]{0,80}?(?:#|siri|series|ke\s*-|bil|\d|khas|edisi|hukmi)[^:\n]{0,50}|taudh?ih[^:\n]{0,20}|(?:edisi|siri)[^:\n]{0,30})\s*[:：]\s*/i;
const SIRI_TANPA_TITIK = /^\s*(?:irsyad|al[- ]?kafi|bayan|tashih)[^:\n]{0,70}?(?:#\s*|siri\s*(?:ke)?\s*[-–—]?\s*|ke\s*[-–—]\s*)\d+\s*[-–—.:]?\s*/i;
export function bersihTajuk(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  t = t.replace(SIRI, '').replace(SIRI_TANPA_TITIK, '').replace(/^(?:\d+\.\s*)?Sel\.?\s*P\.?U\.?\s*\d+\.?\s*/i, '').replace(/^\d+[.)]\s+/, '').replace(/\s+([?!:,.])/g, '$1').replace(/^[\s:–—-]+|[\s:–—-]+$/g, '').trim();
  // Huruf besar semua: huruf besar ayat, dengan nama khas yang lazim dikekalkan
  if (/\p{L}/u.test(t) && kira(t, /\p{Lu}/gu) > 0.6 * kira(t, /\p{L}/gu)) t = ayat(t);
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}
const AKRONIM = /\b(asb|asnb|kwsp|epf|ptptn|jakim|dna|ivf|hiv|aids|lgbt|covid|mco|pkp|pkpp|pkpb|pdrm|bnpl|nft|ai|etf|fgv|sspn|rtk|atm|bsn|tnb|umno|usa|uk|pnb|spm|upsr|tv|cctv|pcr|ot|gst|sst)\b/gi;
const NAMA = /\b(allah|islam|muslim|muslimah|al-?quran|quran|nabi|rasulullah|muhammad|ramadan|ramadhan|syawal|zulhijjah|muharram|rejab|syaaban|safar|rabiulawal|jumaat|malaysia|selangor|makkah|mekah|madinah|kaabah|arafah|mina|muzdalifah|syafie|syafi['’]i|hanafi|maliki|hanbali|yasin|melayu|cina|india|kristian|hindu|buddha|arab|inggeris|palestin|israel|yahudi|nasrani|isnin|selasa|rabu|khamis|sabtu|ahad|maulidur rasul|facebook|tiktok|whatsapp|instagram|youtube|shopee|bitcoin|krismas|deepavali|valentine|halloween)\b/gi;
const ayat = t => { const a = t.toLowerCase().replace(NAMA, m => m === 'al-quran' ? 'al-Quran' : m[0].toUpperCase() + m.slice(1)).replace(AKRONIM, m => m.toUpperCase()).replace(/\b(saw|swt|ra|as)\b(?=\s*[)?,.]|$)/g, m => m.toUpperCase()); return a.replace(/([?!.]\s+)(\p{Ll})/gu, (m, a1, b) => a1 + b.toUpperCase()); };
const dariSlug = url => { try { const s = decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean).pop() || ''; return s.replace(/^\d+-/, '').replace(/\.\w{2,4}$/, '').replace(/-/g, ' '); } catch { return ''; } };
const SIRI_SLUG = /^(?:irsyad(?: al ?| )(?:fatwa|hukum|hadith|hadis|usul al fiqh|usul fiqh)?|al ?kafi|bayan linnas|tashih al \w+|irsyad)\b.*?\b(?:siri )?(?:ke )?\d+\s+/i;

// Tajuk yang menyatakan hukum atau soalan (artikel tanpa label "Soalan" hanya diterima jika tajuknya begini)
const TANYA = /\?|\b(hukum|adakah|bolehkah|apakah|bagaimana|bagaimanakah|benarkah|sahkah|wajibkah|perlukah|haruskah|mengapa|kenapa|siapakah|bilakah|status|kedudukan|cara|batas|had|pengharaman|larangan|haram|harus|wajib|sunat|batal|syarat|fatwa|kelebihan|makna|maksud|tafsir|doa)\b/i;
const BUKAN = /jurnal|journal|juffas|bengkel|himpunan|senarai|borang|buku|risalah|brosur|khutbah siri|maklum balas|lawatan|program|laporan|taklimat|penerbitan|peruntukan undang/i;

/* ---------- Bahagian artikel ---------- */
const SAMPAH = /^(written by.*|\.|jumlah paparan|paparan|hits?|artikel views?|views?|الزيارات|tarikh|disediakan oleh|disemak oleh|penulis|oleh|kategori|umum|cetak|e-?mel|print|kongsi|share|share this|navigation|#\S+|\d{1,2} \S+ \d{4}|\d+)\s*(:.*)?$/i;
const SALAM = /^[\s‎]*(wa ?['‘’]?alaikum|waalaikum|alhamdulillah|segala puji|الحمد لله|وعليكم)/i;
const L_SOAL = /^(?:soalan|persoalan|soalan pemohon|persoalan \/ soalan pemohon)\s*(?::\s*(.*)|)$/i;
const L_RINGKAS = /^(?:ringkasan(?: jawapan)?|jawapan ringkas|kesimpulan ringkas)\s*(?:[:.]\s*(.*)|)$/i;
const L_JAWAB = /^(?:huraian(?: jawapan)?|jawapan(?: penuh| \/ ulasan| (?:prof|dr|dato|ss|sohibus)[^:]{0,40})?|penjelasan|ulasan)\s*(?:[:.]\s*(.*)|)$/i;
const AR = /[\u0600-\u06FF]/;
const potongAyat = (t, max) => {
  if (t.length <= max) return t;
  let i = t.lastIndexOf('\n', max);
  if (i < max * 0.6) i = Math.max(t.lastIndexOf('. ', max), t.lastIndexOf('.\n', max)) + 1;
  return t.slice(0, i > max * 0.4 ? i : max).trim();
};
// Baris yang terputus di tengah ayat (cth. teks Selangor yang disalin daripada dokumen) disambung semula
export function baris(teks) {
  const out = [];
  for (let b of String(teks || '').replace(/[\u200e\u200f\u202a-\u202e\u00ad\ufeff]/g, '').split(/[\n\f]+/)) {
    b = b.replace(/\s+/g, ' ').trim();
    if (!b) continue;
    const lepas = out[out.length - 1];
    const sambung = lepas && !AR.test(b[0]) && !AR.test(lepas.slice(-1)) && !/[.?!:;”"»)\]]$/.test(lepas) && /^[\p{Ll}(,]/u.test(b) && lepas.length > 12;
    if (sambung) out[out.length - 1] = `${lepas} ${b}`; else out.push(b);
  }
  return out;
}
export function huraiArtikel(teks, tajuk = '') {
  const b = baris(teks), bahagian = { kepala: [], tanya: [], ringkas: [], isi: [] };
  let kini = 'kepala';
  for (const x of b) {
    const s = x.match(L_SOAL), r = !s && x.match(L_RINGKAS), j = !s && !r && x.match(L_JAWAB);
    if (s && kini === 'kepala') { kini = 'tanya'; if (s[1]) bahagian.tanya.push(s[1]); continue; }
    if (r && kini !== 'isi') { kini = 'ringkas'; if (r[1]) bahagian.ringkas.push(r[1]); continue; }
    if (j && kini !== 'isi') { kini = 'isi'; if (j[1]) bahagian.isi.push(j[1]); continue; }
    bahagian[kini].push(x);
  }
  const berlabel = bahagian.tanya.length > 0 && (bahagian.isi.length > 0 || bahagian.ringkas.length > 0);
  // Tanpa label: keseluruhan artikel selain tajuk dan maklumat halaman
  if (!berlabel) { bahagian.isi = b; bahagian.tanya = []; bahagian.ringkas = []; }
  const nt = normText(tajuk);
  const kemas = L => L.filter((x, i) => !SAMPAH.test(x) && !(SALAM.test(x) && x.length < 480) && !(i < 6 && nt && normText(x) === nt) && x !== L[i - 1]).join('\n').trim();
  return { kepala: berlabel ? bahagian.kepala : b.slice(0, 12), tanya: potongAyat(bahagian.tanya.join('\n').trim(), MAKS_TANYA), ringkas: potongAyat(kemas(bahagian.ringkas), MAKS_RINGKAS), isi: kemas(bahagian.isi), berlabel };
}

/* Tajuk daripada soalan yang diajukan (sistem soal jawab tanpa tajuk, cth. e-Musykil Selangor): ayat tanya yang paling jelas */
const KT = /^(?:boleh|bila|bagaimana)\b|\b(apa|apakah|adakah|ada ?kah|boleh ?(?:ke|tak|kah)|bagaimana|bagaimanakah|macam ?mana|benarkah|betulkah|sahkah|wajibkah|perlukah|haruskah|berdosakah|jatuhkah|mengapa|kenapa|siapakah|bilakah|berapa|berapakah|di ?manakah?|hukum|hukumnya)\b/i;
const pembuka = t => { let a; do { a = t; t = t.replace(/^[\s"'“”‘’*.,:;)/\d-]+(?=\p{L})/u, '').replace(/^(?:saya|sy)\s*,\s*/i, '').replace(/^(?:as+al+am+u?['‘’]?\s*['‘’]?(?:al+ai?ku?m)?|as salam|salam(?: sejahtera| hormat)?)(?:\s*(?:w\.?b\.?t\.?|wrt|wr\.?\s*wb\.?|warahmatullahi\s*wabarakatuh))?(?:\s*(?:dan salam sejahtera|tuan mufti|datuk mufti|ss mufti|mufti|ustaz(?:ah)?(?:\/ustazah)?|tuan(?:\/puan)?))*[\s,.!:-]+/i, '')
  .replace(/^(?:tuan mufti|ustaz|tuan)\s*[,.]\s*/i, '').replace(/^(?:soalan|persoalan|pertanyaan)(?:\s*(?:saya|sy|\d+))?(?:\s+(?:ialah|adalah|di sini))?\s*[,:.)-]?\s+(?=\p{L})/iu, '').replace(/^(?:(?:di ?sini|maaf|jadi|dan|tapi|namun|justeru|so|maka)\s*,?\s+)?(?:saya|sy)\s+(?:cuma\s+)?(?:ingin|nak|mahu|hendak|mohon)\s+(?:ber)?tanya(?:kan)?(?:\s+(?:satu\s+)?soalan)?\s*[,:.]?\s*/i, '').replace(/^(?:jadi|dan|tapi|namun|justeru|so|maka|oleh itu)\s*,?\s+(?=\p{L})/iu, '').replace(/^(?:persoalan(?:nya)?|soalan(?:nya)?|pertanyaan(?:nya)?)\s*(?:saya|sy)?\s*(?:sebagai seorang muslim)?\s*(?:ialah|adalah)?\s*[,:]?\s+(?=\p{L})/iu, ''); } while (t !== a); return t; };
export function tajukTanya(tanya) {
  const teks = String(tanya || '').replace(/&\w{2,8};/g, ' ').replace(/\s+/g, ' ').trim(); if (!teks) return '';
  const A = (teks.match(/[^?.!]+(?:[?!]+|\.(?=\s|$)|$)|[.]/g) || [teks]).map(x => pembuka(x.trim())).filter(x => x.split(' ').length >= 3 && !/^(?:terima kasih|sekian|mohon|minta|harap)\b/i.test(x));
  const nilai = x => (x.endsWith('?') ? 3 : 0) + (KT.test(x) ? 3 : 0) + (x.length >= 35 ? 2 : 0) + (x.length >= 60 && x.length <= 170 ? 1 : 0) - (x.length > 220 ? 2 : 0) - (/\b(tersebut|di atas|begini|perkara ini|perkara begitu|situasi ini|keadaan ini)\b/i.test(x) ? 1 : 0) - (/pencerahan|terima kasih|beberapa soalan|izinkan/i.test(x) ? 3 : 0);
  let t = A.map((x, i) => [x, nilai(x) - i * 0.01]).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  // Tiada ayat tanya yang jelas: permulaan soalan itu sendiri
  if (!KT.test(t) && !t.endsWith('?')) t = pembuka(teks);
  t = t.replace(/\s*[.\s]*([?!])[?!\s]*$/, '$1');
  if (kira(t, /\p{Lu}/gu) > 0.6 * kira(t, /\p{L}/gu)) t = ayat(t);
  if (t.length > 170) t = t.slice(0, 140).replace(/\s+\S*$/, '') + '…';
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}
// Maklumat peribadi yang mungkin tertinggal dalam soalan awam: nombor telefon, kad pengenalan atau e-mel
export const peribadi = t => /\b01\d[- ]?\d{3,4}[- ]?\d{4}\b|\b\d{6}-?\d{2}-?\d{4}\b|[\w.+-]+@(?:gmail|yahoo|hotmail|outlook|icloud)\.[a-z.]{2,}/i.test(t)
  // Nama penuh penanya (cth. "Saya Aminah binti Ali dari Klang"), bukan nama perawi atau tokoh yang ditanya
  || /\b(?:nama (?:penuh )?saya|saya bernama|no\.? (?:ic|k\/p|kad pengenalan|telefon|tel|hp))\b/i.test(t) || /\b(?:[Ss]aya|SAYA|[Ss]y),?\s+(?:(?:[Hh]aji|[Hh]ajah|[Pp]uan|[Ee]ncik|[Cc]ik)\s+)?\p{Lu}[\p{L}]+(?:\s+\p{Lu}[\p{L}]+){0,3}\s*(?:\b(?:bin|binti|bt|bte|BIN|BINTI|Bin|Binti)\b|\(\d)/u.test(t);

/* ---------- Dalil yang disebut dalam artikel ---------- */
const SURAH = "Fatihah|Baqarah|Ali Imran|Nisa|Maidah|Anam|Araf|Anfal|Taubah|Yunus|Hud|Yusuf|Rad|Ibrahim|Hijr|Nahl|Isra|Kahfi|Maryam|Taha|Anbiya|Hajj|Mukminun|Nur|Furqan|Syuara|Naml|Qasas|Ankabut|Rum|Luqman|Sajdah|Ahzab|Saba|Fatir|Yasin|Saffat|Sad|Zumar|Ghafir|Fussilat|Syura|Zukhruf|Dukhan|Jathiyah|Ahqaf|Muhammad|Fath|Hujurat|Qaf|Zariyat|Tur|Najm|Qamar|Rahman|Waqiah|Hadid|Mujadalah|Hasyr|Mumtahanah|Saff|Jumuah|Munafiqun|Taghabun|Talaq|Tahrim|Mulk|Qalam|Haqqah|Maarij|Nuh|Jin|Muzzammil|Muddaththir|Qiyamah|Insan|Mursalat|Naba|Naziat|Abasa|Takwir|Infitar|Mutaffifin|Insyiqaq|Buruj|Tariq|Ala|Ghasyiyah|Fajr|Balad|Syams|Lail|Duha|Syarh|Tin|Alaq|Qadr|Bayyinah|Zalzalah|Adiyat|Qariah|Takathur|Asr|Humazah|Fil|Quraisy|Maun|Kauthar|Kafirun|Nasr|Masad|Ikhlas|Falaq|Nas".split('|');
const LAIN = { muminun: 23, almukmin: 40, mukmin: 40, kahf: 18, tawbah: 9, thaha: 20, toha: 20, yaasin: 36, insyirah: 94, lahab: 111, dahr: 76, fussilat: 41, imran: 3, 'al imran': 3, layl: 92, jumaat: 62, israk: 17, nisak: 4, anbiyak: 21, hashr: 59, shura: 42, shuara: 26, shams: 91, dhuha: 93, quraish: 106, dhariyat: 51, dzariyat: 51, zalzalah: 99, muzammil: 73, muddathir: 74, muddassir: 74, jasiyah: 45, jatsiyah: 45, takasur: 102, kausar: 108, kawthar: 108, saf: 61, hujuraat: 49 };
const normSurah = s => s.toLowerCase().replace(/['‘’`ʿʾ´]/g, '').replace(/ā/g, 'a').replace(/ī/g, 'i').replace(/ū/g, 'u').replace(/[^a-z -]/g, '').replace(/^(?:al|an|at|ar|as|ash|asy|ad|adh|az|ath)[- ]+(?=[a-z]{2})/, '').replace(/[- ]+/g, ' ').trim();
const NO_SURAH = new Map([...SURAH.map((s, i) => [normSurah(s), i + 1]), ...Object.entries(LAIN)]);
const AYAT = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];
const unik = (L, n) => [...new Set(L)].slice(0, n);
export function dalil(teks) {
  const t = String(teks || '').replace(/\s+/g, ' '), quran = [];
  for (const m of t.matchAll(/sur(?:ah|at|ah al-?quran)\s+((?:\p{L}{1,4}[- ])?[\p{L}'‘’`]{2,14}(?: \p{L}{4,7})?)\s*[,:([\s]+(?:ayat\s*:?\s*)?(\d{1,3})(?:\s*:\s*(\d{1,3}))?/giu)) {
    const nama = normSurah(m[1]), no = NO_SURAH.get(nama) || NO_SURAH.get(nama.split(' ')[0]);
    // "Surah al-Nisa' (4:29)": nombor pertama ialah nombor surah, dan mesti sepadan dengan namanya
    if (!no || (m[3] && +m[2] !== no)) continue;
    const a = +(m[3] || m[2]);
    if (a >= 1 && a <= AYAT[no - 1]) quran.push(`${no}:${a}`);
  }
  const hadis = [...t.matchAll(/(?:Hadis )?[Rr]iwayat (?:Imam )?((?:[Aa][a-z]{1,2}[-‘’' ]+)?\p{Lu}[^()\n.:;]{1,45}?)\s*\((?:no\.?\s*(?:hadis)?\s*)?(\d{1,5})[^)]{0,20}\)/gu)].map(m => `Riwayat ${m[1].trim()} (${m[2]})`);
  const kitab = [...t.matchAll(/[([]\s*(?:(?:Rujuk|Lihat|Lihat juga|Rujuk juga)\s*:?\s*)?((?:[Aa][a-z]{1,2}[-‘’' ]+)?\p{Lu}[^()[\]\d]{3,80}?)[\s,:]+(\d{1,2}\s*\/\s*\d{1,4}(?:\s*[-–]\s*\d{1,4})?)\s*[)\]]/gu)].map(m => `${m[1].replace(/[\s,:]+$/, '')}, ${m[2].replace(/\s/g, '')}`);
  return { quran: unik(quran, 6), hadis: unik(hadis, 8), kitab: unik(kitab, 8) };
}

/* ---------- Satu artikel -> satu soalan (atau null) ---------- */
export function soalanArtikel(k, [url, tajuk, tarikh, teks]) {
  let u; try { u = new URL(url); } catch { return null; }
  const laluan = decodeURIComponent(u.pathname);
  if (/^juffas\./.test(u.hostname) || !melayu(teks)) return null;
  // PDF pendek sahaja (warta dan irsyad); buku dan laporan panjang kekal dalam carian Tanya AI
  if (teks.includes('\f') && (teks.split('\f').length > 8 || teks.length > 25000)) return null;
  // Huruf Arab dalam PDF kerap tersusun salah apabila diekstrak: baris Arab dibuang supaya ayat dan hadis tidak dipaparkan rosak
  const h = huraiArtikel(teks.includes('\f') || /\.pdf(\W|$)/i.test(url) ? teks.split('\n').filter(x => !AR.test(x) && !/[\ufb50-\ufeff]/.test(x)).join('\n') : teks, tajuk);
  if (peribadi(h.tanya)) return null;
  // Tajuk sebenar: baris bersiri dalam artikel, kemudian nama halaman dalam alamat (laman WP), kemudian tajuk yang disimpan
  const siri = h.kepala.find(x => x.length < 260 && (SIRI.test(x) || SIRI_TANPA_TITIK.test(x)) && bersihTajuk(x).length > 7);
  const slug = dariSlug(url), adaSiri = SIRI_SLUG.test(slug);
  let dariTanya = false, q = SIRI.test(tajuk) || SIRI_TANPA_TITIK.test(tajuk) ? tajuk : siri || (adaSiri ? slug.replace(SIRI_SLUG, '') : tajuk);
  q = bersihTajuk(q);
  if (/https?:/.test(q)) q = q.replace(/\s*https?:\S*/g, '').trim();
  // Tajuk tersimpan hanyalah ayat daripada artikel: guna soalan yang diajukan
  if (h.tanya && !adaSiri && !siri && (/emusykil|kemusy|soalan|jawapan\?id/i.test(url) || normText(h.tanya).includes(normText(q).slice(0, 60)) || normText(h.isi).includes(normText(q).slice(0, 60)))) { q = tajukTanya(h.tanya) || q; dariTanya = true; }
  if (/^(apakah|adakah|bolehkah|bagaimanakah|bagaimana|benarkah|siapakah|mengapa|mengapakah|kenapa|bilakah|perlukah|wajibkah|sahkah|berapakah)\b/i.test(q) && !/[?…]$/.test(q)) q += '?';
  if (AR.test(q) || q.length > 220 || q.split(' ').length < 2) q = bersihTajuk(slug.replace(SIRI_SLUG, ''));
  if (q.length < 8 || q.length > 220 || q.split(' ').length < 2 || !/[a-z]{3}/i.test(q) || BUKAN.test(q) || /^(irsyad|bayan|al[- ]?kafi|fatwa|soal ?jawab)\b[^a-z]*$/i.test(q)) return null;
  const jalan = laluan + ' ' + u.search;
  const jenis = /irsyad-al-hadi(s|th)/i.test(jalan) ? 'hadis' : /\/fatwa\/|himpunan-fatwa|\/uploads\/fatwa|P\.U\.|pewartaan|warta/i.test(jalan) || /^fatwa\b/i.test(q) ? 'fatwa' : 'hukum';
  if (!h.berlabel && jenis !== 'fatwa' && !TANYA.test(q)) return null;
  if (h.isi.length + h.ringkas.length < (jenis === 'fatwa' ? 80 : 200)) return null;
  // Artikel yang sama muncul di bawah /ms/, /en/ dan /ar/, dengan atau tanpa www: nombor artikel ialah kuncinya
  const no = (laluan.match(/\/(\d{2,6})-[^/]*\/?$/) || [])[1];
  const kunci = no ? `${k}:${no}` : `${k}:${laluan.replace(/\/$/, '')}${u.search}`;
  const isi = potongAyat(h.isi, MAKS_ISI), d = dalil(`${h.ringkas} ${h.isi}`);
  return { id: idSoalan(k, kunci), kunci, q, k, bab: babSoalan(q, h.tanya, jenis), jenis, tarikh: tarikh || '', url, tanya: h.tanya, ringkas: h.ringkas, isi, penuh: isi.length >= h.isi.length, ...d, asal: h.isi,
    susun: (dariTanya ? 0 : 2) + (d.quran.length || d.hadis.length || d.kitab.length ? 1 : 0),
    mutu: (/\/ms\//.test(laluan) ? 4 : 0) + (u.protocol === 'https:' ? 2 : 0) + (u.hostname.startsWith('www.') ? 1 : 0) + (h.berlabel ? 8 : 0) };
}

/* ---------- Bina ---------- */
const HENTI = new Set('assalamualaikum assalamualaikum ustaz tuan mufti mohon pencerahan terima kasih saya soalan ingin bertanya adakah apakah boleh bolehkah hukum yang dan dengan untuk dalam ini itu atau pada oleh dari daripada kepada ialah adalah tidak akan juga bagi telah serta jika maka secara tersebut sebagai iaitu lebih kerana hendaklah mereka kami kita seseorang sekiranya apabila seperti orang ada satu dia nak datuk salam sejahtera penjelasan terhadap'.split(' '));
/** kitab = { k: [teks halaman Shamela, ...] }: jika diberi, petikan Arab dalam jawapan dipadankan dengan halaman kitabnya (padan-kitab.js) */
export function bankSoalan(laman, kitab = null) {
  const pilih = new Map(), kira2 = {};
  for (const [k, artikel] of Object.entries(laman)) {
    for (const a of artikel) {
      const s = a && a[0] && a[3] ? soalanArtikel(k, a) : null;
      if (!s) continue;
      const lama = pilih.get(s.kunci);
      if (!lama || s.mutu > lama.mutu || (s.mutu === lama.mutu && s.isi.length > lama.isi.length)) pilih.set(s.kunci, s);
    }
  }
  // Soal jawab yang sama daripada jabatan yang sama (diterbitkan semula di alamat lain): simpan yang terbaharu
  const tajuk = new Map();
  for (const s of pilih.values()) {
    const n = `${s.k}:${normText(s.q)}:${s.susun < 2 ? normText(s.tanya).slice(0, 200) : ''}`, lama = tajuk.get(n);
    if (!lama || s.mutu > lama.mutu || (s.mutu === lama.mutu && s.tarikh > lama.tarikh)) tajuk.set(n, s);
  }
  const semua = [...tajuk.values()].sort((a, b) => b.susun - a.susun || b.tarikh.localeCompare(a.tarikh) || a.id.localeCompare(b.id));
  const padan = kitab ? padanKitab(semua.map(s => ({ id: s.id, teks: s.asal })), kitab) : new Map();
  const bab = kitab ? babKitab(kitab) : { sah: new Map(), tolak: [] };
  let berbab = 0;
  const files = new Map(), baldi = {};
  const senarai = semua.map(({ kunci, mutu, susun, asal, ...s }) => {
    s.halaman = padan.get(s.id) || [];
    // Tiada petikan kitab: bab yang membincangkan topik soalan (bacaan lanjut, bukan sumber jawapan). Penjelasan hadis tidak termasuk.
    const topik = !s.halaman.length && s.jenis !== 'hadis' && bab.sah.size ? topikSoalan(s.q, s.tanya) : null, L = topik ? bab.sah.get(topik[0]) : [];
    if (L.length) { s.topik = { nama: topik[0], halaman: L }; berbab++; }
    (baldi[laluanSoalan(s.id)] ||= {})[s.id] = s;
    kira2[s.k] = (kira2[s.k] || 0) + 1;
    // Konteks: permulaan soalan, jika tajuk hanya satu ayat daripada soalan yang lebih panjang (cth. "Apa hukumnya?")
    const awal = susun < 2 ? pembuka(s.tanya.replace(/\s+/g, ' ')) : '';
    const konteks = awal && !normText(awal).startsWith(normText(s.q.replace(/…$/, '')).slice(0, 40)) ? awal.slice(0, 95).replace(/\s+\S*$/, '').replace(/[\s.,;:…]+$/, '') + '…' : '';
    const ada = new Set(normText(s.q + ' ' + konteks).split(' '));
    const kata = unik(normText(s.tanya).split(' ').filter(w => w.length > 3 && !AR.test(w) && !HENTI.has(w) && !ada.has(w)), 10).join(' ');
    return [s.id, s.q, s.k, s.bab, s.jenis, s.tarikh, kata, konteks, s.halaman.length ? 1 : s.topik ? 2 : 0];
  });
  for (const [p, o] of Object.entries(baldi)) files.set(p, JSON.stringify(o));
  files.set('rujukan/soalan.json', JSON.stringify({ n: senarai.length, senarai }));
  return { files, semua, kira: kira2, padan, berbab, tolak: bab.tolak };
}

/* ---------- Pelayan ---------- */
const ambil = (env, laluan, headers) => env.RUJUKAN ? env.RUJUKAN.fetch(new Request(`https://aset/${laluan}`, { headers })) : Promise.resolve(new Response('', { status: 404 }));
/** Halaman kitab: gambar muka surat cetakan yang disahkan, atau teks digital Shamela jika gambarnya belum ada (sama seperti Tanya AI) */
async function lampirKitab(env, L) {
  const cetak = L.length ? await muatCetakan(env) : null;
  return Promise.all(L.filter(x => DOC[x.k]).map(async ({ k, n, petikan, sebut, tajuk }) => {
    const b = DOC[k], c = (cetak && cetakPdf(cetak[k], n)) || {};
    return { jenis: 'kitab', tajuk: b.name, ar: b.ar, oleh: b.by, url: pageUrl(k, n), shamela: String(n), ...(tajuk ? { bab: tajuk } : { petikan, sebut }), ...c, ...(c.gambar_url ? {} : { teks_halaman: ((await page(env, k, n)) || '').slice(0, 4000) }) };
  }));
}
/** GET /soalan (senarai penuh, dicari dalam pelayar) dan GET /soalan/<id> (satu soal jawab) */
export async function laluanBank(req, env, url, h, json) {
  if (env.SOALAN_LIMIT) {
    const { success } = await env.SOALAN_LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || 'x' });
    if (!success) return json({ error: 'Terlalu banyak permintaan. Cuba lagi sebentar.' }, 429, h);
  }
  const simpan = { ...h, 'cache-control': 'public, max-age=3600' };
  if (url.pathname === '/soalan') {
    const cap = req.headers.get('if-none-match'), r = await ambil(env, 'rujukan/soalan.json', cap ? { 'if-none-match': cap } : {});
    const etag = r.headers.get('etag');
    if (r.status === 304) return new Response(null, { status: 304, headers: { ...simpan, ...(etag ? { etag } : {}) } });
    if (!r.ok) return json({ error: 'Bank soalan belum tersedia.' }, 404, h);
    return new Response(r.body, { headers: { ...simpan, 'content-type': 'application/json', 'x-content-type-options': 'nosniff', ...(etag ? { etag } : {}) } });
  }
  const id = url.pathname.slice('/soalan/'.length);
  if (!ID_SOALAN.test(id)) return json({ error: 'Soalan tidak dijumpai.' }, 404, h);
  const r = await ambil(env, laluanSoalan(id)), o = r.ok ? await r.json() : {};
  if (!Object.hasOwn(o, id)) return json({ error: 'Soalan tidak dijumpai.' }, 404, h);
  const s = o[id], topik = s.topik ? { nama: s.topik.nama, halaman: await lampirKitab(env, s.topik.halaman) } : undefined;
  return json({ ...s, halaman: await lampirKitab(env, s.halaman || []), topik }, 200, simpan);
}
