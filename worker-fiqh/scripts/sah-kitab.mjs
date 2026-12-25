/*
 * Penghalang ID kitab: pastikan setiap ID Shamela dalam FiqhData.KITAB ialah kitab yang dimaksudkan, dengan membandingkan
 * TAJUK dan PENGARANG pada halaman kitab di shamela.ws. Dijalankan dalam GitHub Actions pada setiap PR dan pemasangan.
 *   - Tajuk atau pengarang tidak sepadan: gagal (kod keluar 1) dengan apa yang dijumpai, supaya ID salah tidak dihantar.
 *   - Shamela tidak dapat dicapai: pada PR (SAH_KETAT=1) gagal bagi kitab yang belum pernah disahkan; pada larian lain hanya amaran,
 *     dan muat-rujukan.mjs melangkau kitab itu sehingga ia disahkan.
 * Hasil disimpan dalam .cache/sah-kitab.json supaya kitab yang telah disahkan tidak bergantung pada Shamela setiap kali.
 *
 * SAH: tajuk = perkataan yang mesti ada dalam tajuk Shamela (senarai = mana-mana satu); pengarang = perkataan yang mesti ada dalam maklumat pengarang (mana-mana
 * satu kumpulan); hlm = anggaran bilangan halaman (penanda halaman dalam teks OpenITI, atau bilangan sebenar dalam cache) untuk susunan
 * muat turun dan semakan kasar; bukti = sumber ID sebelum semakan ini (25 Disember 2026).
 */
import { mkdir, writeFile, readFile, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KITAB, normText } from '../src/rujukan.js';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), '..', '.cache'), FAIL = join(CACHE, 'sah-kitab.json');
const UA = 'Mozilla/5.0 (Ar-Rushd rujukan; +https://siswacap.my)';
const OI = 'OpenITI (id, tajuk, pengarang)', WS = 'hasil carian shamela.ws (URL dan tajuk)', LAMA = 'log CI terdahulu (tajuk Shamela)';

