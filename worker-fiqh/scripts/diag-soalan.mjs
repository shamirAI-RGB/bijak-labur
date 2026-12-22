import { readFile, readdir } from 'node:fs/promises';
import { bankSoalan } from '../src/soalan.js';
import { petikanArab, kitabDisebut } from '../src/padan-kitab.js';
import { KITAB, cetakan } from '../src/rujukan.js';
const D = '.cache/mufti', laman = {}, kitab = {};
for (const f of (await readdir(D)).sort()) laman[f.replace('.json', '')] = JSON.parse(await readFile(`${D}/${f}`, 'utf8')).artikel || [];
for (const b of KITAB) try { kitab[b.k] = JSON.parse(await readFile(`.cache/shamela/${b.id}.json`, 'utf8')).pages.map(t => String(t || '').trim()); } catch { console.log('K| tiada', b.k); }
console.log('K|', Object.entries(kitab).map(([k, p]) => `${k} ${p.filter(x => x.length > 20).length}/${p.length}`).join(', '));
let peta = {}; try { peta = JSON.parse(await readFile('.cache/cetakan.json', 'utf8')).kitab; console.log('K| medan', JSON.stringify(Object.fromEntries(Object.entries(peta).map(([k, c]) => [k, [Object.keys(c).join(), c.liputan]])))); } catch (e) { console.log('K| cetakan', e.message); }
const t0 = Date.now(), b = bankSoalan(laman, kitab), S = b.semua, P = b.padan;
console.log('M| masa', Date.now() - t0, 'jumlah', S.length, 'berpadanan', P.size);
const kum = (L, f) => { const o = {}; L.forEach(s => { const k = f(s); o[k] = (o[k] || 0) + 1; }); return JSON.stringify(o); };
const semua = [...P].flatMap(([id, L]) => L.map(x => ({ id, ...x })));
console.log('M| kitab', kum(semua, x => x.k), 'sebut', kum(semua, x => x.sebut), 'negeri', kum([...P.keys()], x => x.split('-')[0]));
const arab = S.filter(s => petikanArab(s.asal).length); console.log('M| artikel berpetikan', arab.length, kum(arab, s => s.k), 'bukan hadis', arab.filter(s => petikanArab(s.asal).some(p => !p.hadis)).length);
const sebut = S.filter(s => kitabDisebut(s.asal).length); console.log('M| menyebut kitab', sebut.length, 'antaranya berpadanan', sebut.filter(s => P.has(s.id)).length, kum(sebut.flatMap(s => kitabDisebut(s.asal)), x => x));
const byId = new Map(S.map(s => [s.id, s]));
// Ketepatan: adakah jilid/halaman yang ditulis dalam artikel sama dengan halaman yang dipadankan?
const NAMA = { majmu: /majmu/i, mughni: /mughni al-muhtaj/i, raudhah: /r[aw]+[uw]?d/i, ianah: /anah/i, zuhaili: /islami/i, manhaji: /manhaji/i, kifayah: /kifayah/i };
const beza = {}; let n = 0;
for (const x of semua) { const s = byId.get(x.id), ce = cetakan(kitab[x.k][x.n - 1]); for (const r of s.kitab) { const m = r.match(/(\d+)\s*\/\s*(\d+)/); if (!m || !NAMA[x.k] || !NAMA[x.k].test(r)) continue; const d = (+m[1] === +ce.jilid ? 'j=' : 'j!') + (Math.abs(m[2] - ce.halaman) <= 1 ? 'h=' : 'h!'); (beza[x.k] ||= {})[d] = (beza[x.k][d] || 0) + 1; if (n++ < 12) console.log('J|', x.k, r, '~', ce.jilid + '/' + ce.halaman); } }
console.log('M| beza', JSON.stringify(beza));
for (let i = 0; i < semua.length; i += Math.max(1, Math.floor(semua.length / 28))) { const x = semua[i], s = byId.get(x.id); console.log('X|', x.k, x.n, x.sebut, '|', s.q.slice(0, 90), '|', x.petikan.slice(0, 160)); }
const tiada = sebut.filter(s => !P.has(s.id)); for (let i = 0; i < tiada.length; i += Math.max(1, Math.floor(tiada.length / 12))) console.log('T|', kitabDisebut(tiada[i].asal), petikanArab(tiada[i].asal).map(p => [p.hadis, p.kata.length, p.teks.slice(0, 90)]).slice(0, 3), tiada[i].kitab.slice(0, 3));
const ada = semua.filter(x => { const c = peta[x.k]; return c && c.peta && c.peta[x.n]; }); console.log('M| bergambar', ada.length, '/', semua.length);

const { cetakPdf } = await import('../src/rujukan.js');
const gg = semua.filter(x => x.sebut && peta[x.k]?.peta?.[x.n]); for (let i = 0; i < gg.length; i += Math.floor(gg.length / 7)) { const x = gg[i], c = peta[x.k], rs = [c, ...(c.tambahan || [])], f = rs.flatMap(r => r.fail || []), m = c.peta[x.n], v = f[m[0]]?.paparan; console.log('G|', x.k, x.n, byId.get(x.id).q, '|', x.petikan.slice(0, 200), '|', v?.gambar?.replace('{n}', m[1] + (v.off || 0))); }
console.log('M| saiz halaman', JSON.stringify([...P.values()]).length);
const gbr = x => { const c = peta[x.k]; if (!c?.peta?.[x.n]) return ''; const f = [c, ...(c.tambahan || [])].flatMap(r => r.fail || []), m = c.peta[x.n], v = f[m[0]]?.paparan; return v?.gambar ? v.gambar.replace('{n}', m[1] + (v.off || 0)) : ''; };
const G2 = semua.filter(gbr); console.log('M| GAMBAR SEBENAR', G2.length, '/', semua.length, 'soal jawab', new Set(G2.map(x => x.id)).size, kum(G2, x => x.k), 'tiada:', kum(semua.filter(x => !gbr(x)), x => x.k));
const R = G2.filter(x => x.sebut); await Promise.all([['A', /inai/i], ['B', /inhaler|air liur/i], ['C', /idah|iddah|korban/i]].map(async ([t, re]) => { const x = R.find(x => re.test(byId.get(x.id).q)) || R[t.charCodeAt(0)];
  const r = await fetch(gbr(x)), b2 = Buffer.from(await r.arrayBuffer()); console.log('Z|', t, r.status, r.headers.get('content-type'), b2.length, x.k, x.n, byId.get(x.id).q, '|', x.petikan.slice(0, 200)); const s = b2.toString('base64'); for (let i = 0; i < s.length; i += 4000) console.log(`IMG${t}|${s.slice(i, i + 4000)}|`); }));
