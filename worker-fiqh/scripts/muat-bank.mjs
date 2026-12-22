/*
 * Bina bank soalan Jabatan Mufti (src/soalan.js) ke dalam aset/, selepas scripts/muat-rujukan.mjs.
 * Proses berasingan: indeks rujukan sudah menggunakan hampir semua memori Node, dan kegagalan di sini tidak boleh merosakkannya.
 * Input: .cache/mufti (muat-mufti.mjs) dan .cache/shamela (muat-rujukan.mjs).
 */
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUFTI, KITAB } from '../src/rujukan.js';
import { bankSoalan } from '../src/soalan.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), CACHE = join(ROOT, '.cache');
const baca = f => readFile(join(CACHE, f), 'utf8').then(JSON.parse).catch(() => null);
const laman = {}, kitab = {};
for (const m of MUFTI) laman[m.k] = (await baca(`mufti/${m.k}.json`))?.artikel || [];
for (const b of KITAB) { const c = await baca(`shamela/${b.id}.json`); if (c?.pages) kitab[b.k] = c.pages.map(t => String(t || '').trim()); }

const { files, semua, kira, padan, berbab, tolak } = bankSoalan(laman, kitab);
if (!semua.length) console.log('::warning::Bank soalan kosong: tiada artikel Jabatan Mufti dalam cache');
else for (const [path, isi] of files) {
  const f = join(ROOT, 'aset', path);
  await mkdir(dirname(f), { recursive: true });
  await writeFile(f, isi);
}
const dalil = semua.filter(s => s.quran.length || s.hadis.length || s.kitab.length).length;
const ringkas = `${semua.length} soal jawab unik, ${dalil} dengan rujukan dalil yang dikenal pasti, ${padan.size} memetik halaman kitab, ${berbab} lagi dengan bab kitab berkaitan: ${Object.entries(kira).map(([k, n]) => `${k} ${n}`).join(', ')}`;
console.log(`Bank soalan: ${ringkas}`);
// Tajuk bab yang tidak ditemui pada halamannya tidak dipaparkan; betulkan nombornya dalam src/bab-kitab.js
if (tolak.length) console.log(`::warning::Bab kitab ditolak (${tolak.length}): ${tolak.join('; ')}`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n### Bank soalan Jabatan Mufti\n\n${ringkas}\n`);