export const SAH = {
  abisyuja: { tajuk: 'أبي شجاع', pengarang: ['شجاع'], hlm: 56, bukti: [LAMA, OI] },
  fathqarib: { tajuk: 'فتح القريب', pengarang: ['قاسم'], hlm: 329, bukti: [LAMA, OI] },
  minhaj: { tajuk: 'منهاج الطالبين', pengarang: ['النووي'], hlm: 406, bukti: [LAMA, OI] },
  manhaji: { tajuk: 'الفقه المنهجي', pengarang: ['الخن', 'البغا'], hlm: 1678, bukti: [LAMA, WS] },
  kifayah: { tajuk: 'كفاية الأخيار', pengarang: ['الحصني'], hlm: 565, bukti: [LAMA, OI] },
  asybah: { tajuk: 'الأشباه والنظائر', pengarang: ['السيوطي'], hlm: 540, bukti: [LAMA, OI] },
  bulugh: { tajuk: 'بلوغ المرام', pengarang: ['حجر العسقلاني'], hlm: 1522, bukti: [LAMA, OI] },
  bidayah: { tajuk: 'بداية المجتهد', pengarang: ['رشد'], hlm: 945, bukti: [LAMA, OI] },
  ianah: { tajuk: 'إعانة الطالبين', pengarang: ['شطا', 'البكري'], hlm: 1562, bukti: [LAMA, OI] },
  mughni: { tajuk: 'مغني المحتاج', pengarang: ['الشربيني'], hlm: 3252, bukti: [LAMA, OI] },
  raudhah: { tajuk: 'روضة الطالبين', pengarang: ['النووي'], hlm: 4941, bukti: [LAMA, OI] },
  majmu: { tajuk: 'المجموع شرح المهذب', pengarang: ['النووي'], hlm: 4869, bukti: [LAMA, OI] },
  zuhaili: { tajuk: 'الفقه الإسلامي وأدلته', pengarang: ['الزحيلي'], hlm: 7721, bukti: [LAMA, WS] },
  fathmuin: { tajuk: 'فتح المعين بشرح', pengarang: ['المليباري', 'المعبري'], hlm: 639, bukti: [OI, WS] },
  umdahsalik: { tajuk: 'عمدة السالك', pengarang: ['النقيب'], hlm: 242, bukti: [OI, WS] },
  iqna: { tajuk: 'الإقناع في حل ألفاظ أبي شجاع', pengarang: ['الشربيني'], hlm: 662, bukti: [OI, WS] },
  nihayahzain: { tajuk: 'نهاية الزين', pengarang: ['نووي الجاوي'], hlm: 399, bukti: [OI, WS] },
  muhazzab: { tajuk: ['المهذب في فقه الإمام الشافعي', 'المهذب في فقة الإمام الشافعي'], pengarang: ['الشيرازي'], hlm: 1439, bukti: [OI, WS] },
  umm: { tajuk: ['الأم للشافعي', 'الأم للإمام الشافعي', 'كتاب الأم'], pengarang: ['محمد بن إدريس', 'الشافعي'], hlm: 2234, bukti: [OI, WS] },
  nihayah: { tajuk: 'نهاية المحتاج', pengarang: ['الرملي'], hlm: 3865, bukti: [OI, WS] },
  tuhfah: { tajuk: 'تحفة المحتاج في شرح المنهاج', pengarang: ['الهيتمي'], hlm: 4675, bukti: [OI, WS] },
  quduri: { tajuk: 'مختصر القدوري', pengarang: ['القدوري'], hlm: 239, bukti: [WS] },
  nuridah: { tajuk: 'نور الإيضاح', pengarang: ['الشرنبلالي'], hlm: 162, bukti: [OI, WS] },
  ikhtiyar: { tajuk: 'الاختيار لتعليل المختار', pengarang: ['الموصلي'], hlm: 835, bukti: [OI, WS] },
  hidayah: { tajuk: 'الهداية في شرح بداية المبتدي', pengarang: ['المرغيناني'], hlm: 954, bukti: [OI, WS] },
  raddmuhtar: { tajuk: 'رد المحتار', pengarang: ['عابدين'], hlm: 4258, bukti: [OI, WS] },
  risalah: { tajuk: ['الرسالة لابن أبي زيد القيرواني', 'الرسالة للقيرواني', 'متن الرسالة'], pengarang: ['القيرواني'], hlm: 168, bukti: [OI, WS] },
  khalil: { tajuk: ['مختصر خليل', 'مختصر العلامة خليل'], pengarang: ['خليل بن إسحاق'], hlm: 250, bukti: [OI, WS] },
  qawanin: { tajuk: 'القوانين الفقهية', pengarang: ['جزي'], hlm: 293, bukti: [OI, WS] },
  fawakih: { tajuk: 'الفواكه الدواني', pengarang: ['النفراوي'], hlm: 779, bukti: [OI, WS] },
  dasuqi: { tajuk: 'الشرح الكبير للشيخ الدردير وحاشية الدسوقي', pengarang: ['الدسوقي'], hlm: 2131, bukti: [OI, WS] },
  zad: { tajuk: 'زاد المستقنع', pengarang: ['الحجاوي'], hlm: 225, bukti: [OI, WS] },
  uddah: { tajuk: 'العدة شرح العمدة', pengarang: ['المقدسي'], hlm: 683, bukti: [OI, WS] },
  raudmurbi: { tajuk: 'الروض المربع', pengarang: ['البهوتي'], hlm: 735, bukti: [OI, WS] },
  kasysyaf: { tajuk: 'كشاف القناع', pengarang: ['البهوتي'], hlm: 3211, bukti: [OI, WS] },
  ibnqudamah: { tajuk: 'المغني لابن قدامة', pengarang: ['قدامة'], hlm: 5010, bukti: [OI, WS] }
};

