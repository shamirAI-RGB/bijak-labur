/*
 * Jadual kelas UIAM (Universiti Islam Antarabangsa Malaysia) daripada halaman awam Course Schedule
 * (albiruni.iium.edu.my), tanpa log masuk. Hanya kod kursus, seksyen, hari, masa dan bilik dipulangkan;
 * nama pensyarah tidak dibaca keluar kerana ia tidak diperlukan.
 *
 * GET /uiam/kuliyyah                                              -> [{ id, text }]
 * GET /uiam/kumpulan?kuly=KICT&course=BICS1301&sem=1&ses=2026/2027 -> [{ group, name, slots }]
 */
export const UIAM_URL = 'https://albiruni.iium.edu.my/myapps/StudentOnline/schedule1.php';

export const KULIYYAH = [
  ['AHAS', 'AbdulHamid AbuSulayman Kulliyyah (AHAS KIRKHS)'], ['KAHS', 'Allied Health Sciences'], ['AED', 'Architecture and Environmental Design'],
  ['BRIDG', 'Bridging Programme'], ['CFL', 'Centre for Languages (CELPAD)'], ['CCC', 'Co-Curricular Activities (CCAC)'], ['DENT', 'Dentistry'],
  ['ECONS', 'Economics and Management Sciences'], ['EDUC', 'Education'], ['ENGIN', 'Engineering'], ['KICT', 'Information and Communication Technology'],
  ['IIBF', 'Islamic Banking and Finance'], ['ISTAC', 'ISTAC'], ['LAWS', 'Laws'], ['MEDIC', 'Medicine'], ['NURS', 'Nursing'], ['PHARM', 'Pharmacy'],
  ['PLNET', 'Planetary Survival'], ['KOS', 'Science'], ['KSTCL', 'Sustainable Tourism and Contemporary Languages']
].map(([id, text]) => ({ id, text }));

export const RE_UIAM = { course: /^[A-Z]{2,5} ?\d{3,4}[A-Z]?$/, sem: /^[123]$/, ses: /^20\d\d\/20\d\d$/, tahap: /^(UG|PG)$/ };

const bersih = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();

/** "T-TH" -> [2, 4]; "MTWTHF" -> [1, 2, 3, 4, 5]; tidak dikenali -> [] */
const HARI = { SUN: 7, MON: 1, TUES: 2, TUE: 2, WED: 3, THURS: 4, THUR: 4, THU: 4, FRI: 5, SAT: 6, TH: 4, M: 1, T: 2, W: 3, F: 5 };
export function hari(raw) {
  const t = bersih(raw).toUpperCase().replace(/[^A-Z]/g, '');
  const m = t.match(/SUN|MON|TUES|TUE|WED|THURS|THUR|THU|FRI|SAT|TH|M|T|W|F/g);
  if (!m || m.join('') !== t) return [];
  return [...new Set(m.map(x => HARI[x]))];
}

/** "11.30 - 12.50 PM" -> [690, 770]. Akhiran hanya untuk masa tamat; "12.50 AM" pada waktu siang dibaca sebagai tengah hari. */
export function masa(raw) {
  const m = bersih(raw).toUpperCase().match(/^(\d{1,2})(?:[.:](\d{2}))?\s*-\s*(\d{1,2})(?:[.:](\d{2}))?\s*([AP])M$/);
  if (!m) return null;
  const h1 = +m[1], h2 = +m[3], a = +(m[2] || 0), b = +(m[4] || 0);
  if (h1 < 1 || h1 > 12 || h2 < 1 || h2 > 12 || a > 59 || b > 59) return null;
  const e = (h2 === 12 ? 12 : h2 + (m[5] === 'P' ? 12 : 0)) * 60 + b;
  const s = [h1 % 12 * 60 + a, (h1 % 12 + 12) * 60 + a].filter(x => x < e).pop();
  return s == null || e - s > 600 ? null : [s, e];
}

/** Baris jadual: kod, seksyen, tajuk, jam kredit, dan jadual dalaman hari/masa/bilik */
export function parseJadual(html, kod) {
  const out = [];
  // Setiap baris kursus bermula dengan sel kod 9%; sel seterusnya sehingga baris kursus berikutnya
  const bahagian = String(html).split(/<td[^>]*width="9%"[^>]*>/i).slice(1);
  for (const b of bahagian) {
    const kepala = b.split(/<table/i)[0].split(/<\/td>/i).map(bersih);
    if (kepala[0].toUpperCase().replace(/\s/g, '') !== kod.replace(/\s/g, '') || !/^\d{1,3}[A-Z]?$/i.test(kepala[1] || '')) continue;
    const slots = [];
    const dalam = (b.match(/<table[\s\S]*?<\/table>/i) || [''])[0];
    for (const tr of dalam.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) {
      const c = [...tr[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(x => bersih(x[1]));
      const t = masa(c[1] || '');
      if (!t) continue;
      for (const d of hari(c[0] || '')) {
        // Kelas dengan dua pensyarah ditulis dua kali
        if (!slots.some(x => x.d === d && x.s === t[0] && x.e === t[1])) slots.push({ d, s: t[0], e: t[1], room: c[2] || '', mode: '' });
      }
    }
    slots.sort((x, y) => x.d - y.d || x.s - y.s);
    out.push({ group: 'Seksyen ' + kepala[1], name: kepala[2] || '', slots });
  }
  return out;
}

export async function kumpulan(fetchImpl, { kuly, course, sem, ses, tahap }) {
  const kod = course.replace(/^([A-Z]+) ?/, '$1 ');
  const q = new URLSearchParams({ action: 'view', sem, ses, ctype: tahap === 'PG' ? '>=' : '<', kuly, view: '50', course: kod });
  // Lencongan tidak diikuti: jawapan hanya diterima daripada hos UIAM yang ditetapkan
  const r = await fetchImpl(UIAM_URL + '?' + q, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Ar-Rushd/1.0; +https://siswacap.my)' }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  if (r.status !== 200) throw new Error(`UIAM menjawab ${r.status}`);
  return parseJadual(await r.text(), kod);
}
