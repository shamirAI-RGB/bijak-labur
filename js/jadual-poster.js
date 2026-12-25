/* Ar-Rushd: lukisan jadual seminggu (kanvas, tanpa pustaka luar). Dikongsi oleh eksport JPG/PDF (js/jadual.js) dan
   Studio Skrin Kunci (js/skrin-kunci.js). Paksi menegak ialah masa sebenar, jadi ruang kosong antara kelas kelihatan.
   Tiada tarikh, tarikh Hijri atau waktu solat: pelajar memuat turun sekali dan menggunakannya sepanjang semester. */
(function () {
  const SANS = '"Schibsted Grotesk", -apple-system, "SF Pro Text", "Segoe UI", Roboto, sans-serif';
  const SERIF = 'Newsreader, "Iowan Old Style", "Palatino Linotype", Georgia, serif';
  const F = (w, px) => `${w} ${px}px ${SANS}`, FS = (w, px) => `${w} ${px}px ${SERIF}`;
  /* ---------- Pembantu lukisan ---------- */
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  function path(x, X, Y, w, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, Math.min(r, w / 2, h / 2)); else x.rect(X, Y, w, h); }
  function rr(x, c, X, Y, w, h, r) { path(x, X, Y, w, h, r); x.fillStyle = c; x.fill(); }
  const mix = (a, b, t) => { const A = a.match(/\w\w/g).map(v => parseInt(v, 16)), B = b.match(/\w\w/g).map(v => parseInt(v, 16)); return '#' + A.map((v, i) => Math.round(v * t + B[i] * (1 - t)).toString(16).padStart(2, '0')).join(''); };
  function fit(x, t, w) { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trimEnd() + '…'; }
  function wrap(x, t, w, max) {
    const out = []; let cur = '';
    for (const p of String(t).split(/\s+/)) { const n = cur ? cur + ' ' + p : p; if (!cur || x.measureText(n).width <= w) cur = n; else { out.push(cur); cur = p; } }
    out.push(cur);
    if (out.length > max) out.splice(max - 1, out.length, out.slice(max - 1).join(' '));
    return out.map(l => fit(x, l, w));
  }

  /* Bintik halus: kecerunan panjang tidak berjalur selepas dimampatkan ke JPEG */
  let bintik = null;
  function grain(x, W, H) {
    if (!bintik) { bintik = mk(160, 160); const g = bintik.getContext('2d'), im = g.createImageData(160, 160); let s = 7; for (let i = 0; i < im.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s & 1 ? 255 : 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = (s >> 4) % 11; } g.putImageData(im, 0, 0); }
    x.fillStyle = x.createPattern(bintik, 'repeat'); x.fillRect(0, 0, W, H);
  }
  /** Langit, matahari dan empat lapis bukit berkabus. o: { stops, sx, sy, sr, ufuk } dalam nisbah kanvas */
  function pemandangan(x, X, Y, W, H, o) {
    x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.translate(X, Y);
    const g = x.createLinearGradient(0, 0, 0, H * Math.min(1, o.ufuk + .12));
    o.stops.forEach((c, i) => g.addColorStop(i / (o.stops.length - 1), c));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const sx = W * o.sx, sy = H * o.sy, r = o.sr, hal = x.createRadialGradient(sx, sy, r * .6, sx, sy, r * 6);
    hal.addColorStop(0, 'rgba(255,240,214,.50)'); hal.addColorStop(.35, 'rgba(255,226,190,.16)'); hal.addColorStop(1, 'rgba(255,226,190,0)');
    x.fillStyle = hal; x.fillRect(0, 0, W, H);
    x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fillStyle = 'rgba(255,246,228,.94)'; x.fill();
    const akhir = o.stops[o.stops.length - 1], gelap = mix(o.stops[0], '#05070c', .42), L = Math.max(W, H * .95);
    for (let i = 0; i < 4; i++) {
      const tegak = H > W ? .5 : 1, y0 = H * (o.ufuk + (1 - o.ufuk) * [0, .2, .44, .7][i]), a = H * (1 - o.ufuk) * tegak * [.13, .15, .15, .12][i], f = [1.1, 1.7, 1.35, 2.1][i], ph = [.4, 2.3, 4.4, 1.1][i];
      x.beginPath(); x.moveTo(0, H);
      for (let px = 0; px <= W + 8; px += Math.max(3, W / 260)) { const u = px / L * Math.PI * 2; x.lineTo(px, y0 - a * (.62 * Math.sin(u * f + ph) + .3 * Math.sin(u * f * 2.3 + ph * 2) + .09 * Math.sin(u * f * 6.1 + ph))); }
      x.lineTo(W, H); x.closePath();
      const c = mix(gelap, akhir, [.34, .56, .78, 1][i]), hg = x.createLinearGradient(0, y0 - a, 0, y0 + (H - y0) * .8);
      hg.addColorStop(0, c); hg.addColorStop(1, mix(c, akhir, i === 3 ? 1 : .8)); x.fillStyle = hg; x.fill();
    }
    grain(x, W, H); x.restore();
  }

  /** Salinan kabur sebuah kanvas: dikecilkan separuh demi separuh, kemudian dibesarkan semula dengan licin (Safari tiada ctx.filter) */
  function kabur(src, W, H, n) {
    const t = [src];
    for (let i = 1; i <= n; i++) { const c = mk(Math.ceil(W / 2 ** i), Math.ceil(H / 2 ** i)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t[i - 1], 0, 0, c.width, c.height); t.push(c); }
    for (let i = n - 1; i >= 1; i--) { const g = t[i].getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t[i + 1], 0, 0, t[i].width, t[i].height); }
    return t[1];
  }

  /* ---------- Grid seminggu ---------- */
  function julatJam(J) {
    const lo = Math.min(8 * 60, ...J.slots.map(s => Math.floor(s.s / 60) * 60)), hi = Math.max(17 * 60, ...J.slots.map(s => Math.ceil(s.e / 60) * 60));
    return { lo, hi, jam: (hi - lo) / 60 };
  }
  const jamTxt = m => `${Math.floor(m / 60) % 12 || 12}`;
  const suku = m => m < 720 ? 'pg' : m < 840 ? 'tgh' : m < 1140 ? 'ptg' : 'mlm';
  /** o: { X, Y, W, ph (tinggi sejam), k, gut, kepala, hari, bilik, nama, masa, warna, th, pal, kod, kecil } */
  function grid(x, J, o) {
    const { X, Y, W, ph, k, gut, th } = o, { lo, hi } = julatJam(J), n = J.days.length, cw = (W - gut) / n, top = Y + o.kepala, yy = m => top + (m - lo) / 60 * ph, G = X + gut;
    x.textBaseline = 'alphabetic'; x.setLineDash([]);
    // Kepala hari
    x.textAlign = 'center'; x.fillStyle = th.text; x.font = FS(550, Math.min(17 * k, cw * .235));
    J.days.forEach((d, i) => x.fillText(J.DAY[d], G + cw * (i + .5), Y + o.kepala - 11 * k));
    // Jam: garis nipis dan nombor
    for (let m = lo; m <= hi; m += 60) {
      x.strokeStyle = th.line; x.lineWidth = Math.max(1, .7 * k); x.beginPath(); x.moveTo(G, yy(m)); x.lineTo(X + W, yy(m)); x.stroke();
      if (m === hi) break;
      x.textAlign = 'right'; x.font = F(650, 10 * k); x.fillStyle = th.muted; x.fillText(jamTxt(m), G - 7 * k, yy(m) + 9.5 * k);
      if ((m === lo || m === 720) && ph > 21 * k) { x.font = F(500, 7 * k); x.fillText(suku(m) === 'tgh' ? 'tgh' : suku(m), G - 7 * k, yy(m) + 18 * k); }
    }
    // Kelas
    J.days.forEach((d, i) => {
      const ss = J.slots.filter(s => s.d === d).map(s => ({ ...s, asal: s })).sort((a, b) => a.s - b.s || a.e - b.e);
      let lanes = [], end = -1, cl = [];
      const tutup = () => { cl.forEach(c => { c.n = lanes.length; }); cl = []; lanes = []; };
      for (const s of ss) { if (s.s >= end) tutup(); let l = lanes.findIndex(e => e <= s.s); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = s.e; s.lane = l; cl.push(s); end = Math.max(end, s.e); }
      tutup();
      for (const s of ss) {
        const gap = 2 * k, w = (cw - gap * 2) / s.n, bx = G + cw * i + gap + s.lane * w, by = yy(s.s) + 1.5 * k, bh = yy(s.e) - yy(s.s) - 3 * k, bw = w - (s.n > 1 ? 1.5 * k : 0), c = o.warna === false ? th.neutral : o.pal[s.hue % o.pal.length];
        const g = x.createLinearGradient(0, by, 0, by + bh); g.addColorStop(0, mix(c, '#ffffff', .9)); g.addColorStop(1, mix(c, '#000000', .9));
        x.save(); rr(x, g, bx, by, bw, bh, 6.5 * k); path(x, bx, by, bw, bh, 6.5 * k); x.clip();
        const p = Math.min(6 * k, bw * .08), tw = bw - p * 2, dasar = by + bh - 3.5 * k;
        let fs = o.kod * k; x.font = F(750, fs); const lw = x.measureText(s.it.course).width; if (lw > tw) fs = Math.max(fs * .4, fs * tw / lw * .98);
        fs = Math.min(fs, bh * .78);   // kelas 30 minit dalam minggu yang panjang
        x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.font = F(750, fs);
        let ty = by + Math.min(4.5 * k, bh * .16) + fs * .8; x.fillText(fit(x, s.it.course, tw), bx + p, ty);
        const kecil = o.kecil * k;
        const baris = (t, max, w8) => { x.font = F(w8, kecil); for (const l of wrap(x, t, tw, max)) { if (ty + kecil * 1.24 > dasar) return; ty += kecil * 1.24; x.fillText(l, bx + p, ty); } };
        x.fillStyle = 'rgba(255,255,255,.94)';
        ty += kecil * .1;
        // Kelas sejam: jika masa dan bilik tidak muat dalam dua baris, satukan; jika satu baris pun tidak muat, bilik di sebelah kod
        const masa = o.masa ? `${J.fmtShort(s.s)} – ${J.fmtShort(s.e)}` : '', bilik = o.bilik && s.room ? s.room : '', muat = n => ty + kecil * 1.24 * n <= dasar;
        if (masa && bilik && !muat(2)) {
          if (muat(1)) baris(`${bilik}, ${masa}`, 1, 600);
          else { x.font = F(750, fs); const kw = x.measureText(s.it.course).width + 10 * k; x.font = F(600, Math.min(kecil, fs)); if (tw - kw > 20 * k) x.fillText(fit(x, bilik, tw - kw), bx + p + kw, ty - kecil * .1); }
        } else { if (masa) baris(masa, 1, 550); if (bilik) baris(bilik, 2, 650); }
        if (o.nama && s.it.name) baris(J.nice(s.it.name), 2, 450);
        x.restore();
        if (J.clash && J.clash.has(s.asal)) { path(x, bx + k * .6, by + k * .6, bw - k * 1.2, bh - k * 1.2, 6 * k); x.strokeStyle = '#ffd9a0'; x.lineWidth = 1.2 * k; x.setLineDash([3 * k, 2.4 * k]); x.stroke(); x.setLineDash([]); }
      }
    });
    x.textAlign = 'left';
    return yy(hi);
  }

  async function fon() {
    if (!document.fonts || !document.fonts.load) return;
    await Promise.all(['700 20px "Schibsted Grotesk"', '500 20px Newsreader', 'italic 500 20px Newsreader'].map(f => document.fonts.load(f).catch(() => {})));
  }

  /* ---------- Poster A4 melintang (JPG dan PDF) ---------- */
  function a4(J) {
    const W = 2480, H = 1754, c = mk(W, H), x = c.getContext('2d'), S = J.S, T = 372;
    x.fillStyle = '#fbf8f1'; x.fillRect(0, 0, W, H);
    pemandangan(x, 0, 0, W, T, { stops: ['#173f4e', '#3f7f86', '#e2b27a', '#f3d3a2'], sx: .79, sy: .43, sr: 62, ufuk: .56 });
    const ged = x.createLinearGradient(0, 0, W * .62, 0); ged.addColorStop(0, 'rgba(10,32,42,.62)'); ged.addColorStop(1, 'rgba(10,32,42,0)'); x.fillStyle = ged; x.fillRect(0, 0, W, T);
    x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = '#ffffff';
    x.font = FS(500, 132); x.fillText('Jadual kelas', 88, 196);
    const jumlah = J.slots.reduce((a, s) => a + s.e - s.s, 0), jam = Math.round(jumlah / 6) / 10;
    x.font = F(600, 35); x.fillText(fit(x, [J.nice(S.campusName || '') || S.uni, S.label].filter(Boolean).join(', '), W * .62), 92, 262);
    x.font = F(450, 31); x.fillStyle = 'rgba(255,255,255,.9)'; x.fillText(`${S.items.length} kursus, ${jam} jam kelas seminggu`, 92, 310);
    // Petunjuk kursus di bawah
    const kol = Math.min(4, Math.max(2, S.items.length)), bar = Math.ceil(S.items.length / kol), lh = 70, Lh = bar * lh, Ly = H - 62 - Lh, lw = (W - 176) / kol;
    const th = { text: '#1d1b16', muted: '#5e5a50', line: '#e3dccb', neutral: '#4a4f57' };
    const { jam: jj } = julatJam(J), k = 2.72, kepala = 30 * k, gy = T + 34, ph = (Ly - 40 - gy - kepala) / jj;
    grid(x, J, { X: 60, Y: gy, W: W - 148, ph, k, gut: 30 * k, kepala, bilik: true, nama: true, masa: true, th, pal: J.PAL.light, kod: 13.5, kecil: 8.8 });
    S.items.forEach((it, i) => {
      const X = 88 + (i % kol) * lw, Y = Ly + Math.floor(i / kol) * lh;
      rr(x, J.PAL.light[i % 8], X, Y + 4, 12, 48, 6);
      x.fillStyle = th.text; x.font = F(750, 27); x.fillText(it.course, X + 28, Y + 24);
      const cwid = x.measureText(it.course).width; x.font = F(500, 24); x.fillStyle = th.muted; if (it.group) x.fillText(fit(x, it.group, lw - cwid - 70), X + 40 + cwid, Y + 24);
      x.font = F(450, 23); x.fillText(fit(x, J.nice(it.name || ''), lw - 60), X + 28, Y + 53);
    });
    x.font = F(500, 21); x.fillStyle = th.muted; x.textAlign = 'right'; x.fillText('siswacap.my', W - 88, H - 26);
    return c;
  }

  window.JadualPoster = { F, FS, mk, path, rr, mix, fit, pemandangan, kabur, julatJam, grid, fon, a4 };
})();