const teks = h => normText(String(h).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&\w+;|&#\d+;/g, ' '));
const kata = (t, k) => ` ${t} `.includes(` ${normText(k)} `);

/** Maklumat pengarang pada halaman kitab: selepas label pengarang dalam kad buku, dan teks pautan ke halaman pengarang */
export function pengarangHalaman(html) {
  const t = teks(html), out = [...String(html).matchAll(/<a[^>]+href="[^"]*\/author\/\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)].map(m => teks(m[1]));
  for (const m of t.matchAll(/(?:^| )(?:المولف|المؤلف|تاليف|تأليف|اسم المولف|اسم المؤلف) /g)) out.push(t.slice(m.index, m.index + 260).split(/ (?:المتوفي|المتوفى|المحقق|تحقيق|الناشر|الطبعه|الطبعة|عدد) /)[0]);
  // Kad buku dipotong pada medan seterusnya supaya nama pentahqiq, penerbit atau teks lain tidak dikira sebagai pengarang
  return out;
}
/** Semak satu halaman kitab: { ok, sebab, tajuk, pengarang } */
export function semakHalaman(k, html) {
  const s = SAH[k], tajuk = teks((String(html).match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const orang = pengarangHalaman(html), kena = s && orang.find(o => s.pengarang.some(p => kata(o, p)));
  const sebab = !s ? 'tiada baris SAH' : ![].concat(s.tajuk).some(j => kata(tajuk, j)) ? `tajuk tidak sepadan (dijangka "${s.tajuk}", dijumpai "${tajuk.slice(0, 120)}")`
    : !kena ? `pengarang tidak sepadan (dijangka ${s.pengarang.join(' / ')}, dijumpai "${(orang[0] || 'tiada maklumat pengarang').slice(0, 160)}")` : '';
  return { ok: !sebab, sebab, tajuk, pengarang: (kena || '').slice(0, 120) };
}

const kunci = b => `${b.k}|${b.id}|${SAH[b.k] ? SAH[b.k].tajuk + '|' + SAH[b.k].pengarang.join(',') : ''}`;
export const bacaSah = async () => { try { return JSON.parse(await readFile(FAIL, 'utf8')); } catch { return {}; } };
export const telahSah = (rekod, b) => rekod[b.k]?.kunci === kunci(b);

async function ambil(id) {
  let err = '';
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://shamela.ws/book/${id}`, { headers: { 'user-agent': UA, 'accept-language': 'ar,en' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return { html: await r.text() };
      if (r.status === 404) return { tiada: true, err: 'HTTP 404' };
      err = `HTTP ${r.status}`;
    } catch (e) { err = e.message; }
    await new Promise(z => setTimeout(z, 3000 * (i + 1)));
  }
  return { err };
}

async function utama() {
  const ketat = process.env.SAH_KETAT === '1', rekod = await bacaSah(), salah = [], belum = [], baris = [];
  let putus = 0;   // selepas 3 kitab berturut-turut gagal dicapai, Shamela dianggap tidak tersedia dan baki tidak dicuba
  for (const b of KITAB) {
    if (telahSah(rekod, b)) { baris.push([b, 'disahkan (rekod)', rekod[b.k].tajuk]); continue; }
    const r = putus >= 3 ? { err: 'Shamela tidak tersedia; tidak dicuba' } : await ambil(b.id);
    putus = r.html || r.tiada ? 0 : putus + 1;
    if (!r.html && !r.tiada) { belum.push(b); baris.push([b, 'belum disahkan', r.err]); console.log(`${b.k} (${b.id}): Shamela tidak dapat dicapai: ${r.err}`); continue; }
    const h = r.tiada ? { ok: false, sebab: 'halaman kitab tiada (404)' } : semakHalaman(b.k, r.html);
    console.log(`${b.k} (${b.id}): ${h.ok ? 'OK' : 'SALAH: ' + h.sebab} | ${h.tajuk || ''} | ${h.pengarang || ''}`);
    if (h.ok) rekod[b.k] = { kunci: kunci(b), tajuk: h.tajuk, pengarang: h.pengarang, tarikh: new Date().toISOString().slice(0, 10) };
    else { salah.push(`${b.k} (${b.id}): ${h.sebab}`); delete rekod[b.k]; }
    baris.push([b, h.ok ? 'disahkan' : 'SALAH', h.ok ? `${h.tajuk}` : h.sebab]);
    await new Promise(z => setTimeout(z, 300));
  }
  await mkdir(CACHE, { recursive: true });
  await writeFile(FAIL, JSON.stringify(rekod));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Pengesahan ID kitab (Shamela)\n\n| Kitab | Mazhab | ID | Status | Dijumpai |\n|---|---|---|---|---|\n${baris.map(([b, s, t]) => `| ${b.name} | ${b.mazhab} | ${b.id} | ${s} | ${String(t).replace(/[|\n]/g, ' ').slice(0, 160)} |`).join('\n')}\n\n`);
  for (const s of salah) console.log(`::error::ID kitab salah: ${s}`);
  if (belum.length) console.log(`::${ketat ? 'error' : 'warning'}::${belum.length} kitab belum dapat disahkan di Shamela: ${belum.map(b => b.k).join(', ')}`);
  if (salah.length || (ketat && belum.length)) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await utama();
