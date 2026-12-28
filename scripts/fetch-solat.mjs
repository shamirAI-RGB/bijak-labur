// Muat turun waktu solat JAKIM (bulan ini dan bulan depan) untuk semua zon ke data/solat/.
// Digunakan sebagai sandaran jika api.waktusolat.app tidak dapat dicapai dari pelayar atau app.
// Zon atau bulan yang tiada di api.waktusolat.app (cth. Januari 2027: Selangor dan Sabah) diambil terus daripada
// portal e-Solat JAKIM (scripts/solat-jakim.mjs), tetapi hanya jika failnya belum ada, supaya permintaan ke sana sedikit.
import { existsSync, mkdirSync, writeFileSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { ambilJakim } from './solat-jakim.mjs';
import { semakZon } from './bina-solat-negeri.mjs';

const API = 'https://api.waktusolat.app';
const OUT = 'data/solat';
mkdirSync(OUT, { recursive: true });

const now = new Date(Date.now() + 8 * 3600e3); // waktu Malaysia
const months = [[now.getUTCFullYear(), now.getUTCMonth() + 1]];
months.push(months[0][1] === 12 ? [months[0][0] + 1, 1] : [months[0][0], months[0][1] + 1]);
const keep = new Set(months.map(([y, m]) => `${y}-${String(m).padStart(2, '0')}`));

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.json();
      if (r.status === 404) throw Object.assign(new Error('Tiada data (404): ' + url), { tiada: true });
    } catch (e) { if (e.tiada) throw e; }
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
  throw new Error('Gagal: ' + url);
}

/* Kesilapan sejam dalam data sumber pada satu hari sahaja (cth. Asar WLY02, 10 Januari 2027): kedua-dua hari jiran sepadan
   antara satu sama lain, tetapi hari itu berbeza 55 hingga 65 minit. Nilai diganti dengan purata hari jiran. */
