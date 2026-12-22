import { readFile, readdir } from 'node:fs/promises';
import { bankSoalan } from '../src/soalan.js';
const D = '.cache/mufti', laman = {};
for (const f of (await readdir(D)).sort()) laman[f.replace('.json', '')] = JSON.parse(await readFile(`${D}/${f}`, 'utf8')).artikel || [];
const t0 = Date.now(), b = bankSoalan(laman), S = b.semua;
console.log('JUMLAH', S.length, JSON.stringify(b.kira), Date.now() - t0, 'ms; indeks', b.files.get('rujukan/soalan.json').length, 'bait; semua', [...b.files.values()].reduce((n, x) => n + x.length, 0));
const kum = f => { const o = {}; S.forEach(s => { const k = f(s); o[k] = (o[k] || 0) + 1; }); return JSON.stringify(o); };
console.log('bab', kum(s => s.bab), 'jenis', kum(s => s.jenis), 'ringkas', S.filter(s => s.ringkas).length, 'tanya', S.filter(s => s.tanya).length, 'quran', S.filter(s => s.quran.length).length, 'hadis', S.filter(s => s.hadis.length).length, 'kitab', S.filter(s => s.kitab.length).length, 'tiada dalil', S.filter(s => !s.quran.length && !s.hadis.length && !s.kitab.length).length);
const langkah = Math.max(1, Math.floor(S.length / 170));
for (let i = 0; i < S.length; i += langkah) console.log('Q|', S[i].k, S[i].bab, S[i].jenis, '|', S[i].q, '|', S[i].quran.join(' '), '|', S[i].hadis.slice(0, 2).join('; '), '|', S[i].kitab.slice(0, 2).join('; '));

const A = S.filter(s => s.k === 'selangor' && s.tanya); for (let i = 1; i < A.length; i += Math.floor(A.length / 70)) console.log('S|', A[i].q, '<<', JSON.parse(b.files.get('rujukan/soalan.json')).senarai.find(x => x[0] === A[i].id)[7], '<=', A[i].tanya.replace(/\n/g, ' ').slice(0, 170));
const pj = {}; S.forEach(s => { const n = Math.min(220, Math.floor(s.q.length / 20) * 20); pj[n] = (pj[n] || 0) + 1; }); console.log('panjang q', JSON.stringify(pj));
import { gzipSync } from 'node:zlib'; console.log('gzip indeks', gzipSync(b.files.get('rujukan/soalan.json')).length, 'fail', b.files.size, 'baldi terbesar', Math.max(...[...b.files].filter(x => x[0].startsWith('rujukan/s/')).map(x => x[1].length)));
const pdf = S.filter(s => /pdf/i.test(s.url)); for (const s of pdf.filter((x, i) => i % Math.ceil(pdf.length / 6) === 0)) console.log('P>>>', s.q, '|', s.isi.slice(0, 500).replace(/\n/g, ' / '));

// Carian pelanggan sebenar terhadap bank sebenar
{
  const vm = await import('node:vm'), { readFileSync } = await import('node:fs');
  const el = { addEventListener() {} };
  const c = vm.createContext({ console, document: el, window: {}, store: { get: (k, d) => d }, esc: x => x, icon: () => '', toast() {}, $: () => null, $$: () => [], setTimeout, clearTimeout,
    fetch: async () => ({ ok: true, json: async () => JSON.parse(b.files.get('rujukan/soalan.json')) }) });
  for (const f of ['fiqh-data', 'fiqh-soalan', 'fiqh-bank']) vm.runInContext(readFileSync(new URL(`../../js/${f}.js`, import.meta.url), 'utf8') + `;globalThis.${{ 'fiqh-data': 'FiqhData', 'fiqh-soalan': 'FiqhSoalan', 'fiqh-bank': 'FiqhBank' }[f]} = ${{ 'fiqh-data': 'FiqhData', 'fiqh-soalan': 'FiqhSoalan', 'fiqh-bank': 'FiqhBank' }[f]}`, c);
  let t = Date.now(); await c.FiqhBank.muat(); console.log('C| indeks', Date.now() - t, 'ms');
  for (const q of ['hukum pakai emas lelaki', 'boleh ke puasa kalau muntah', 'jamak solat di pejabat', 'forex halal ke', 'talak dalam whatsapp', 'zakat kwsp', 'kucing masuk kereta', 'hukum tatu', 'solat dalam kapal terbang', 'bitcoin', 'isteri keluar rumah tanpa izin suami', 'darah istihadah solat', 'aqiqah dan korban serentak', 'makan sup di kedai bukan islam'])
    { t = Date.now(); const r = c.FiqhBank.cari(q, 0.55); console.log('C|', q, '=>', r.length, Date.now() - t, 'ms |', r.slice(0, 4).map(x => x.q.slice(0, 80)).join(' | ')); }
}
