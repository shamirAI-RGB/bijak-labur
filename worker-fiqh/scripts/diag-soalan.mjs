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
for (const k of Object.keys(b.kira)) { const x = S.filter(s => s.k === k); for (const s of [x[Math.floor(x.length / 3)], x[Math.floor(x.length / 2)]]) console.log('E>>>', JSON.stringify({ ...s, isi: s.isi.slice(0, 900) }, null, 1)); }