function betulkanSejam(j) {
  const S = 86400;
  (j && j.prayers || []).forEach((p, i, L) => {
    const a = L[i - 1], b = L[i + 1];
    if (!a || !b || a.day !== p.day - 1 || b.day !== p.day + 1) return;
    for (const k of ['fajr', 'syuruk', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const x = a[k] + S, y = b[k] - S, beza = Math.abs(p[k] - (x + y) / 2);
      if (Math.abs(x - y) <= 300 && beza >= 3300 && beza <= 3900) p[k] = Math.round((x + y) / 120) * 60;
    }
  });
  return j;
}

let zones;
try { zones = await get(`${API}/zones`); writeFileSync(`${OUT}/zones.json`, JSON.stringify(zones)); }
catch (e) { zones = JSON.parse(readFileSync(`${OUT}/zones.json`, 'utf8')); console.warn('Senarai zon sedia ada digunakan:', e.message); }
const namaFail = ({ z, y, m }) => `${OUT}/${z}-${y}-${String(m).padStart(2, '0')}.json`;
let ok = 0;
const jobs = zones.flatMap(z => months.map(([y, m]) => ({ z: z.jakimCode, y, m }))), gagal = [];
for (let i = 0; i < jobs.length; i += 4) {
  await Promise.all(jobs.slice(i, i + 4).map(async job => {
    const { z, y, m } = job;
    try {
      const j = await get(`${API}/v2/solat/${z}?year=${y}&month=${m}`);
      if (!j.prayers || j.prayers.length !== new Date(Date.UTC(y, m, 0)).getUTCDate()) throw new Error('kosong atau tidak lengkap');
      writeFileSync(namaFail(job), JSON.stringify(betulkanSejam(j)));
      ok++;
    } catch (e) { gagal.push(job); console.warn(z, y, m, e.message); }
  }));
}

/* Sandaran rasmi: satu permintaan pada satu masa, dan berhenti selepas 3 kegagalan berturut-turut supaya portal JAKIM tidak dibebani.
   Data disemak seperti halaman negeri (semakZon: bilangan hari, julat dan Zohor berbanding kedudukan matahari) sebelum disimpan. */
const longitud = Object.fromEntries([...readFileSync('js/solat.js', 'utf8').matchAll(/([A-Z]{3}\d\d): \[[\d.]+, ([\d.]+)\]/g)].map(x => [x[1], +x[2]]));
const tiada = [];
let jakim = 0, kekal = 0, berturut = 0;
for (const job of gagal) {
  const { z, y, m } = job, nama = `${z}-${y}-${String(m).padStart(2, '0')}`;
  if (existsSync(namaFail(job))) { kekal++; continue; }
  if (berturut >= 3) { tiada.push(nama); continue; }
  if (jakim || berturut) await new Promise(res => setTimeout(res, 1500));
  try {
    const j = await ambilJakim(z, y, m);
    semakZon(z, nama.slice(6), j, longitud[z]);
    writeFileSync(namaFail(job), JSON.stringify(j));
    jakim++; berturut = 0;
  } catch (e) { berturut++; tiada.push(nama); console.warn(e.message); }
}
// Buang fail bulan lama
for (const f of readdirSync(OUT)) {
  const m = f.match(/-(\d{4}-\d{2})\.json$/);
  if (m && !keep.has(m[1])) unlinkSync(`${OUT}/${f}`);
}

// Takwim Hijri JAKIM untuk js/hijri.js (HIJRI=1, aliran kerja bulanan sahaja). Ditulis hanya jika setiap bulan
// berturutan dan 29 atau 30 hari, serta tidak lebih pendek daripada jadual sedia ada.
if (process.env.HIJRI) await hijri().catch(e => console.warn('Takwim Hijri dilangkau:', e.message));
async function hijri() {
  const FAIL = 'js/hijri-data.js', mula = {};
  const [y0, m0] = [2023, 5], had = (now.getUTCFullYear() + 2 - y0) * 12, senarai = Array.from({ length: had }, (_, i) => [y0 + Math.floor((m0 - 1 + i) / 12), (m0 - 1 + i) % 12 + 1]);
  for (let i = 0; i < senarai.length; i += 4) {
    const r = await Promise.all(senarai.slice(i, i + 4).map(async ([y, m]) => {
      for (let c = 0; c < 3; c++) {
        try {
          const r = await fetch(`${API}/v2/solat/WLY01?year=${y}&month=${m}`);
          if (r.status === 404) return null;   // takwim belum diterbitkan
          if (r.ok) return { y, m, p: (await r.json()).prayers || [] };
        } catch {}
        await new Promise(res => setTimeout(res, 1500 * (c + 1)));
      }
      return null;
    }));
    for (const b of r) for (const p of b ? b.p : []) if (/^14\d\d-\d\d-01$/.test(p.hijri || '')) mula[p.hijri.slice(0, 7)] = Date.UTC(b.y, b.m - 1, p.day);
    if (r.every(x => !x)) break;
  }
  const k = Object.keys(mula).sort(), panjang = [];
  for (let i = 1; i < k.length; i++) {
    const [a, b] = [k[i - 1], k[i]].map(x => +x.slice(0, 4) * 12 + +x.slice(5)), hari = (mula[k[i]] - mula[k[i - 1]]) / 864e5;
    if (b !== a + 1 || (hari !== 29 && hari !== 30)) return console.warn(`Takwim Hijri tidak sah pada ${k[i]} (${hari} hari); fail lama dikekalkan`);
    panjang.push(hari === 30 ? '0' : '9');
  }
  const teks = readFileSync(FAIL, 'utf8'), lama = (teks.match(/bulan: '([09]+)'/) || [])[1] || '';
  const mulaLama = (teks.match(/mula: \[\d+, \d+, '([\d-]+)'/) || [])[1] || '9', mulaBaru = k.length ? new Date(mula[k[0]]).toISOString().slice(0, 10) : '9';
  if (mulaBaru > mulaLama) return console.warn(`Takwim Hijri bermula lewat (${mulaBaru}); fail lama dikekalkan`);
  if (panjang.length < lama.length) return console.warn(`Takwim Hijri lebih pendek (${panjang.length} < ${lama.length}); fail lama dikekalkan`);
  writeFileSync(FAIL, `// Dijana oleh scripts/fetch-solat.mjs daripada data waktu solat JAKIM. Jangan sunting terus.
// mula: [tahun Hijri, bulan, tarikh Masihi hari pertama]; bulan: panjang setiap bulan berturut-turut (0 = 30 hari, 9 = 29 hari).
window.HIJRI_JAKIM = { mula: [${+k[0].slice(0, 4)}, ${+k[0].slice(5)}, '${new Date(mula[k[0]]).toISOString().slice(0, 10)}'], bulan: '${panjang.join('')}' };
`);
  console.log(`Takwim Hijri: ${panjang.length} bulan`);
}
console.log(`Selesai: ${ok} fail daripada api.waktusolat.app, ${jakim} daripada e-Solat JAKIM, ${kekal} fail lama dikekalkan, ${tiada.length} tiada${tiada.length ? ': ' + tiada.join(' ') : ''}`);
if (ok + jakim === 0) process.exit(1);
