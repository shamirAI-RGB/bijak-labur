import { readFile, readdir } from 'node:fs/promises';
const D = '.cache/mufti';
const cincang = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
for (const f of (await readdir(D)).sort()) {
  const a = JSON.parse(await readFile(`${D}/${f}`, 'utf8')).artikel || [];
  if (!a.length) { console.log('##', f, 0); continue; }
  const ms = t => (t.match(/\b(yang|dan|dengan|tidak|dalam|adalah|kepada)\b/gi) || []).length, en = t => (t.match(/\b(the|of|and|is|that|for|with)\b/gi) || []).length;
  const cap = new Set(a.map(x => x[3].slice(0, 600))), jalan = {};
  let M = 0, tanya = 0, pdf = 0;
  for (const [u, t, , x] of a) {
    const m = ms(x) > en(x); if (m) M++; if (/\?|^(hukum|adakah|bolehkah|apakah)|hukum/i.test(t) && m) tanya++; if (x.includes('\f')) pdf++;
    const p = decodeURIComponent(new URL(u).pathname).split('/').slice(1, 4).map(s => s.replace(/\d+/g, 'N').slice(0, 24)).slice(0, 3).join('/'); const kunci = f === 'selangor.json' ? p.split('/').slice(0, 1).join('/').replace(/-.*/, '-…') : p;
    jalan[kunci] = (jalan[kunci] || 0) + 1;
  }
  console.log('##', f, a.length, 'unik', cap.size, 'melayu', M, 'tajuk soalan', tanya, 'pdf', pdf);
  console.log(Object.entries(jalan).sort((p, q) => q[1] - p[1]).slice(0, 16).map(x => x.join('=')).join(' ; '));
  const s = [...a].sort((p, q) => cincang(p[0]) - cincang(q[0]));
  for (const x of s.slice(0, a.length > 5000 ? 45 : 8)) console.log('T|', x[2], '|', x[1], '|', x[0].slice(0, 130), '|', x[3].length);
  for (const x of s.slice(0, a.length > 5000 ? 9 : 2)) console.log('>>>>', x[1], '\n' + x[3].slice(0, 2600), '\n<<<<');
}
