/*
 * Laporan liputan kitab: bagi setiap kitab dan mazhab, bilangan halaman Shamela, halaman yang ada teks, halaman yang dipadankan dengan
 * muka surat PDF, dan halaman yang ada GAMBAR cetakan yang disahkan (yang dilihat oleh pembaca). Pautan PDF sahaja bukan gambar.
 * Membaca .cache/shamela/<id>.json dan aset/rujukan/cetakan.json; ditulis ke log dan ringkasan GitHub Actions.
 */
import { readFile, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KITAB } from '../src/rujukan.js';
import { SAH } from './sah-kitab.mjs';

/** Kiraan satu kitab daripada teks (senarai halaman atau null) dan rekod cetakan.json (atau undefined) */
export function kiraLiputan(pages, cetak, jangka = 0) {
  const n = Object.entries(cetak?.peta || {});
  return { hlm: pages ? pages.length : jangka, teks: pages ? pages.filter(Boolean).length : 0, pdf: n.length, gambar: n.filter(([, [f]]) => cetak.paparan?.[f]).length };
}
export const jumlah = xs => xs.reduce((a, x) => ({ hlm: a.hlm + x.hlm, teks: a.teks + x.teks, pdf: a.pdf + x.pdf, gambar: a.gambar + x.gambar }), { hlm: 0, teks: 0, pdf: 0, gambar: 0 });

async function utama() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..'), json = async f => { try { return JSON.parse(await readFile(join(root, f), 'utf8')); } catch { return null; } };
  const cetakan = await json('aset/rujukan/cetakan.json') || {}, kitab = [];
  for (const b of KITAB) kitab.push({ b, x: kiraLiputan((await json(`.cache/shamela/${b.id}.json`))?.pages, cetakan[b.k], SAH[b.k]?.hlm) });
  const sel = (x, k) => `${x[k]} (${x.hlm ? Math.floor(x[k] / x.hlm * 100) : 0}%)`, baris = (nama, m, x) => `| ${nama} | ${m} | ${x.hlm} | ${sel(x, 'teks')} | ${sel(x, 'pdf')} | ${sel(x, 'gambar')} |`;
  const out = ['### Liputan kitab', '', '| Kitab | Mazhab | Halaman | Ada teks | Dipadankan dengan PDF | Ada gambar cetakan |', '|---|---|---|---|---|---|'];
  for (const m of ['syafii', 'hanafi', 'maliki', 'hanbali', 'banding']) {
    const xs = kitab.filter(({ b }) => b.mazhab === m);
    for (const { b, x } of xs) out.push(baris(b.name, m, x));
    out.push(baris(`**Jumlah ${m}**`, m, jumlah(xs.map(y => y.x))));
  }
  out.push(baris('**Semua kitab**', '-', jumlah(kitab.map(y => y.x))), '', 'Bilangan halaman kitab yang belum dimuat turun ialah anggaran.', '');
  console.log(out.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, out.join('\n') + '\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await utama();
