/*
 * Peta halaman Shamela -> [indeks fail, muka surat PDF] daripada hasil OCR (padan-pdf.mjs).
 * failOcr[f] = { mukaSuratPdf: [halamanShamela, skor, ...[halaman lain pada muka surat itu, skor]] atau 0 }.
 * Padanan yang melanggar tertib menaik dibuang (jujukan tidak menurun terpanjang); bagi setiap halaman Shamela diambil
 * muka surat PDF pertama yang mengandungi teksnya. Halaman tanpa padanan diisi hanya jika kedua-dua jirannya dalam fail
 * yang sama, jaraknya kecil dan bezanya konsisten.
 */
export function bina(failOcr, N) {
  const entri = [];
  failOcr.forEach((ocr, f) => Object.entries(ocr).filter(([, v]) => v).forEach(([p, [n, , ...lain]]) => {
    entri.push({ f, p: +p, n });
    for (const [m, s] of lain) entri.push({ f, p: +p, n: m, s });
  }));
  entri.sort((a, b) => a.f - b.f || a.p - b.p || a.n - b.n);
  const tail = [], prev = new Array(entri.length), idx = [];
  entri.forEach((e, i) => {
    let lo = 0, hi = tail.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (entri[tail[mid]].n <= e.n) lo = mid + 1; else hi = mid; }
    prev[i] = lo ? tail[lo - 1] : -1; tail[lo] = i;
  });
  for (let i = tail.length ? tail[tail.length - 1] : -1; i >= 0; i = prev[i]) idx.push(i);
  const peta = {}, urutan = idx.reverse().map(i => entri[i]), skor = {};
  for (const e of urutan) if (e.s === undefined && !peta[e.n]) peta[e.n] = [e.f, e.p];
  // Halaman pendek yang berkongsi muka surat dengan halaman lain: muka surat yang mengandungi bahagian terbesarnya
  for (const e of urutan) if (e.s !== undefined && (!peta[e.n] || e.s > skor[e.n])) { peta[e.n] = [e.f, e.p]; skor[e.n] = e.s; }
  // Hujung peta: halaman pertama atau terakhir yang jauh terpisah daripada jirannya (cth. mukadimah pentahqiq yang memetik
  // teks kitab) dibuang, kerana satu halaman Shamela tidak mungkin merentasi berpuluh muka surat PDF
  const urut = () => Object.keys(peta).map(Number).sort((a, b) => a - b);
  const jauh = (a, b) => peta[a][0] === peta[b][0] && Math.abs(peta[b][1] - peta[a][1]) > 10 * Math.abs(b - a);
  for (let u = urut(); u.length > 1 && jauh(u[0], u[1]); u = urut()) delete peta[u[0]];
  for (let u = urut(); u.length > 1 && jauh(u[u.length - 2], u[u.length - 1]); u = urut()) delete peta[u[u.length - 1]];
  const ada = urut();
  for (let i = 1; i < ada.length; i++) {
    const a = ada[i - 1], b = ada[i], [fa, pa] = peta[a], [fb, pb] = peta[b];
    // Halaman di antara dua halaman pada muka surat yang sama pasti berada pada muka surat itu juga
    if (b - a > 1 && b - a <= 8 && fa === fb && pa === pb) for (let n = a + 1; n < b; n++) peta[n] = [fa, pa];
    if (b - a > 1 && b - a <= 4 && fa === fb && pb - pa === b - a) for (let n = a + 1; n < b; n++) peta[n] = [fa, pa + n - a];
  }
  return Object.fromEntries(Object.entries(peta).filter(([n]) => +n >= 1 && +n <= N));
}

/*
 * Peta gabungan: setiap naskhah dipetakan berasingan (tertib menaik dalam naskhah itu). Naskhah terdahulu diutamakan, tetapi muka surat
 * yang mempunyai gambar yang disahkan (paparan) sentiasa mengatasi muka surat yang hanya mempunyai pautan PDF.
 */
export function gabung(senarai, N) {
  // senarai = [{ ocr: [{ mukaSurat: [halaman, skor] | 0 } bagi setiap fail], gambar: [true | false bagi setiap fail] }]
  const peta = {}, bergambar = {};
  let off = 0;
  for (const r of senarai) {
    for (const [n, [f, m]] of Object.entries(bina(r.ocr, N))) {
      if (peta[n] && !(r.gambar[f] && !bergambar[n])) continue;
      peta[n] = [off + f, m]; bergambar[n] = !!r.gambar[f];
    }
    off += r.ocr.length;
  }
  return { peta, gambar: Object.values(bergambar).filter(Boolean).length };
}

/** Teks setiap muka surat daripada fail _djvu.xml archive.org (satu <OBJECT> bagi satu muka surat) */
export function teksDjvu(xml) {
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return String(xml).split(/<OBJECT\b/).slice(1).map(o => [...o.matchAll(/<WORD\b[^>]*>([^<]*)<\/WORD>/g)].map(m => m[1]).join(' ')
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)
    // OCR berbahasa Parsi (item lama) menulis ya dan kaf dengan kod huruf Parsi
    .replace(/[یې]/g, 'ي').replace(/ک/g, 'ك'));
}
